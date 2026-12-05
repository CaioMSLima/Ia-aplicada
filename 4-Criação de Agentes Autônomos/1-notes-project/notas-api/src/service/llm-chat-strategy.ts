import {
  assistantToolMessageSchema, LlmProviderError, type ExecutionLimits, type TraceEvent,
} from "../domain/llm.js";
import type { ModelClient, ModelMessage } from "../llm/model-client.js";
import { LlmToolRegistry, rejected, type OpsTools, type ToolObservation } from "../agents/llm-tool-registry.js";
import { authorizeMutation, permitsMutation } from "../agents/mutation-policy.js";
import { ChatExecution, type ExecutionClock } from "./chat-execution.js";
import { type ChatStrategy, type RunOptions, type StrategyInput, type StrategyResult } from "./chat-contracts.js";
import { ContextMeter, type SourcedMessage } from "../context/tokens.js";
import { observe } from "./turn-observation.js";

export interface LlmStrategyOptions { limits?: Partial<ExecutionLimits>; clock?: ExecutionClock }
export class LlmChatStrategy implements ChatStrategy {
  readonly mode = "llm" as const;
  private readonly registry: LlmToolRegistry;
  constructor(private readonly client: ModelClient, tools: OpsTools, private readonly options: LlmStrategyOptions = {}) {
    this.registry = new LlmToolRegistry(tools);
  }
  async run(input: StrategyInput, options: RunOptions = {}): Promise<StrategyResult> {
    const execution = new ChatExecution(this.options.limits, this.options.clock, options.signal,options.observation);
    observe(options.observation,port=>{port.updateContext({mode:"llm"});port.updateMetrics({llmCalls:0,toolCalls:0});});
    const trace: TraceEvent[] = [];
    const meter = new ContextMeter(options.observation);
    const seen = new Set<string>();
    let consumedMutation = false;
    let action: string | null = null, data: unknown = null;
    try {
      execution.check();
      const auth = authorizeMutation(input.message, this.registry.serviceIds());
      const messages: SourcedMessage<ModelMessage>[] = [...input.preparedContext.messages];
      for (;;) {
        execution.modelCall();
        const request = { messages: structuredClone(messages.map(({ message }) => message)), tools: structuredClone(this.registry.definitions) };
        meter.recordInput(messages, request.tools);
        meter.beginAttempt();
        let usage:unknown=null;
        const reply = await (async()=>{try{
          const value=await execution.wait(() => this.client.complete(request,{ signal: execution.signal }));
          usage=value.usage?.promptTokens;return value;
        }finally{meter.endAttempt(usage);}})();
        execution.check();
        if (reply.kind === "final") {
          if (typeof reply.content !== "string" || !reply.content.trim()) throw new LlmProviderError();
          trace.push({ type: "answer", node: "resposta", content: reply.content });
          return { answer: reply.content, action, data, mode: "llm", trace,
            metrics: { llmCalls: execution.llmCalls, toolCalls: execution.toolCalls, latencyMs: execution.latencyMs, ...meter.metrics() } };
        }
        if (reply.kind !== "tools") throw new LlmProviderError();
        const parsed = assistantToolMessageSchema.safeParse(reply.message);
        if (!parsed.success) throw new LlmProviderError();
        const message = parsed.data;
        // Verifica o lote inteiro antes de iniciar qualquer efeito.
        for (const call of message.tool_calls) {
          if (seen.has(call.id)) throw new LlmProviderError();
          seen.add(call.id);
        }
        messages.push({ source: "toolMessages", message });
        for (const call of message.tool_calls) {
          execution.check();
          const name = call.function.name;
          const publicName = this.registry.definitions.some(tool => tool.function.name === name) ? name : "unknown_tool";
          trace.push({ type: "action", node: "react", callId: call.id, tool: publicName });
          execution.recordTrace(trace.at(-1)!);
          const invocation = this.registry.parse(name, call.function.arguments);
          let observation: ToolObservation;
          if ("status" in invocation) observation = invocation;
          else {
            const mutating = invocation.name === "open_incident" || invocation.name === "resolve_incident";
            if (mutating && (consumedMutation || !permitsMutation(auth, invocation.name, invocation.args))) {
              observation = rejected("MUTATION_NOT_AUTHORIZED");
            } else {
              execution.toolCall();
              if (mutating) consumedMutation = true;
              observation = await execution.wait(() => this.registry.execute(invocation.name, invocation.args, execution.signal));
              if (observation.status === "success") { action = invocation.name; data = observation.value; }
            }
          }
          trace.push({ type: "observation", node: "ferramentas", callId: call.id, tool: publicName, status: observation.status,
            ...(observation.code ? { code: observation.code } : {}) });
          execution.recordTrace(trace.at(-1)!);
          execution.check();
          messages.push({ source: "toolMessages", message: { role: "tool", tool_call_id: call.id, content: JSON.stringify(observation.value) } });
        }
      }
    } finally { execution.close(); }
  }
}
