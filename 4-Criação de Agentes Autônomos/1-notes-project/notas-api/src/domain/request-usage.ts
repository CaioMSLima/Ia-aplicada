import { z } from "zod";
import { technicalIdSchema } from "./request-observation.js";

export const countSchema = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
export const decimalUsdSchema = z.string().max(700).regex(/^(?:0|[1-9][0-9]*)(?:\.[0-9]*[1-9])?$/);
export class StatusAggregationError extends Error {
  readonly code = "STATUS_AGGREGATION_ERROR";
  constructor() { super("Não foi possível agregar as métricas das requisições."); }
}
export function addCount(a: number, b: number): number {
  const sum = a + b;
  if (!Number.isSafeInteger(sum) || sum < 0) throw new StatusAggregationError();
  return sum;
}
function decimal(coefficient: bigint, scale: number): string {
  const digits = coefficient.toString().padStart(scale + 1, "0");
  return scale ? (digits.slice(0, -scale) + "." + digits.slice(-scale)).replace(/\.?0+$/, "") || "0" : digits;
}
export function usd(value: number): string {
  if (!Number.isFinite(value) || value < 0) throw new StatusAggregationError();
  const [mantissa, exponent = "0"] = value.toString().split("e");
  const [whole, fraction = ""] = mantissa.split(".");
  const scale = fraction.length - Number(exponent);
  const coefficient = BigInt(whole + fraction);
  return scale < 0 ? (coefficient * 10n ** BigInt(-scale)).toString() : decimal(coefficient, scale);
}
export function addUsd(a: string, b: string): string {
  const [aw, af = ""] = decimalUsdSchema.parse(a).split(".");
  const [bw, bf = ""] = decimalUsdSchema.parse(b).split(".");
  const scale = Math.max(af.length, bf.length);
  const sum = BigInt(aw + af.padEnd(scale, "0")) + BigInt(bw + bf.padEnd(scale, "0"));
  return decimalUsdSchema.parse(decimal(sum, scale));
}
const tokenAccumulator = z.strictObject({ knownSum: countSchema, unknownAttempts: countSchema });
const costAccumulator = z.strictObject({ knownSum: decimalUsdSchema, unknownAttempts: countSchema });
export const requestUsageSchema = z.strictObject({
  version: z.literal(1), scopeComplete: z.boolean(), attempts: countSchema,
  tokens: z.strictObject({ prompt: tokenAccumulator, completion: tokenAccumulator, total: tokenAccumulator }),
  cost: costAccumulator,
}).refine(v => [...Object.values(v.tokens), v.cost].every(c =>
  c.unknownAttempts <= v.attempts && (v.attempts !== 0 || (c.unknownAttempts === 0 && (c.knownSum === 0 || c.knownSum === "0")))));
export type RequestUsage = z.infer<typeof requestUsageSchema>;
export interface AttemptUsage { prompt: number | null; completion: number | null; total: number | null; cost: string | null }
export interface ReturnedUsage { promptTokens?: unknown; completionTokens?: unknown; totalTokens?: unknown; costUsd?: unknown }
const token = (value: unknown): number | null => { const parsed = countSchema.safeParse(value); return parsed.success ? parsed.data : null; };
const object = (value: unknown): Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
export function projectUsage(payload: unknown, configuredModel?: string): AttemptUsage {
  const root = object(payload), usage = object(root.usage);
  const parsedCost = z.number().nonnegative().finite().safeParse(usage.cost);
  let cost = parsedCost.success ? usd(parsedCost.data) : null;
  const effective = technicalIdSchema.safeParse(root.model);
  const configured = technicalIdSchema.safeParse(configuredModel);
  if ((configured.success && configured.data.endsWith(":free"))
    || (effective.success && effective.data.endsWith(":free") && (cost === null || cost === "0"))) cost = "0";
  return { prompt: token(usage.prompt_tokens), completion: token(usage.completion_tokens), total: token(usage.total_tokens), cost };
}
export function returnedUsage(value: ReturnedUsage | undefined, model?: string): AttemptUsage {
  const projected = projectUsage({ usage: { prompt_tokens: value?.promptTokens, completion_tokens: value?.completionTokens, total_tokens: value?.totalTokens } }, model);
  const cost = decimalUsdSchema.safeParse(value?.costUsd);
  if (projected.cost === null && cost.success) projected.cost = cost.data;
  return projected;
}
export function emptyUsage(): RequestUsage {
  return { version: 1, scopeComplete: true, attempts: 0,
    tokens: { prompt: {knownSum:0,unknownAttempts:0}, completion:{knownSum:0,unknownAttempts:0}, total:{knownSum:0,unknownAttempts:0} },
    cost:{knownSum:"0",unknownAttempts:0} };
}
