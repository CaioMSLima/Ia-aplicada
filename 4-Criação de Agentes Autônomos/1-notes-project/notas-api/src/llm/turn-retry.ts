import { Runnable, RunnableRetry, type RunnableConfig } from "@langchain/core/runnables";
import type { ChatExecution } from "../service/chat-execution.js";
import { LlmProviderError } from "../domain/llm.js";

type RetryOptions<T> = Parameters<Runnable<void, T>["withRetry"]>[0];
/** Public extension point: no core timer/p-retry runs alongside the turn scheduler. */
class TurnRetry<T> extends RunnableRetry<void, T> {
  constructor(private readonly operation: Runnable<void, T>, private readonly execution: ChatExecution, fields?: RetryOptions<T>) {
    super({ bound: operation, config: {}, maxAttemptNumber: fields?.stopAfterAttempt ?? 2, onFailedAttempt: fields?.onFailedAttempt });
  }
  protected override async _invoke(input: void, config?: Partial<RunnableConfig>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      this.execution.check();
      try { return await this.operation.invoke(input, config); }
      catch (error) {
        this.execution.check();
        if (!(error instanceof LlmProviderError) || error.failure?.disposition !== "retry" || attempt >= this.maxAttemptNumber) throw error;
        await this.onFailedAttempt(error, input);
        this.execution.checkModelCapacity();
        await this.execution.delay(500);
      }
    }
  }
}
export class TurnAttempt<T> extends Runnable<void, T> {
  lc_namespace = ["notas", "model_attempt"];
  constructor(private readonly operation: () => Promise<T>, private readonly execution: ChatExecution) { super(); }
  async invoke(_input: void, config?: Partial<RunnableConfig>): Promise<T> {
    config?.signal?.throwIfAborted();
    this.execution.check();
    return this.operation();
  }
  override withRetry(fields?: RetryOptions<T>): RunnableRetry<void, T> { return new TurnRetry(this, this.execution, fields); }
}
