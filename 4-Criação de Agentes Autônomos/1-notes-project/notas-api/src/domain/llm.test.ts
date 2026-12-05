import test from "node:test";
import assert from "node:assert/strict";
import { resultSchema } from "../service/conversation-chat.js";
import { traceEventSchema } from "./llm.js";

test("resultado discriminado preserva trace llm e rejeita métricas/trace inválidos", () => {
  const base = { answer: "oi", action: null, data: null };
  assert.equal(resultSchema.parse({ ...base, mode: "local" }).mode, "local");
  const valid = { ...base, mode: "llm", trace: [{ type: "answer", node: "resposta", content: "oi" }], metrics: { llmCalls: 1, toolCalls: 0, latencyMs: 0, custom: 9 } };
  assert.deepEqual(resultSchema.parse(valid), valid);
  for (const invalid of [
    { ...valid, trace: undefined }, { ...valid, mode: "other" },
    { ...valid, metrics: { llmCalls: -1, toolCalls: 0, latencyMs: 1 } },
    { ...valid, metrics: { llmCalls: 1.5, toolCalls: 0, latencyMs: 1 } },
  ]) assert.equal(resultSchema.safeParse(invalid).success, false);
  assert.equal(traceEventSchema.safeParse({ type: "thought", content: "privado" }).success, false);
  assert.equal(traceEventSchema.safeParse({ type: "answer", content: "oi" }).success, false);
  assert.equal(traceEventSchema.safeParse({ type: "observation", node: "roteador", callId: "id", tool: "list_services", status: "success" }).success, false);
});
