/**
 * Verificação offline do planejamento: usa apenas APIs existentes.
 * Não chama modelo nem lê credenciais; SQLite isolado em :memory:.
 */
import assert from "node:assert/strict";
import { z } from "zod";
import { createOpsApplication } from "../../src/ops-application.js";
import { prepareStrategyInput } from "../../src/service/chat-contracts.js";

const app = createOpsApplication({ path: ":memory:" });
try {
  const definitions = Object.entries(app.tools).map(([name, tool]) => ({
    type: "function",
    function: {
      name,
      description: tool.description,
      parameters: z.toJSONSchema(tool.inputSchema, { io: "input", target: "draft-07" }),
    },
  }));
  assert.equal(definitions.length, 7);
  assert.doesNotThrow(() => JSON.stringify(definitions));
  const alertParameters = definitions.find(tool => tool.function.name === "list_alerts")!.function.parameters;
  assert.equal(alertParameters.type, "object");
  assert.ok(!(alertParameters.required ?? []).includes("status"), "default deve aceitar entrada omitida");

  const prepared = prepareStrategyInput({
    recalledMemories: [],
    history: [{ role: "user", content: "me chame de Caio" }, { role: "assistant", content: "Certo, Caio." }],
    message: "qual é meu nome?",
  });
  const messages = prepared.preparedContext.messages.map(row => row.message);
  assert.equal(messages.length, 4);
  assert.equal(messages.at(-1)!.content, "qual é meu nome?");
  assert.equal(messages.filter(row => row.content === "qual é meu nome?").length, 1);
  const request = { model: "<modelo-com-suporte-a-tools>", messages, tools: definitions, stream: false };
  assert.doesNotThrow(() => JSON.stringify(request));
  console.log("Exemplo offline validado: 7 ferramentas, defaults de entrada e histórico + atual sem duplicação.");
} finally { app.close(); }
