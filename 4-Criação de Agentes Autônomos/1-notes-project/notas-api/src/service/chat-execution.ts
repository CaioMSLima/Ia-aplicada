import {
  ChatCancelledError, ChatExecutionLimitError, ChatTimeoutError,
  DEFAULT_EXECUTION_LIMITS, executionLimitsSchema, type ExecutionLimits,
} from "../domain/llm.js";
import type { FallbackEvent } from "../domain/model-resilience.js";
import type { TraceEvent } from "../domain/llm.js";
import { observe, type TurnObservation } from "./turn-observation.js";

export interface ExecutionClock {
  now(): number;
  schedule(callback: () => void, delay: number): () => void;
}
const defaultClock: ExecutionClock = {
  now: () => performance.now(),
  schedule: (callback, delay) => { const timer = setTimeout(callback, delay); return () => clearTimeout(timer); },
};
/** O corpo do loop aguarda este objeto; abort encerra a espera, não somente a resposta HTTP. */
export class ChatExecution {
  readonly controller = new AbortController();
  readonly limits: ExecutionLimits;
  readonly #started: number;
  readonly #cancelTimer: () => void;
  readonly #external?: AbortSignal;
  readonly #onExternal: () => void;
  llmCalls = 0;
  toolCalls = 0;
  readonly fallbackEvents: FallbackEvent[] = [];
  inferenceId = 0;
  private finishedLatency?: number;
  constructor(limits: Partial<ExecutionLimits> = {}, private readonly clock: ExecutionClock = defaultClock, external?: AbortSignal, readonly observation?: TurnObservation) {
    this.limits = executionLimitsSchema.parse({ ...DEFAULT_EXECUTION_LIMITS, ...limits });
    this.#started = clock.now();
    this.#external = external;
    this.#onExternal = () => this.controller.abort(external?.reason instanceof ChatTimeoutError ? external.reason : new ChatCancelledError());
    if (external?.aborted) this.#onExternal();
    else external?.addEventListener("abort", this.#onExternal, { once: true });
    this.#cancelTimer = clock.schedule(() => this.controller.abort(new ChatTimeoutError()), this.limits.timeoutMs);
  }
  get signal() { return this.controller.signal; }
  get latencyMs() { return this.finishedLatency ?? Math.max(0, this.clock.now() - this.#started); }
  recordTrace(event: TraceEvent): void { observe(this.observation, port => port.recordTrace(event)); }
  recordFallback(event: FallbackEvent): void { this.fallbackEvents.push(event); this.recordTrace(event); }
  check(): void {
    if (!this.signal.aborted && this.latencyMs >= this.limits.timeoutMs) this.controller.abort(new ChatTimeoutError());
    this.signal.throwIfAborted();
  }
  modelCall(): void {
    this.checkModelCapacity();
    this.llmCalls++;
    observe(this.observation, port => port.updateMetrics({llmCalls:this.llmCalls}));
  }
  checkModelCapacity(): void {
    this.check();
    if (this.llmCalls >= this.limits.maxLlmCalls) throw new ChatExecutionLimitError();
  }
  async delay(ms: number): Promise<void> {
    this.check();
    let cancel = () => {};
    try {
      await this.wait(() => new Promise<void>(resolve => { cancel = this.clock.schedule(resolve, ms); }));
    } finally { cancel(); }
  }
  toolCall(): void {
    this.check();
    if (this.toolCalls >= this.limits.maxToolCalls) throw new ChatExecutionLimitError();
    this.toolCalls++;
    observe(this.observation, port => port.updateMetrics({toolCalls:this.toolCalls}));
  }
  async wait<T>(operation: () => Promise<T> | T): Promise<T> {
    this.check();
    return new Promise<T>((resolve, reject) => {
      const onAbort = () => { cleanup(); reject(this.signal.reason); };
      const cleanup = () => this.signal.removeEventListener("abort", onAbort);
      this.signal.addEventListener("abort", onAbort, { once: true });
      // Rejeições tardias são tratadas mesmo quando a operação ignora o sinal.
      Promise.resolve().then(() => { this.check(); return operation(); }).then(value => {
        cleanup();
        try { this.check(); resolve(value); } catch (error) { reject(error); }
      }, error => { cleanup(); reject(this.signal.aborted ? this.signal.reason : error); });
    });
  }
  close(): void {
    this.finishedLatency ??= this.latencyMs;
    observe(this.observation, port => port.updateMetrics({latencyMs:this.finishedLatency!}));
    this.#cancelTimer();
    this.#external?.removeEventListener("abort", this.#onExternal);
  }
}
