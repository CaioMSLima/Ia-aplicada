import test from "node:test";
import assert from "node:assert/strict";
import { ContextMeter, contextBreakdownSchema, emptyContextBreakdown, estimateTokens, tokenCountSchema } from "./tokens.js";

test("estimador usa char/4 arredondado para cima com comprimento UTF-16", () => {
  for (const [text, expected] of [["", 0], ["a", 1], ["abcd", 1], ["abcde", 2], ["abcdefgh", 2],
    ["áéíóú", 2], ["😀😀😀", 2]] as const) assert.equal(estimateTokens(text), expected);
});
test("schemas rejeitam contagens inválidas e totais incoerentes", () => {
  for (const value of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, "1", null]) {
    assert.equal(tokenCountSchema.safeParse(value).success, false);
  }
  assert.equal(tokenCountSchema.parse(0), 0);
  assert.equal(contextBreakdownSchema.safeParse({ ...emptyContextBreakdown(), total: 1 }).success, false);
  assert.equal(contextBreakdownSchema.safeParse({ ...emptyContextBreakdown(), extra: 1 }).success, false);
});
test("fontes acumulam reenvios, sem arredondar de novo o total", () => {
  const meter = new ContextMeter();
  // Cada JSON de string abaixo contém 6 caracteres (aspas inclusas): 2 tokens por unidade.
  const messages = [{ source: "system" as const, message: "abcd" }, { source: "currentMessage" as const, message: "efgh" }];
  meter.recordInput(messages, []); meter.recordUsage(100);
  meter.recordInput([...messages, { source: "toolMessages", message: "ijkl" }], []); meter.recordUsage(140);
  assert.deepEqual(meter.metrics(), { promptTokens: 240, contextBreakdown: {
    ...emptyContextBreakdown(), system: 4, currentMessage: 4, toolMessages: 2, total: 10,
  } });
  const snapshot = meter.metrics(); snapshot.contextBreakdown.system = 999;
  assert.equal(meter.metrics().contextBreakdown.system, 4);
});
test("usage incompleto e overflow nunca viram total parcial; instâncias são isoladas", () => {
  for (const missing of [undefined, null, -1, 1.1, "4", Infinity, NaN]) {
    const meter = new ContextMeter();
    meter.recordUsage(100); meter.recordUsage(missing); meter.recordUsage(140);
    assert.equal(meter.metrics().promptTokens, null);
  }
  const large = new ContextMeter(); large.recordUsage(Number.MAX_SAFE_INTEGER); large.recordUsage(1);
  assert.equal(large.metrics().promptTokens, null);
  const zero = new ContextMeter(); zero.recordUsage(0);
  assert.equal(zero.metrics().promptTokens, 0);
});
