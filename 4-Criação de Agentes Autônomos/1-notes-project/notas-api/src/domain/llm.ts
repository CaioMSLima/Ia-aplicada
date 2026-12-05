import { summarizeEventSchema } from "./conversation-summary.js";
import { z } from "zod";
import { handoffEventSchema } from "./team.js";
import { strategyIdSchema } from "./chat-routing.js";
import { fallbackEventSchema, fallbackDiagnosticsSchema, type ModelFailure, type FallbackDiagnostics, type FallbackEvent } from "./model-resilience.js";

export class ChatConfigurationError extends Error {
  readonly code = "CHAT_CONFIGURATION_ERROR";
  constructor(variable: string) { super("Configuração inválida: " + variable + "."); this.name = "ChatConfigurationError"; }
}
export class LlmProviderError extends Error {
  readonly code: string = "LLM_PROVIDER_ERROR";
  constructor(readonly failure?: ModelFailure) { super("Não foi possível obter uma resposta válida do provedor de IA."); this.name = "LlmProviderError"; }
}
export class ModelUnavailableError extends LlmProviderError {
  override readonly code = "MODEL_UNAVAILABLE";
  constructor() { super(); this.name = "ModelUnavailableError"; this.message = "Os modelos de IA estão indisponíveis no momento."; }
}
export class ChatTimeoutError extends Error {
  readonly code = "CHAT_TIMEOUT";
  constructor() { super("O tempo limite do chat foi atingido."); this.name = "ChatTimeoutError"; }
}
export class ChatExecutionLimitError extends Error {
  readonly code = "CHAT_EXECUTION_LIMIT";
  constructor() { super("O limite de execução do agente foi atingido."); this.name = "ChatExecutionLimitError"; }
}
export class ChatCancelledError extends Error {
  constructor() { super("Conversa cancelada."); this.name = "ChatCancelledError"; }
}
// Metadata is attached only to our known domain errors; no third-party state is exposed.
const diagnostics = new WeakMap<Error, FallbackDiagnostics>();
export function attachFallbackDiagnostics(error: unknown, events: readonly FallbackEvent[]): void {
  if (!events.length || !(error instanceof LlmProviderError || error instanceof ChatTimeoutError || error instanceof ChatExecutionLimitError || error instanceof ChatCancelledError)) return;
  diagnostics.set(error, fallbackDiagnosticsSchema.parse({ trace: events.map(event => ({ ...event })) }));
}
export function getFallbackDiagnostics(error: unknown): FallbackDiagnostics | undefined {
  const value = error instanceof Error ? diagnostics.get(error) : undefined;
  return value ? fallbackDiagnosticsSchema.parse(value) : undefined;
}
const text = z.string().refine(s => s.trim().length > 0);
export const toolCallSchema = z.object({
  id: text,
  type: z.literal("function"),
  function: z.object({ name: text, arguments: z.string() }),
});
export type ToolCall = z.infer<typeof toolCallSchema>;
export const assistantToolMessageSchema = z.object({
  role: z.literal("assistant"),
  content: z.string().nullable(),
  tool_calls: z.array(toolCallSchema).min(1).max(20),
});
export type AssistantToolMessage = z.infer<typeof assistantToolMessageSchema>;
export const traceEventSchema = z.discriminatedUnion("type", [
  fallbackEventSchema,
  summarizeEventSchema,
  handoffEventSchema,
  z.strictObject({ type: z.literal("route"), node: z.literal("roteador"), route: strategyIdSchema, reason: text, override: z.boolean() }),
  z.object({ type: z.literal("action"), node: z.enum(["react", "executarPlano", "reflect", "analista", "executor"]), callId: text, tool: text }),
  z.object({
    type: z.literal("observation"), node: z.literal("ferramentas"), callId: text, tool: text,
    status: z.enum(["success", "rejected", "error"]), code: text.optional(), message: text.optional(),
  }),
  z.object({ type: z.literal("answer"), node: z.enum(["resposta", "local"]), content: text }),
]);
export type TraceEvent = z.infer<typeof traceEventSchema>;
export const executionLimitsSchema = z.strictObject({
  maxLlmCalls: z.number().int().positive().max(10),
  maxToolCalls: z.number().int().positive().max(20),
  timeoutMs: z.number().int().positive().max(180_000),
});
export type ExecutionLimits = z.infer<typeof executionLimitsSchema>;
export const DEFAULT_EXECUTION_LIMITS: ExecutionLimits = { maxLlmCalls: 10, maxToolCalls: 20, timeoutMs: 180_000 };
