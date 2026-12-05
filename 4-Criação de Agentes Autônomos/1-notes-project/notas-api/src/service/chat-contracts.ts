import type { ChatInput, ContextMessage } from "../domain/conversation.js";
import type { RecalledMemory } from "../domain/memory.js";
import type { TraceEvent } from "../domain/llm.js";
import { buildContext, type BuiltContext, type ContextInput, type ContextPruning } from "../context/context-builder.js";
import { DEFAULT_CONTEXT_BUDGETS, type ContextBudgets } from "../context/context-budget.js";
import { OPSPILOT_SYSTEM_PROMPT } from "../agents/system-prompt.js";
import type { ChatExecution } from "./chat-execution.js";
import type { PreparedSummary } from "./summary-coordinator.js";
import type { TurnObservation } from "./turn-observation.js";

export interface RunOptions { requestId?: string; signal?: AbortSignal; observation?: TurnObservation }

export interface StrategyInput {
  readonly preparedContext: BuiltContext;
  readonly conversationSummary?: string | null;
  readonly message: string;
  readonly history: readonly ContextMessage[];
  readonly recalledMemories: readonly RecalledMemory[];
}
export interface StrategyResult {
  answer: string;
  action: string | null;
  data: unknown;
  mode: "local" | "llm";
  trace?: TraceEvent[];
  metrics?: Record<string, unknown>;
}
export interface ChatStrategy {
  readonly mode?: "local" | "llm";
  readonly accountsUsage?: boolean;
  run(input: StrategyInput, options?: RunOptions): StrategyResult | Promise<StrategyResult>;
}
export interface PreparedChatTurn {
  conversationId: string;
  input: StrategyInput;
  summary: PreparedSummary;
}
export interface TurnRunner {
  readonly accountsUsage?: boolean;
  runTurn(input: ChatInput, prepare: () => Promise<PreparedChatTurn>, execution: ChatExecution): Promise<{
    context: PreparedChatTurn; result: StrategyResult;
  }>;
}
export interface ConversationAnswer extends StrategyResult {
  approval?: import("../domain/approval.js").PublicApproval;
  approvalToken?: string;
  conversationId: string;
  metrics: Record<string, unknown> & { historyMessages: number; recalledMemories: number; contextPruning: ContextPruning };
}
export interface ChatHandler {
  respond(input: unknown, options?: RunOptions): ConversationAnswer | Promise<ConversationAnswer>;
}
export type { ChatInput };
/** Única preparação das estratégias de resposta; também usada por chamadores diretos. */
export function prepareStrategyInput(input: Omit<ContextInput, "system">, budgets: ContextBudgets = DEFAULT_CONTEXT_BUDGETS): StrategyInput {
  const preparedContext = buildContext({ ...input, system: OPSPILOT_SYSTEM_PROMPT }, budgets);
  return Object.freeze({ message: input.message, ...preparedContext.selected, preparedContext });
}
