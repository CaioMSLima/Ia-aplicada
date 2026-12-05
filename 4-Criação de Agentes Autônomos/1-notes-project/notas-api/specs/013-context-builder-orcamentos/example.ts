/** Demonstração pura: sem banco, rede, credenciais ou embeddings reais. */
import assert from "node:assert/strict";
import { buildContext } from "../../src/context/context-builder.js";
import { OPSPILOT_SYSTEM_PROMPT } from "../../src/agents/system-prompt.js";

const budgets = { summary: 28, history: 25, memories: 45 };
const context = buildContext({
  system: OPSPILOT_SYSTEM_PROMPT,
  message: "Como está o plantão?",
  conversationSummary: "- Checkout em observação.\n- Revisar alertas após o deploy.",
  history: [
    { role: "user", content: "Histórico antigo: " + "detalhe ".repeat(40) },
    { role: "assistant", content: "Checkout em observação." },
    { role: "user", content: "Alguma pendência?" },
  ],
  recalledMemories: [
    { id: "m1", fact: "Prefere respostas breves", score: 0.4 },
    { id: "m2", fact: "Prioriza alertas críticos", score: 0.9 },
  ],
}, budgets);
for (const source of ["summary", "history", "memories"] as const) assert.ok(context.estimatedCosts[source] <= budgets[source]);
assert.equal(context.messages[0].message.content, OPSPILOT_SYSTEM_PROMPT);
assert.equal(context.messages.filter(row => row.source === "currentMessage").length, 1);
assert.ok(context.pruning.historyMessagesDropped > 0);
assert.deepEqual(context.selected.recalledMemories.map(memory => memory.id), ["m2"]);
console.log(JSON.stringify({ estimatedCosts: context.estimatedCosts, contextPruning: context.pruning,
  historyMessages: context.selected.history.length, recalledMemories: context.selected.recalledMemories.length }, null, 2));
