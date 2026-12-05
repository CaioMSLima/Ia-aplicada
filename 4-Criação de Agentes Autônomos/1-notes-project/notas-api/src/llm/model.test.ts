import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { TurnModel, type ModelSet } from "./model.js";
import { ContextMeter, estimateTokens } from "../context/tokens.js";
import { ChatExecution } from "../service/chat-execution.js";
import { ChatExecutionLimitError, ChatTimeoutError, ChatCancelledError, ModelUnavailableError, LlmProviderError } from "../domain/llm.js";
import { ManualClock, flushUntil, completion, adapters, type Wire } from "./resilience-testing.js";
const rows = [{ source: "currentMessage" as const, message: { role: "user" as const, content: "oi" } }];
function setup(t: TestContext, handler: (wire: Wire) => Response | Promise<Response>, backup = true, maxLlmCalls = 10, timeoutMs = 180_000) {
  const clock = new ManualClock(), execution = new ChatExecution({ maxLlmCalls, timeoutMs }, clock), meter = new ContextMeter();
  t.after(() => execution.close());
  const make = adapters(handler);
  const models: ModelSet = { primary: { ...make("p"), model: "p" }, ...(backup ? { fallback: { ...make("b"), model: "b" } } : {}) };
  return { model: new TurnModel(models, execution, meter), execution, meter, clock };
}

test("initial success uses effective identity and exactly one physical payload", async t => {
  const { model, execution, meter } = setup(t, () => completion("ok", "actual"));
  assert.deepEqual(await model.complete("react", rows, []), { value: { kind: "final", content: "ok", usage: { promptTokens: 5 } }, modelUsed: "actual" });
  assert.equal(execution.llmCalls, 1); assert.deepEqual(execution.fallbackEvents, []);
  assert.equal(meter.metrics().promptTokens, 5);
  assert.equal(meter.metrics().contextBreakdown.currentMessage, estimateTokens(JSON.stringify(rows[0].message)));
});

test("primary retry recovers without fallback, accounts missing usage and preserves payload", async t => {
  const wires: Wire[] = [];
  const { model, execution, meter, clock } = setup(t, wire => { wires.push(wire); return wires.length === 1 ? Response.json({}, { status: 502 }) : completion("ok", "actual"); });
  const pending = model.complete("react", rows, []);
  await flushUntil(() => clock.timers.size === 2); assert.equal(execution.llmCalls, 1);
  clock.advance(500); assert.equal((await pending).modelUsed, "actual");
  assert.deepEqual(wires[0], wires[1]); assert.equal(execution.llmCalls, 2);
  assert.equal(meter.metrics().promptTokens, null); assert.deepEqual(execution.fallbackEvents, []);
});

test("two primary failures start a single reserve; subsequent inference starts primary", async t => {
  const wires: Wire[] = []; let fail = true;
  const { model, execution, meter, clock } = setup(t, wire => { wires.push(wire); return fail && wire.model === "p" ? Response.json({}, { status: 429 }) : completion("ok", wire.model); });
  const pending = model.complete("react", rows, []);
  await flushUntil(() => clock.timers.size === 2); clock.advance(500);
  assert.equal((await pending).modelUsed, "b"); assert.equal(execution.llmCalls, 3);
  assert.deepEqual(wires.map(wire => wire.model), ["p", "p", "b"]);
  assert.deepEqual({ ...wires[0], model: "b" }, wires[2]);
  assert.deepEqual(execution.fallbackEvents, [{ type: "fallback", node: "react", inferenceId: 1, fromModel: "p", toModel: "b", reason: "rate_limit", primaryAttempts: 2 }]);
  assert.equal(meter.metrics().promptTokens, null);
  fail = false; assert.equal((await model.complete("reflect", rows, [])).modelUsed, "p"); assert.equal(execution.inferenceId, 2);
});

for (const backup of [false, true]) test("exhaustion produces unavailable, reserve never retries: " + backup, async t => {
  const { model, execution, clock } = setup(t, () => Response.json({}, { status: 503 }), backup);
  const pending = model.complete("react", rows, []), rejected = assert.rejects(pending, ModelUnavailableError);
  await flushUntil(() => clock.timers.size === 2); clock.advance(500); await rejected;
  assert.equal(execution.llmCalls, backup ? 3 : 2); assert.equal(execution.fallbackEvents.length, backup ? 1 : 0);
});

for (const status of [400, 401, 402, 403, 404, 413]) test("terminal HTTP does not retry or switch: " + status, async t => {
  const { model, execution } = setup(t, () => Response.json({ error: { message: "private" } }, { status }));
  await assert.rejects(model.complete("react", rows, []), error => error instanceof LlmProviderError && !(error instanceof ModelUnavailableError) && !error.message.includes("private"));
  assert.equal(execution.llmCalls, 1); assert.equal(execution.fallbackEvents.length, 0);
});

for (const node of ["react", "planExecute", "executarPlano", "reflect", "revisar"] as const) test("invalid output switches directly in " + node, async t => {
  const { model, execution, meter } = setup(t, wire => completion(wire.model === "p" ? "" : "ok", wire.model, 8));
  assert.equal((await model.complete(node, rows, [])).modelUsed, "b");
  assert.equal(execution.llmCalls, 2); assert.equal(meter.metrics().promptTokens, 16);
  assert.equal(execution.fallbackEvents[0].node, node); assert.equal(execution.fallbackEvents[0].primaryAttempts, 1);
});

test("router SDK parsed null triggers reserve with same JSON schema and known usage", async t => {
  const wires: Wire[] = [];
  const { model, execution, meter } = setup(t, wire => { wires.push(wire); return completion(JSON.stringify({ route: wire.model === "p" ? "bad" : "reflect" }), wire.model, 4); });
  assert.deepEqual((await model.route(rows)).decision, { route: "reflect" });
  assert.equal(execution.llmCalls, 2); assert.equal(meter.metrics().promptTokens, 8);
  assert.ok(meter.metrics().contextBreakdown.toolDefinitions > 0);
  assert.deepEqual(wires[0].response_format, wires[1].response_format);
  assert.equal(execution.fallbackEvents[0].node, "roteador");
});

test("invalid model metadata does not erase usage, absent effective identity uses configured ID", async t => {
  const { model, meter } = setup(t, () => completion("ok", { bad: true }, 7));
  assert.equal((await model.complete("react", rows, [])).modelUsed, "p"); assert.equal(meter.metrics().promptTokens, 7);
});

for (const backup of [false, true]) test("budget during retry wins over first provider failure: " + backup, async t => {
  const { model, execution } = setup(t, () => Response.json({}, { status: 503 }), backup, 1);
  await assert.rejects(model.complete("react", rows, []), ChatExecutionLimitError);
  assert.equal(execution.llmCalls, 1); assert.equal(execution.fallbackEvents.length, 0);
});

test("reserve admission denied creates neither send nor event", async t => {
  const { model, execution } = setup(t, () => completion(""), true, 1);
  await assert.rejects(model.complete("react", rows, []), ChatExecutionLimitError);
  assert.equal(execution.llmCalls, 1); assert.equal(execution.fallbackEvents.length, 0);
});

for (const timeout of [false, true]) test("abort/deadline during wait stops every later send: " + timeout, async t => {
  const { model, execution, clock } = setup(t, () => Response.json({}, { status: 502 }), true, 10, timeout ? 300 : 180_000);
  const pending = model.complete("react", rows, []), rejected = assert.rejects(pending, timeout ? ChatTimeoutError : ChatCancelledError);
  await flushUntil(() => clock.timers.size === 2);
  if (timeout) clock.advance(300); else execution.controller.abort(new ChatCancelledError());
  await rejected; clock.advance(1000); await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(execution.llmCalls, 1); assert.equal(execution.fallbackEvents.length, 0);
  execution.close(); assert.equal(clock.timers.size, 0);
});

test("terminal reserve error is not hidden by primary exhaustion", async t => {
  const { model, execution, clock } = setup(t, wire => Response.json({}, { status: wire.model === "p" ? 502 : 401 }));
  const pending = model.complete("react", rows, []);
  const rejected = assert.rejects(pending, error => error instanceof LlmProviderError && !(error instanceof ModelUnavailableError));
  await flushUntil(() => clock.timers.size === 2); clock.advance(500); await rejected;
  assert.equal(execution.llmCalls, 3); assert.equal(execution.fallbackEvents.length, 1);
});

test("network TypeError at transport is retried without exposing its message", async t => {
  let calls = 0;
  const { model, execution, clock } = setup(t, () => {
    if (++calls === 1) throw new TypeError("fetch failed, private");
    return completion("ok", "actual");
  });
  const pending = model.complete("react", rows, []); await flushUntil(() => clock.timers.size === 2); clock.advance(500);
  assert.equal((await pending).modelUsed, "actual"); assert.equal(execution.llmCalls, 2);
});

test("provider error embedded in HTTP 200 never becomes a partial successful answer", async t => {
  const { model, execution, meter, clock } = setup(t, wire => wire.model === "b" ? completion("recovered") : Response.json({
    model: "p", usage: { prompt_tokens: 3 }, choices: [{ finish_reason: "error", message: { role: "assistant", content: "partial private" }, error: { code: 502 } }],
  }));
  const pending = model.complete("react", rows, []);
  await flushUntil(() => clock.timers.size === 2); clock.advance(500);
  assert.equal((await pending).value.kind, "final"); assert.equal(execution.llmCalls, 3); assert.equal(meter.metrics().promptTokens, 11);
});

test("usage on HTTP error is counted when the provider supplies it", async t => {
  const { model, execution, meter, clock } = setup(t, wire => wire.model === "p" ? Response.json({ usage: { prompt_tokens: 3 } }, { status: 502 }) : completion("ok"));
  const pending = model.complete("react", rows, []); await flushUntil(() => clock.timers.size === 2); clock.advance(500);
  await pending; assert.equal(execution.llmCalls, 3); assert.equal(meter.metrics().promptTokens, 11);
});

test("overlong plan falls back without repeating generation or removing its validator", async t => {
  const { model, execution, meter } = setup(t, wire => completion(wire.model === "p" ? "x".repeat(4001) : "1. Conferir alertas", wire.model, 2));
  const result = await model.complete("planExecute", rows, []);
  assert.equal(result.modelUsed, "b"); assert.equal(execution.llmCalls, 2); assert.equal(meter.metrics().promptTokens, 4);
  assert.equal(execution.fallbackEvents[0].reason, "invalid_output");
});

test("review tool calls are invalid output, not executable commands", async t => {
  const { model, execution } = setup(t, wire => wire.model === "b" ? completion("reviewed", "b") : Response.json({
    choices: [{ finish_reason: "tool_calls", message: { role: "assistant", content: null, tool_calls: [{ id: "hidden", type: "function", function: { name: "open_incident", arguments: "{}" } }] } }], usage: { prompt_tokens: 5 },
  }));
  assert.equal((await model.complete("revisar", rows, [])).modelUsed, "b");
  assert.equal(execution.llmCalls, 2); assert.equal(execution.toolCalls, 0);
});
