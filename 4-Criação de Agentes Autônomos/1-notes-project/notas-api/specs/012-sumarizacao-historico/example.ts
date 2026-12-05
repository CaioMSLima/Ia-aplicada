/** Demonstração offline do mecanismo com sumarizador fake; não comprova qualidade de LLM. */
import assert from "node:assert/strict";
import { createOpsApplication } from "../../src/ops-application.js";
import { createChatApplication } from "../../src/chat-application.js";
const ops = createOpsApplication({ path: ":memory:" });
let calls = 0, events = 0;
const app = createChatApplication(ops.tools, {
  path: ":memory:", environment: { CHAT_MODE: "local" },
  summaryOptions: { enabled: true, onSummaryEvent: () => { events++; } },
  summarizer: { async summarize(input) {
    calls++;
    assert.equal(input.messages.length, 8);
    return { summary: "- Decisão: validar checkout; prazo sexta; pendência de confirmação.", calls: 1, promptTokens: null };
  } },
});
try {
  let conversationId: string | undefined;
  for (let turn = 1; turn <= 10; turn++) {
    const response = await app.chat.respond({ userId: "summary-demo", message: "liste serviços",
      ...(conversationId ? { conversationId } : {}) });
    conversationId = response.conversationId;
    if (turn < 9) assert.equal(calls, 0);
    if (turn === 9) assert.equal(response.metrics.summaryStatus, "updated");
    if (turn === 10) assert.equal(response.metrics.summaryCalls, 0);
  }
  assert.equal(calls, 1); assert.equal(events, 1);
  console.log("Fake validado: 10 turnos, uma atualização na nona requisição, evento único e cache reutilizado.");
} finally { app.close(); ops.close(); }
