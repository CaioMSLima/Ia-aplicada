import type { ChatInput } from "../domain/conversation.js";
import type { ContextBudgets } from "../context/context-budget.js";
import type { MemoryStore } from "../memory-store.js";
import type { ConversationStore } from "../store/conversation-store.js";
import type { ChatExecution } from "./chat-execution.js";
import type { SummaryCoordinator } from "./summary-coordinator.js";
import { prepareStrategyInput, type PreparedChatTurn } from "./chat-contracts.js";
import { observe } from "./turn-observation.js";

export const HISTORY_LIMIT = 8;
export async function prepareChatTurn(input: ChatInput, conversations: ConversationStore, memories: MemoryStore,
  summaries: SummaryCoordinator, budgets: ContextBudgets, execution: ChatExecution): Promise<PreparedChatTurn> {
  execution.check();
  if (input.conversationId) conversations.lastMessages(input.conversationId, HISTORY_LIMIT);
  if (input.conversationId) observe(execution.observation,port=>port.updateContext({conversationId:input.conversationId}));
  const recalledMemories = await execution.wait(() => memories.recall(input.userId, input.message, { signal: execution.signal }));
  execution.check();
  const conversationId = input.conversationId ?? conversations.create().id;
  observe(execution.observation,port=>port.updateContext({conversationId}));
  const summary = await execution.wait(() => summaries.prepare(conversationId, execution.signal, () => execution.check(),execution.observation));
  observe(execution.observation,port=>port.updateMetrics(summary.metrics));
  execution.check();
  const history = summary.snapshot.recent.map(({ role, content }) => ({ role, content }));
  const prepared=prepareStrategyInput({ message: input.message, history, recalledMemories,
    conversationSummary: summary.snapshot.summary?.summary ?? null }, budgets);
  observe(execution.observation,port=>port.updateMetrics({historyMessages:prepared.history.length,recalledMemories:prepared.recalledMemories.length,contextPruning:prepared.preparedContext.pruning}));
  return {conversationId,summary,input:prepared};
}
