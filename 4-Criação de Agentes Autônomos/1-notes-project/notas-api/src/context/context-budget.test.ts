import test from "node:test";
import assert from "node:assert/strict";
import { ChatConfigurationError } from "../domain/llm.js";
import { DEFAULT_CONTEXT_BUDGETS, resolveContextBudgets } from "./context-budget.js";

test("orçamentos usam defaults, zeros, limite seguro e override por campo sem ler variável ignorada", () => {
  assert.deepEqual(resolveContextBudgets({}), { summary: 200, history: 1200, memories: 300 });
  assert.deepEqual(resolveContextBudgets({ CONTEXT_BUDGET_SUMMARY: "0000", CONTEXT_BUDGET_HISTORY: "42" }, { memories: 5 }),
    { summary: 0, history: 42, memories: 5 });
  assert.equal(resolveContextBudgets({ CONTEXT_BUDGET_HISTORY: String(Number.MAX_SAFE_INTEGER) }).history, Number.MAX_SAFE_INTEGER);
  const environment = { get CONTEXT_BUDGET_SUMMARY(): string { throw new Error("não ler"); } };
  assert.equal(resolveContextBudgets(environment, { summary: 2 }).summary, 2);
  assert.ok(Object.isFrozen(DEFAULT_CONTEXT_BUDGETS));
  assert.ok(Object.isFrozen(resolveContextBudgets({})));
});

for (const field of ["SUMMARY", "HISTORY", "MEMORIES"]) {
  test("configuração inválida é recusada sem fallback: " + field, () => {
    const variable = "CONTEXT_BUDGET_" + field;
    for (const value of ["", " ", " 2", "2 ", "-1", "+2", "1.5", "1e3", "NaN", "Infinity", "9007199254740992"]) {
      assert.throws(() => resolveContextBudgets({ [variable]: value }), error => error instanceof ChatConfigurationError
        && error.message === "Configuração inválida: " + variable + ".");
    }
  });
}
test("override numérico não sofre coerção nem aceita contagem insegura", () => {
  for (const value of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, "2", null]) {
    assert.throws(() => resolveContextBudgets({}, { history: value as number }), ChatConfigurationError);
  }
  assert.throws(() => resolveContextBudgets({ CONTEXT_BUDGET_HISTORY: 2 as unknown as string }), ChatConfigurationError);
});
