import test from "node:test";
import assert from "node:assert/strict";
import { formatChatMetrics } from "./chat-metrics.js";
import { emptyContextBreakdown } from "./context/tokens.js";
import { ROUTE_REASONS, STRATEGY_IDS, OVERRIDE_REASON } from "./domain/chat-routing.js";

function payload(output: string) { return JSON.parse(output.slice(output.indexOf("{"))); }
test("CLI apresenta a rota e o motivo público para automático e override", () => {
  for (const route of STRATEGY_IDS) for (const routeReason of [ROUTE_REASONS[route], OVERRIDE_REASON]) {
    const value = payload(formatChatMetrics({ route, routeReason }));
    assert.equal(value.route, route); assert.equal(value.routeReason, routeReason);
  }
});
test("CLI omite diagnóstico de rota ausente, incoerente ou privado", () => {
  for (const metrics of [{}, { route: "unknown", routeReason: "segredo" }, { route: "react" },
    { routeReason: ROUTE_REASONS.react }, { route: "react", routeReason: ROUTE_REASONS.reflect },
    { route: "reflect", routeReason: "mensagem privada" }]) {
    const output = formatChatMetrics(metrics), value = payload(output);
    assert.equal(Object.hasOwn(value, "route"), false); assert.equal(Object.hasOwn(value, "routeReason"), false);
    assert.doesNotMatch(output, /segredo|mensagem privada/);
  }
});
test("cortes aparecem como contagens validadas e nunca expõem conteúdo", () => {
  const contextPruning = { summaryLinesDropped: 2, historyMessagesDropped: 6, memoriesDropped: 1 };
  const output = formatChatMetrics({ contextPruning, historyMessages: 2, recalledMemories: 1, history: "privado", discardedFacts: "segredo" });
  assert.deepEqual(payload(output).contextPruning, contextPruning);
  assert.equal(payload(output).historyMessages, 2); assert.equal(payload(output).recalledMemories, 1);
  assert.doesNotMatch(output, /privado|segredo/);
  for (const invalid of [{ ...contextPruning, memoriesDropped: -1 }, { ...contextPruning, privateFact: "segredo" }, { ...contextPruning, historyMessagesDropped: 9 }]) {
    assert.equal(payload(formatChatMetrics({ contextPruning: invalid })).contextPruning, undefined);
  }
});
test("chat mostra uso do provedor separado da estimativa sem divulgar contexto extra", () => {
  const contextBreakdown = { ...emptyContextBreakdown(), system: 10, toolDefinitions: 20, total: 30 };
  const output = formatChatMetrics({ promptTokens: 45, contextBreakdown, secret: "não imprimir", history: "mensagem privada" });
  assert.deepEqual(payload(output), { promptTokens: 45, contextBreakdown });
  assert.match(output, /estimado/);
  assert.doesNotMatch(output, /não imprimir|mensagem privada/);
});
test("uso indisponível não vira zero nem estimativa apresentada como uso real", () => {
  const contextBreakdown = emptyContextBreakdown();
  assert.deepEqual(payload(formatChatMetrics({ promptTokens: null, contextBreakdown })), { promptTokens: null, contextBreakdown });
  assert.deepEqual(payload(formatChatMetrics({})), { promptTokens: null, contextBreakdown: null });
  assert.deepEqual(payload(formatChatMetrics({ promptTokens: -1, contextBreakdown: { total: 999 } })), { promptTokens: null, contextBreakdown: null });
});
test("modo local preserva contagens zero", () => {
  const contextBreakdown = emptyContextBreakdown();
  assert.deepEqual(payload(formatChatMetrics({ promptTokens: 0, contextBreakdown })), { promptTokens: 0, contextBreakdown });
});

test("métricas de sumarização exibem uso desconhecido separado da estratégia",()=>{
 const output=formatChatMetrics({promptTokens:25,contextBreakdown:emptyContextBreakdown(),summaryCalls:1,summaryPromptTokens:null,summaryStatus:"failed",privateSummary:"não mostrar"});
 const value=payload(output);assert.equal(value.promptTokens,25);assert.equal(value.summaryPromptTokens,null);
 assert.equal(value.summaryCalls,1);assert.equal(value.summaryStatus,"failed");assert.doesNotMatch(output,/não mostrar/);
});
