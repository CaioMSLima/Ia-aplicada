import { z } from "zod";
import { containsSecret } from "./learning.js";
import type { StoredMessage } from "./conversation.js";
export const RECENT_MESSAGES = 8;
export const SUMMARY_BATCH = 8;
export const SUMMARY_MAX_CHARS = 600; // <=150 tokens estimados por chars/4.
export const SUMMARY_INPUT_TOKENS = 6000;
export const SUMMARY_MAX_CALLS = 4;
export const SNAPSHOT_MAX_CHARS = 96_000;
const sequence = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
export const summaryTextSchema = z.string().trim().min(1).max(SUMMARY_MAX_CHARS)
  .refine(text => !text.includes("\0") && !containsSecret(text), "Resumo inválido.");
export const summaryOutputSchema = z.strictObject({ summary: summaryTextSchema });
export const conversationSummarySchema = z.strictObject({
  conversationId: z.uuid(), summary: summaryTextSchema, throughSeq: sequence,
  revision: sequence, updatedAt: z.iso.datetime(),
});
export type ConversationSummary = z.infer<typeof conversationSummarySchema>;
export interface SummarySnapshot {
  readonly conversationId: string;
  readonly summary: ConversationSummary | null;
  readonly recent: readonly StoredMessage[];
  readonly eligible: readonly StoredMessage[];
  readonly eligibleCount: number;
  readonly complete: boolean;
  readonly fingerprint: string;
}
export const summarizeEventSchema = z.strictObject({
  type: z.literal("summarize"), node: z.literal("contexto"), conversationId: z.uuid(), revision: sequence, throughSeq: sequence,
  messageCount: z.number().int().min(SUMMARY_BATCH).max(Number.MAX_SAFE_INTEGER),
  estimatedSummaryTokens: z.number().int().min(1).max(150),
});
export type SummarizeEvent = z.infer<typeof summarizeEventSchema>;
export const summaryStatusSchema = z.enum(["disabled","not_due","updated","shared","cooldown","failed","conflict"]);
export type SummaryStatus = z.infer<typeof summaryStatusSchema>;
export const summaryMetricsSchema = z.strictObject({
  summaryCalls: z.number().int().min(0).max(SUMMARY_MAX_CALLS),
  summaryPromptTokens: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).nullable(),
  summaryStatus: summaryStatusSchema,
});
export type SummaryMetrics = z.infer<typeof summaryMetricsSchema>;
export type SummaryErrorCode = "SUMMARY_PROVIDER_ERROR" | "SUMMARY_INVALID_RESULT" | "SUMMARY_INPUT_TOO_LARGE" | "SUMMARY_STORAGE_ERROR" | "SUMMARY_CAPACITY" | "SUMMARY_TIMEOUT" | "SUMMARY_CLOSED";
export class SummaryError extends Error {
  constructor(readonly code: SummaryErrorCode, readonly calls = 0, readonly promptTokens: number | null = 0) {
    super("Não foi possível atualizar o resumo da conversa."); this.name = "SummaryError";
  }
}
export interface SummaryUsage { calls: number; promptTokens: number | null }
export interface SummaryResult extends SummaryUsage { summary: string }
