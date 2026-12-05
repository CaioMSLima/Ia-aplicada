import test from "node:test";
import assert from "node:assert/strict";
import { fallbackEventSchema, fallbackDiagnosticsSchema, httpModelFailure } from "./model-resilience.js";
import { traceEventSchema, ModelUnavailableError, attachFallbackDiagnostics, getFallbackDiagnostics } from "./llm.js";
import { formatChatMetrics } from "../chat-metrics.js";
import { resultSchema } from "../service/conversation-chat.js";

const event = { type: "fallback" as const, node: "react" as const, inferenceId: 1, fromModel: "p", toModel: "b", reason: "invalid_output" as const, primaryAttempts: 1 };
test("fallback schema closes fields, correlation and allowed inference nodes", () => {
  for (const node of ["roteador", "react", "planExecute", "executarPlano", "reflect", "revisar"]) assert.ok(traceEventSchema.safeParse({ ...event, node }).success);
  for (const bad of [{ node: "ferramentas" }, { inferenceId: 0 }, { primaryAttempts: 3 }, { toModel: "p" }, { reason: "private free text" }, { prompt: "private" }]) {
    assert.equal(fallbackEventSchema.safeParse({ ...event, ...bad }).success, false);
  }
  assert.equal(fallbackDiagnosticsSchema.safeParse({ trace: Array(11).fill(event) }).success, false);
  const error = new ModelUnavailableError(); attachFallbackDiagnostics(error, [event]);
  const projected = getFallbackDiagnostics(error)!; projected.trace[0].inferenceId = 9;
  assert.equal(getFallbackDiagnostics(error)?.trace[0].inferenceId, 1);
  const thirdParty = new Error("private"); attachFallbackDiagnostics(thirdParty, [event]); assert.equal(getFallbackDiagnostics(thirdParty), undefined);
});
test("known transient statuses classify, unknown 4xx never bypass credentials or schema", () => {
  for (const status of [408, 429, 500, 502, 503]) assert.equal(httpModelFailure(status)?.disposition, "retry");
  for (const status of [400, 401, 402, 403, 404, 413]) assert.equal(httpModelFailure(status), undefined);
});
test("public modelUsed metric is validated and CLI preserves only safe values", () => {
  for (const modelUsed of [null, "effective-id"]) assert.match(formatChatMetrics({ modelUsed }), /modelUsed/);
  for (const modelUsed of [1, {}, " "]) assert.doesNotMatch(formatChatMetrics({ modelUsed }), /modelUsed/);
  const base = { mode: "local", answer: "ok", action: null, data: null };
  assert.ok(resultSchema.safeParse({ ...base, metrics: { modelUsed: null } }).success);
  assert.equal(resultSchema.safeParse({ ...base, metrics: { modelUsed: {} } }).success, false);
});
