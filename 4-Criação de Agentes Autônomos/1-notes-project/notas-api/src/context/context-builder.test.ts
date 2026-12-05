import test from "node:test";
import assert from "node:assert/strict";
import { buildContext, ContextBuildError, type ContextInput } from "./context-builder.js";
import { DEFAULT_CONTEXT_BUDGETS } from "./context-budget.js";

const cost = (message: unknown) => Math.ceil(JSON.stringify(message).length / 4);
const input: ContextInput = { system: "  Sistema 😀\r\n", message: "  Atual 😀\r\n", history: [], recalledMemories: [] };
const history = ["antiga", "média", "recente"].map(content => ({ role: "user" as const, content }));
const memories = [{ id: "baixo", fact: "Pequeno", score: 0.4 }, { id: "alto", fact: "Mais relevante e maior", score: 0.9 }, { id: "medio", fact: "Médio", score: 0.6 }];
const summary = "- Decisão 😀\r\n- Prazo sexta\r\n- Pendente revisar";

test("zero remove opcionais, conserva sistema/atual exatos e não empresta orçamento", () => {
  const built = buildContext({ ...input, history, recalledMemories: memories, conversationSummary: summary }, { summary: 0, history: 0, memories: 0 });
  assert.deepEqual(built.messages.map(row => row.message), [{ role: "system", content: input.system }, { role: "user", content: input.message }]);
  assert.deepEqual(built.pruning, { summaryLinesDropped: 3, historyMessagesDropped: 3, memoriesDropped: 3 });
  assert.deepEqual(buildContext(input, { summary: 0, history: 0, memories: 0 }).pruning,
    { summaryLinesDropped: 0, historyMessagesDropped: 0, memoriesDropped: 0 });
  const independent = buildContext({ ...input, history, recalledMemories: memories }, { summary: 10000, history: 0, memories: 10000 });
  assert.equal(independent.selected.history.length, 0);
  assert.equal(independent.selected.recalledMemories.length, 3);
});

test("histórico conserva sufixo inteiro, igualdade cabe e antiga menor não substitui recente grande", () => {
  const limit = cost(history[1]) + cost(history[2]);
  const source = { ...input, history };
  assert.deepEqual(buildContext(source, { ...DEFAULT_CONTEXT_BUDGETS, history: limit }).selected.history, history.slice(1));
  assert.deepEqual(buildContext(source, { ...DEFAULT_CONTEXT_BUDGETS, history: limit - 1 }).selected.history, history.slice(2));
  assert.deepEqual(buildContext({ ...input, history: [...history.slice(0, 1), { role: "assistant", content: "x".repeat(2000) }] },
    { ...DEFAULT_CONTEXT_BUDGETS, history: cost(history[0]) }).selected.history, []);
});

test("memórias descartam menor score, não preferem menores e incluem metadados/wrapper no custo", () => {
  const full = buildContext({ ...input, recalledMemories: memories });
  const sorted = [...memories].sort((a, b) => b.score - a.score);
  assert.deepEqual(full.selected.recalledMemories, sorted);
  const one = buildContext({ ...input, recalledMemories: [memories[1]] });
  const limit = one.estimatedCosts.memories;
  const built = buildContext({ ...input, recalledMemories: memories }, { ...DEFAULT_CONTEXT_BUDGETS, memories: limit });
  assert.deepEqual(built.selected.recalledMemories, [memories[1]]);
  assert.equal(built.pruning.memoriesDropped, 2);
  assert.deepEqual(buildContext({ ...input, recalledMemories: memories }, { ...DEFAULT_CONTEXT_BUDGETS, memories: limit - 1 }).selected.recalledMemories, []);
  const huge = [{ id: "maior", fact: "x".repeat(2000), score: 1 }, memories[0]];
  assert.equal(buildContext({ ...input, recalledMemories: huge }).selected.recalledMemories.length, 0);
  assert.ok(limit > Math.ceil(memories[1].fact.length / 4));
});

test("empate conserva a memória recebida primeiro e não altera os objetos de origem", () => {
  const tied = memories.map(memory => ({ ...memory, score: 0.8 }));
  const limit = buildContext({ ...input, recalledMemories: [tied[0]] }).estimatedCosts.memories;
  const before = structuredClone(tied);
  const built = buildContext({ ...input, recalledMemories: tied }, { ...DEFAULT_CONTEXT_BUDGETS, memories: limit });
  assert.deepEqual(built.selected.recalledMemories, [tied[0]]);
  assert.deepEqual(tied, before);
});

for (const newline of ["\n", "\r\n", "\r"]) {
  test("resumo mantém prefixo de linhas inteiras e Unicode: " + JSON.stringify(newline), () => {
    const firstLine = "- Decisão 😀" + newline;
    const text = firstLine + newline + "- Prazo sexta" + newline + "- Pendente revisar" + newline;
    const first = buildContext({ ...input, conversationSummary: firstLine });
    const built = buildContext({ ...input, conversationSummary: text }, { ...DEFAULT_CONTEXT_BUDGETS, summary: first.estimatedCosts.summary });
    assert.equal(built.selected.conversationSummary, firstLine);
    assert.equal(built.pruning.summaryLinesDropped, 3);
    assert.equal(built.estimatedCosts.summary, first.estimatedCosts.summary);
    assert.equal(buildContext({ ...input, conversationSummary: firstLine }, { ...DEFAULT_CONTEXT_BUDGETS, summary: first.estimatedCosts.summary - 1 }).selected.conversationSummary, null);
  });
}

test("wrapper pequeno demais omite seções e não corta linha única nem fato", () => {
  const built = buildContext({ ...input, recalledMemories: memories, conversationSummary: "- 😀" }, { summary: 1, history: 1, memories: 1 });
  assert.equal(built.messages.length, 2);
  assert.equal(built.estimatedCosts.summary, 0);
  assert.equal(built.estimatedCosts.memories, 0);
  assert.equal(buildContext({ ...input, conversationSummary: "\n \r\n" }).selected.conversationSummary, null);
});

test("preparação é determinística, profundamente imutável, ordenada e mede JSON efetivo", () => {
  const candidate = { ...input, history, recalledMemories: memories, conversationSummary: summary };
  const before = structuredClone(candidate);
  Object.freeze(candidate); Object.freeze(history); history.forEach(Object.freeze); Object.freeze(memories); memories.forEach(Object.freeze);
  const built = buildContext(candidate);
  assert.deepEqual(built, buildContext(candidate));
  assert.deepEqual(candidate, before);
  assert.deepEqual(built.messages.map(row => row.source), ["system", "summary", "history", "history", "history", "memories", "currentMessage"]);
  for (const source of ["system", "summary", "history", "memories", "currentMessage"] as const) {
    assert.equal(built.estimatedCosts[source], built.messages.filter(row => row.source === source).reduce((sum, row) => sum + cost(row.message), 0));
  }
  assert.equal(built.estimatedCosts.total, built.messages.reduce((sum, row) => sum + cost(row.message), 0));
  assert.ok(Object.isFrozen(built) && Object.isFrozen(built.messages) && Object.isFrozen(built.selected.history));
  assert.throws(() => { (built.selected.history[0] as { content: string }).content = "mutação"; }, TypeError);
  assert.throws(() => { (built.selected.recalledMemories[0] as { fact: string }).fact = "mutação"; }, TypeError);
});

test("contexto malformado e limites inválidos falham com erro sanitizado", () => {
  for (const score of [NaN, Infinity, -Infinity]) {
    assert.throws(() => buildContext({ ...input, recalledMemories: [{ id: "id", fact: "privado", score }] }), ContextBuildError);
  }
  assert.throws(() => buildContext({ ...input, history: [{ role: "system", content: "privado" }] } as unknown as ContextInput), ContextBuildError);
  assert.throws(() => buildContext({ ...input, history: Array.from({ length: 9 }, () => history[0]) }), ContextBuildError);
  assert.throws(() => buildContext(input, { ...DEFAULT_CONTEXT_BUDGETS, summary: -1 }), ContextBuildError);
  assert.equal(buildContext({ ...input, recalledMemories: [{ id: "id", fact: "válido", score: 1.000001 }] }).selected.recalledMemories.length, 1);
});
