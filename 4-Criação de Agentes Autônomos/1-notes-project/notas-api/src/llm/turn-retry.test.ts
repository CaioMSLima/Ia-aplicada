import test from "node:test";
import assert from "node:assert/strict";
import { TurnAttempt } from "./turn-retry.js";
import { ChatExecution } from "../service/chat-execution.js";
import { ChatCancelledError, LlmProviderError } from "../domain/llm.js";
import { ManualClock, flushUntil } from "./resilience-testing.js";

test("public Runnable extension: 2 primary attempts, one 500ms wait and one fallback", async () => {
  const clock = new ManualClock(), execution = new ChatExecution({}, clock);
  let primary = 0, backup = 0;
  try {
    const pipeline = new TurnAttempt<string>(async () => { primary++; throw new LlmProviderError({ reason: "upstream", disposition: "retry" }); }, execution)
      .withRetry({ stopAfterAttempt: 2 }).withFallbacks([new TurnAttempt(async () => { backup++; return "ok"; }, execution)]);
    const pending = pipeline.invoke(undefined, { signal: execution.signal });
    await flushUntil(() => clock.timers.size === 2);
    assert.equal(primary, 1); clock.advance(499); await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(primary, 1); clock.advance(1);
    assert.equal(await pending, "ok"); assert.equal(primary, 2); assert.equal(backup, 1);
    assert.equal(clock.timers.size, 1);
  } finally { execution.close(); }
  assert.equal(clock.timers.size, 0);
});

test("cancel during retry wait releases timer and never starts reserve", async () => {
  const clock = new ManualClock(), execution = new ChatExecution({}, clock);
  let calls = 0;
  const pipeline = new TurnAttempt<string>(async () => { calls++; throw new LlmProviderError({ reason: "network", disposition: "retry" }); }, execution)
    .withRetry({ stopAfterAttempt: 2 }).withFallbacks([new TurnAttempt(async () => { calls++; return "bad"; }, execution)]);
  const pending = pipeline.invoke(undefined, { signal: execution.signal });
  const rejected = assert.rejects(pending, ChatCancelledError);
  await flushUntil(() => clock.timers.size === 2);
  execution.controller.abort(new ChatCancelledError()); await rejected;
  execution.close(); assert.equal(calls, 1); assert.equal(clock.timers.size, 0);
});
