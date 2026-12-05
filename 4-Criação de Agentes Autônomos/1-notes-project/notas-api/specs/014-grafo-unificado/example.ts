import assert from "node:assert/strict";
import { createChatApplication } from "../../src/chat-application.js";
import { createOpsApplication } from "../../src/ops-application.js";
import { emptyMemory } from "../../src/memory/testing.js";
import type { ModelClient } from "../../src/llm/model-client.js";

// Demonstração offline: grafo e ferramentas reais, transporte de modelo fake.
const ops = createOpsApplication({ path: ":memory:" });
let calls = 0;
const client: ModelClient = { async complete(request) {
  calls++;
  if (calls === 1) {
    assert.equal(request.tools.length, 0);
    return { kind: "final", content: "1. Consultar serviços cadastrados. 2. Resumir o resultado.", usage: { promptTokens: 10 } };
  }
  if (calls === 2) return { kind: "tools", usage: { promptTokens: 10 }, message: {
    role: "assistant", content: null, tool_calls: [{ id: "services", type: "function", function: { name: "list_services", arguments: "{}" } }],
  } };
  assert.equal(request.messages.at(-1)?.role, "tool");
  return { kind: "final", content: "Consultei os serviços cadastrados.", usage: { promptTokens: 10 } };
} };
const app = createChatApplication(ops.tools, {
  path: ":memory:", memoryStore: emptyMemory, modelClient: client,
  environment: { CHAT_MODE: "llm", OPENROUTER_API_KEY: "fake", OPENROUTER_MODEL: "fake" },
  routeModel: { async decide() { throw new Error("Override não chama o roteador."); } },
  learningOptions: { enabled: false }, summaryOptions: { enabled: false },
});
try {
  const result = await app.chat.respond({ userId: "exemplo-014", message: "Planeje a consulta e liste os serviços", strategy: "planExecute" });
  assert.equal(result.action, "list_services");
  assert.equal(result.metrics.llmCalls, 3); assert.equal(result.metrics.promptTokens, 30);
  assert.equal(result.trace?.filter(event => event.type === "answer").length, 1);
  console.log(JSON.stringify({ answer: result.answer, trace: result.trace, metrics: result.metrics }, null, 2));
} finally { app.close(); ops.close(); }
