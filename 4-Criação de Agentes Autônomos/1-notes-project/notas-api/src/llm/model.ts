import { z } from "zod";
import { nextSchema, type SupervisorDecision } from "../domain/team.js";
import type { SupervisorModel } from "../team/supervisor-model.js";
import { ContextMeter, tokenCountSchema, type SourcedMessage } from "../context/tokens.js";
import type { BaseMessage } from "../context/context-builder.js";
import { modelIdSchema, fallbackEventSchema, type InferenceNode } from "../domain/model-resilience.js";
import { LlmProviderError, ModelUnavailableError, ChatExecutionLimitError, ChatTimeoutError, ChatCancelledError, assistantToolMessageSchema } from "../domain/llm.js";
import { routerSchema } from "../domain/chat-routing.js";
import type { ChatExecution } from "../service/chat-execution.js";
import type { ModelClient, ModelReply, ModelRequest, AttemptObserver } from "./model-client.js";
import type { RouteModel } from "./route-model.js";
import { TurnAttempt } from "./turn-retry.js";
import type { UsageAttempt } from "../service/request-usage-ledger.js";
import type { ReturnedUsage } from "../domain/request-usage.js";
import { observe } from "../service/turn-observation.js";
import { invalidOutput } from "./attempt-transport.js";

export interface ModelAdapter { client: ModelClient; routeModel: RouteModel; supervisorModel?: SupervisorModel }
export type ModelAdapterFactory = (model: string) => ModelAdapter;
export interface ModelSet { primary: ModelAdapter & { model: string }; fallback?: ModelAdapter & { model: string } }
export interface ModelOutcome<T> { value: T; modelUsed: string }

/** Per-turn policy. Shared adapters remain stateless; every inference starts at primary. */
export class TurnModel {
  constructor(private readonly models: ModelSet, private readonly execution: ChatExecution, private readonly meter: ContextMeter) {}

  private async infer<T>(node: InferenceNode, messages: readonly SourcedMessage<unknown>[], tools: readonly unknown[],
    operation: (adapter: ModelAdapter, observer: AttemptObserver) => Promise<{ value: T; promptTokens: unknown; usage?: ReturnedUsage }>,
    instrumented: (adapter: ModelAdapter) => boolean, validate: (value: T) => void): Promise<ModelOutcome<T>> {
    const inferenceId = ++this.execution.inferenceId;
    let primaryAttempts = 0;
    let lastError: unknown;
    const invoke = async (adapter: ModelSet["primary"], backup: boolean): Promise<ModelOutcome<T>> => {
      this.execution.check();
      if (backup && (!(lastError instanceof LlmProviderError) || !lastError.failure || lastError.failure.disposition === "terminal")) throw lastError;
      let sent = false, observed = false;
      let accounting: UsageAttempt | undefined;
      if(!instrumented(adapter))observe(this.execution.observation,port=>port.usage?.incomplete());
      let tokens: unknown = null;
      let effectiveModel: string | undefined;
      const observer: AttemptObserver = {
        send: (wireMessages, wireTools, definition) => {
          this.execution.check();
          if (sent || wireMessages.length !== messages.length) throw new LlmProviderError();
          this.execution.modelCall();
          sent = true;
          observe(this.execution.observation,port=>{accounting=port.usage?.attempt(adapter.model);});
          this.meter.beginAttempt();
          if (backup) {
            const failure = (lastError as LlmProviderError).failure!;
            this.execution.recordFallback(fallbackEventSchema.parse({ type: "fallback", node, inferenceId,
              fromModel: this.models.primary.model, toModel: adapter.model, reason: failure.reason, primaryAttempts }));
          } else primaryAttempts++;
          this.meter.recordInput(wireMessages.map((message, index) => ({ message, source: messages[index].source })), wireTools);
          if (definition !== undefined) this.meter.recordStructuredDefinition(definition);
        },
        response: payload => {
          observed = true;
          observe(this.execution.observation,()=>accounting?.response(payload));
          // Validate identity and usage independently: malformed metadata must not erase valid usage.
          const usage = z.object({ usage: z.object({ prompt_tokens: tokenCountSchema }) }).safeParse(payload);
          tokens = usage.success ? usage.data.usage.prompt_tokens : null;
          const model = z.object({ model: modelIdSchema }).safeParse(payload);
          effectiveModel = model.success ? model.data.model : undefined;
        },
      };
      try {
        if (!instrumented(adapter)) observer.send(messages.map(row => row.message), tools);
        const result = await this.execution.wait(() => operation(adapter, observer));
        this.execution.check();
        if (!sent) throw new LlmProviderError();
        if (!observed) {
          tokens = result.promptTokens;
          observe(this.execution.observation,()=>accounting?.fallback(result.usage??{promptTokens:result.promptTokens}));
        }
        validate(result.value);
        return { value: result.value, modelUsed: effectiveModel ?? adapter.model };
      } catch (error) {
        this.execution.check();
        lastError = error instanceof LlmProviderError ? error : new LlmProviderError();
        // Domain budget errors must never be transformed into provider exhaustion.
        if (error instanceof ChatExecutionLimitError || error instanceof ChatTimeoutError || error instanceof ChatCancelledError) { lastError = error; throw error; }
        throw lastError;
      } finally { observe(this.execution.observation,()=>accounting?.close()); if (sent) this.meter.endAttempt(tokens); }
    };
    const primary = new TurnAttempt(() => invoke(this.models.primary, false), this.execution).withRetry({ stopAfterAttempt: 2 });
    const reserve = this.models.fallback;
    const pipeline = reserve ? primary.withFallbacks([new TurnAttempt(() => invoke(reserve, true), this.execution)]) : primary;
    try { return await this.execution.wait(() => pipeline.invoke(undefined, { signal: this.execution.signal })); }
    catch (error) {
      this.execution.check();
      if (error instanceof ChatExecutionLimitError || error instanceof ChatTimeoutError || error instanceof ChatCancelledError) throw error;
      const failure = lastError ?? error;
      if (failure instanceof LlmProviderError && failure.failure && failure.failure.disposition !== "terminal") throw new ModelUnavailableError();
      throw failure;
    }
  }

  async complete(node: Exclude<InferenceNode, "roteador">, messages: readonly SourcedMessage<ModelRequest["messages"][number]>[],
    tools: ModelRequest["tools"]): Promise<ModelOutcome<ModelReply>> {
    const snapshot = structuredClone({ messages: messages.map(row => row.message), tools });
    return this.infer(node, messages, tools, async (adapter, attempt) => {
      const value = await adapter.client.complete(structuredClone(snapshot), { signal: this.execution.signal, attempt });
      return { value, promptTokens: value?.usage?.promptTokens, usage:value?.usage };
    }, adapter => adapter.client.instrumented === true, value => {
      if (!value || typeof value !== "object") throw invalidOutput();
      if (value.kind === "final") {
        if (!z.string().trim().min(1).safeParse(value.content).success || (node === "planExecute" && value.content.length > 4000)) throw invalidOutput();
      } else {
        const parsed = assistantToolMessageSchema.safeParse(value.kind === "tools" ? value.message : undefined);
        if (node === "planExecute" || node === "revisar" || node === "planejador" || !parsed.success || new Set(parsed.data.tool_calls.map(call => call.id)).size !== parsed.data.tool_calls.length) throw invalidOutput();
      }
    });
  }

  async supervise(messages: readonly SourcedMessage<BaseMessage>[]): Promise<ModelOutcome<SupervisorDecision>> {
    if (!this.models.primary.supervisorModel) throw new LlmProviderError();
    const snapshot = structuredClone(messages);
    const result = await this.infer("supervisor", messages, [], async (adapter, attempt) => {
      if (!adapter.supervisorModel) throw new LlmProviderError();
      const response = await adapter.supervisorModel.decide(structuredClone(snapshot), {
        signal: this.execution.signal, meter: new ContextMeter(), attempt,
      });
      return { value: response.decision, promptTokens: response.promptTokens };
    }, adapter => !adapter.supervisorModel || adapter.supervisorModel.instrumented === true,
    value => { if (!nextSchema.safeParse(value).success) throw invalidOutput(); });
    return { value: nextSchema.parse(result.value), modelUsed: result.modelUsed };
  }

  async route(messages: readonly SourcedMessage<BaseMessage>[]): Promise<Awaited<ReturnType<RouteModel["decide"]>>> {
    const snapshot = structuredClone(messages);
    const result = await this.infer("roteador", messages, [], async (adapter, attempt) => {
      const value = await adapter.routeModel.decide(structuredClone(snapshot), { signal: this.execution.signal, meter: new ContextMeter(), attempt });
      return { value, promptTokens: value.promptTokens };
    }, adapter => adapter.routeModel.instrumented === true, value => {
      if (!routerSchema.safeParse(value.decision).success) throw invalidOutput();
    });
    return result.value;
  }
}
