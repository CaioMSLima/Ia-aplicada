import type { ConversationSummary, SummarySnapshot } from "../domain/conversation-summary.js";
import type { Conversation, StoredMessage, TurnMessages } from "../domain/conversation.js";

export interface ConversationStore {
  readonly summaryNamespace: object | string;
  summarySnapshot(conversationId: string): SummarySnapshot;
  currentSummary(conversationId: string): ConversationSummary | null;
  commitSummary(snapshot: SummarySnapshot, text: string, options?: { signal?: AbortSignal; canCommit?: () => boolean }): { committed: boolean; current: ConversationSummary | null };
  create(): Conversation;
  /** Confirma um turno inteiro, ou não grava nenhuma de suas mensagens. */
  append(conversationId: string, messages: TurnMessages): void;
  /** Retorna a janela em ordem cronológica; conversa inexistente gera erro. */
  lastMessages(conversationId: string, limit: number): StoredMessage[];
  close(): void;
}
