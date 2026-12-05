import { ApprovalRequired, withMutationGate } from "./mutation-gate.js";
import type { ApprovalService } from "./approval-service.js";
import type { TraceEvent } from "../domain/llm.js";
import type { RequestMetrics } from "../domain/request-observation.js";
import type { PreparedChatTurn, StrategyResult } from "./chat-contracts.js";
import { z } from "zod";
import { conversationInputSchema } from "../domain/conversation.js";
import { validate } from "../domain/validate.js";
import type { ConversationStore } from "../store/conversation-store.js";
import { traceEventSchema } from "../domain/llm.js";
import { attachFallbackDiagnostics } from "../domain/llm.js";
import { modelUsedSchema } from "../domain/model-resilience.js";
import { contextBreakdownSchema, tokenCountSchema } from "../context/tokens.js";
import { type ChatStrategy, type TurnRunner, type ConversationAnswer, type RunOptions } from "./chat-contracts.js";
import { DEFAULT_CONTEXT_BUDGETS, contextBudgetsSchema, type ContextBudgets } from "../context/context-budget.js";
import { ContextBuildError } from "../context/context-builder.js";

import type { MemoryStore } from "../memory-store.js";
import { ChatExecution, type ExecutionClock } from "./chat-execution.js";
import { isForgetRequest } from "../domain/learning.js";
import type { LearningSupervisor } from "./learning-supervisor.js";
import { SummaryCoordinator } from "./summary-coordinator.js";
import { prepareChatTurn } from "./chat-context.js";
import { ChatStrategyUnavailableError } from "../domain/chat-routing.js";
import type { ExecutionLimits } from "../domain/llm.js";
import { observe } from "./turn-observation.js";
import { requestMetricsSchema } from "../domain/request-observation.js";
export { HISTORY_LIMIT } from "./chat-context.js";
export interface ConversationChatOptions { timeoutMs?: number; limits?: Partial<ExecutionLimits>; clock?: ExecutionClock; contextBudgets?: ContextBudgets; approvals?: ApprovalService; serviceIds?: () => string[] }
const baseResult = z.object({
  answer: z.string().refine(text => text.trim().length > 0),
  action: z.string().nullable(),
  data: z.unknown(),

  trace: z.array(traceEventSchema).optional(),
  metrics: z.record(z.string(), z.unknown()).and(z.object({
    promptTokens: tokenCountSchema.nullable().optional(), contextBreakdown: contextBreakdownSchema.nullable().optional(), modelUsed: modelUsedSchema.optional(),
  })).optional(),
});

export const resultSchema = z.discriminatedUnion("mode", [
  baseResult.extend({ mode: z.literal("local") }),
  baseResult.extend({
    mode: z.literal("llm"), trace: z.array(traceEventSchema).min(1),
    metrics: z.record(z.string(), z.unknown()).and(z.object({
      promptTokens: tokenCountSchema.nullable().optional(), contextBreakdown: contextBreakdownSchema.nullable().optional(), modelUsed: modelUsedSchema.optional(),
      llmCalls: z.number().int().nonnegative(), toolCalls: z.number().int().nonnegative(),
      latencyMs: z.number().nonnegative(),
    })),
  }),
]);

export class ConversationChat {
  private readonly summaries: SummaryCoordinator;
  private readonly contextBudgets: ContextBudgets;
  constructor(private readonly conversations: ConversationStore, private readonly strategy: ChatStrategy | TurnRunner,
    private readonly memories: MemoryStore, private readonly config: ConversationChatOptions = {},
    private readonly learning?: LearningSupervisor, summaries?: SummaryCoordinator) {
    const budgets = contextBudgetsSchema.safeParse(config.contextBudgets ?? DEFAULT_CONTEXT_BUDGETS);
    if (!budgets.success) throw new ContextBuildError();
    this.contextBudgets = Object.freeze(budgets.data);
    this.summaries = summaries ?? new SummaryCoordinator(conversations, undefined, { enabled: false });
  }

  async runChat(input: unknown, options: RunOptions = {}): Promise<ConversationAnswer> {
    const traceEvents: TraceEvent[] = [], observedMetrics: Partial<RequestMetrics> = {};
    const original = options.observation;
    options = { ...options, observation: {
      usage: original?.usage,
      recordTrace(event) { traceEvents.push(event); original?.recordTrace(event); },
      updateMetrics(patch) { Object.assign(observedMetrics,patch); original?.updateMetrics(patch); },
      updateContext(context) { original?.updateContext(context); },
    } };
    if(this.strategy.accountsUsage)observe(options.observation,port=>port.usage?.trust());
    const parsed = validate(conversationInputSchema, input);
    observe(options.observation,port=>port.updateContext({userId:parsed.userId}));
    const runner = "runTurn" in this.strategy ? this.strategy : undefined;
    if (parsed.strategy && !runner) throw new ChatStrategyUnavailableError();
    const execution = new ChatExecution({ ...this.config.limits, timeoutMs: this.config.timeoutMs ?? this.config.limits?.timeoutMs ?? 180_000 }, this.config.clock, options.signal,options.observation);
    let closeUsage = () => {};
    observe(options.observation,port=>{closeUsage=port.usage?.scope()??closeUsage;});
    try {
      execution.check();
      let preparedContext: PreparedChatTurn | undefined;
      const prepare = async () => preparedContext = await prepareChatTurn(parsed, this.conversations, this.memories, this.summaries, this.contextBudgets, execution);
      const run = async () => {
        try { return await runStrategy(); }
        catch (error) {
          if (!(error instanceof ApprovalRequired) || !preparedContext) throw error;
          return { context: preparedContext, result: {
            answer: "Ação aguardando aprovação. Revise o cartão para aprovar ou negar.", action: null, data: null,
            mode: runner || ("mode" in this.strategy && this.strategy.mode === "llm") ? "llm" as const : "local" as const, trace: traceEvents,
            metrics: { llmCalls: execution.llmCalls, toolCalls: execution.toolCalls, latencyMs: execution.latencyMs, ...observedMetrics },
          } satisfies StrategyResult, proposal: error.proposal };
        }
      };
      const runStrategy = async () => {
      return runner ? await execution.wait(() => runner.runTurn(parsed, prepare, execution)) : await (async () => {
        const context = await prepare();
        const result = await execution.wait(() => (this.strategy as ChatStrategy).run(context.input, { signal: execution.signal,observation:options.observation }));
        return { context, result };
      })();
      };
      const turn = parsed.approvalMode === "required" ? await withMutationGate({
        message: parsed.message, services: this.config.serviceIds?.() ?? [], signal: execution.signal,
        propose: command => {
          if (!this.config.approvals || !preparedContext || !options.requestId) throw new Error("Aprovação indisponível.");
          return this.config.approvals.propose(command, { requestId: options.requestId, conversationId: preparedContext.conversationId, userId: parsed.userId });
        },
      }, run) : await run();
      const { conversationId, input: strategyInput, summary: prepared } = turn.context;
      const result = resultSchema.parse(turn.result);
      observe(options.observation,port=>port.updateContext({mode:result.mode}));
      if (!Object.hasOwn(result, "data")) throw new Error("Resposta sem data.");
      execution.check();
      this.conversations.append(conversationId, [
        { role: "user", content: parsed.message },
        { role: "assistant", content: result.answer },
      ]);
      if (!isForgetRequest(parsed.message)) this.learning?.schedule({ userId: parsed.userId, message: parsed.message });
      const compatibility = result.mode === "llm" ? { promptTokens: null, contextBreakdown: null } : {};
      const candidateTrace = !runner && prepared.event ? [prepared.event, ...(result.trace ?? [])] : result.trace;
      const answerEvent={type:"answer" as const,node:result.mode==="local"?"local" as const:"resposta" as const,content:result.answer};
      const trace=[...(candidateTrace??[]).filter(e=>e.type!=="answer"),answerEvent];
      execution.recordTrace(answerEvent);
      const metrics={
        ...compatibility, ...result.metrics, ...prepared.metrics, historyMessages: strategyInput.history.length,
        recalledMemories: strategyInput.recalledMemories.length, contextPruning: strategyInput.preparedContext.pruning,
      };
      const known=Object.fromEntries(Object.entries(metrics).filter(([key])=>Object.hasOwn(requestMetricsSchema.shape,key)));
      if(result.mode==="local")Object.assign(known,{llmCalls:0,toolCalls:null});
      observe(options.observation,port=>port.updateMetrics(known));
      return {...result,trace,conversationId,metrics,...("proposal" in turn ? turn.proposal : {})};
    } catch (error) {
      attachFallbackDiagnostics(error, execution.fallbackEvents);
      throw error;
    } finally { closeUsage(); execution.close(); }
  }
  respond(input: unknown, options?: RunOptions): Promise<ConversationAnswer> { return this.runChat(input, options); }
}
