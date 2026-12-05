import test from "node:test";
import assert from "node:assert/strict";
import { ChatExecution, type ExecutionClock } from "./chat-execution.js";
import { ChatCancelledError, ChatExecutionLimitError, ChatTimeoutError } from "../domain/llm.js";

export function fakeClock() {
  let now = 0, callback: (() => void) | undefined, active = false;
  const clock: ExecutionClock = {
    now: () => now,
    schedule: fn => { callback = fn; active = true; return () => { active = false; }; },
  };
  return { clock, tick: () => { now += 180_000; callback?.(); }, active: () => active };
}
test("orçamento testa tetos exatos e limpa timer", () => {
  const f = fakeClock();
  const execution = new ChatExecution({ maxLlmCalls: 1, maxToolCalls: 1 }, f.clock);
  execution.modelCall(); execution.toolCall();
  assert.throws(() => execution.modelCall(), ChatExecutionLimitError);
  assert.throws(() => execution.toolCall(), ChatExecutionLimitError);
  execution.close();
  assert.equal(f.active(), false);
});
test("abort encerra espera e trata resolução/rejeição tardia sem continuar efeitos", async () => {
  for (const lateFailure of [false, true]) {
    const f = fakeClock(), execution = new ChatExecution({}, f.clock);
    let resolve!: (value: number) => void, reject!: (error: Error) => void;
    let effects = 0;
    const deferred = new Promise<number>((yes, no) => { resolve = yes; reject = no; });
    const run = (async () => { const value = await execution.wait(() => deferred); effects++; return value; })();
    await Promise.resolve();
    f.tick();
    await assert.rejects(run, ChatTimeoutError);
    if (lateFailure) reject(new Error("late")); else resolve(1);
    await new Promise(setImmediate);
    assert.equal(effects, 0);
    execution.close();
    assert.equal(f.active(), false);
  }
  const controller = new AbortController(); controller.abort();
  const execution = new ChatExecution({}, undefined, controller.signal);
  assert.throws(() => execution.check(), ChatCancelledError);
  execution.close();
});
