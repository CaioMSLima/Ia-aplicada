import { z } from "zod";

export const modelIdSchema = z.string().trim().min(1);
export const modelUsedSchema = modelIdSchema.nullable();
export const inferenceNodeSchema = z.enum(["roteador", "react", "planExecute", "executarPlano", "reflect", "revisar", "supervisor", "analista", "planejador", "executor"]);
export type InferenceNode = z.infer<typeof inferenceNodeSchema>;
export const fallbackReasonSchema = z.enum(["network", "rate_limit", "upstream", "model_unavailable", "unsupported_capability", "invalid_output"]);
export type FallbackReason = z.infer<typeof fallbackReasonSchema>;
export const fallbackEventSchema = z.strictObject({
  type: z.literal("fallback"), node: inferenceNodeSchema,
  inferenceId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  fromModel: modelIdSchema, toModel: modelIdSchema,
  reason: fallbackReasonSchema, primaryAttempts: z.number().int().min(1).max(2),
}).refine(event => event.fromModel !== event.toModel);
export type FallbackEvent = z.infer<typeof fallbackEventSchema>;
export const fallbackDiagnosticsSchema = z.strictObject({ trace: z.array(fallbackEventSchema).min(1).max(10) });
export type FallbackDiagnostics = z.infer<typeof fallbackDiagnosticsSchema>;
export interface ModelFailure { reason: FallbackReason; disposition: "retry" | "fallback" | "terminal" }

/** Only documented statuses classify upstream failures; unknown 4xx stay terminal. */
export function httpModelFailure(status: number): ModelFailure | undefined {
  if (status === 429) return { reason: "rate_limit", disposition: "retry" };
  if (status === 408 || (status >= 500 && status <= 599)) return { reason: "upstream", disposition: "retry" };
  return undefined;
}
