import { z } from "zod";
import { memoryTextSchema } from "./memory.js";

export const learningResultSchema = z.discriminatedUnion("hasLearning", [
  z.strictObject({ hasLearning: z.literal(false), fact: z.null() }),
  z.strictObject({ hasLearning: z.literal(true), fact: memoryTextSchema }),
]);
export type LearningResult = z.infer<typeof learningResultSchema>;

export const consolidationResultSchema = z.discriminatedUnion("canMerge", [
  z.strictObject({ canMerge: z.literal(false), sourceIds: z.array(z.never()).max(0), summary: z.null() }),
  z.strictObject({ canMerge: z.literal(true), sourceIds: z.array(z.uuid()).min(2).max(10), summary: memoryTextSchema }),
]);
export type ConsolidationResult = z.infer<typeof consolidationResultSchema>;

const secretPatterns = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/i,
  /\bBearer\s+[A-Za-z0-9._~+\/-]{12,}/i,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/,
  /\b(?:api[_ -]?key|token|password|senha|secret|cookie|session|otp|c[oó]digo de autentica[cç][aã]o)\s*[:=]\s*\S+/i,
  /https?:\/\/[^\s/:]+:[^\s/@]+@/i,
];
export function containsSecret(text: string): boolean { return secretPatterns.some(pattern => pattern.test(text)); }
export function isForgetRequest(text: string): boolean {
  return /\b(?:esque[cç]a|esquecer|apague|remova|delete)\b/i.test(text) && /\b(?:mem[oó]ria|prefer[eê]ncia|lembra|fato)\b/i.test(text);
}
export const LEARNING_JSON_SCHEMA = {
  type: "object", additionalProperties: false, required: ["hasLearning", "fact"],
  properties: { hasLearning: { type: "boolean" }, fact: { type: ["string", "null"] } },
} as const;
export const CONSOLIDATION_JSON_SCHEMA = {
  type: "object", additionalProperties: false, required: ["canMerge", "sourceIds", "summary"],
  properties: {
    canMerge: { type: "boolean" }, sourceIds: { type: "array", items: { type: "string", format: "uuid" }, maxItems: 10 },
    summary: { type: ["string", "null"] },
  },
} as const;
