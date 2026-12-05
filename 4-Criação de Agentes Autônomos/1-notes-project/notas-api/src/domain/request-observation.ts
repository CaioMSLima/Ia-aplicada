import { z } from "zod";
import { teamRoleSchema } from "./team.js";
import { containsSecret } from "./learning.js";
import { strategyIdSchema, ROUTE_REASONS, OVERRIDE_REASON } from "./chat-routing.js";
import { contextBreakdownSchema, tokenCountSchema } from "../context/tokens.js";
import { contextPruningSchema } from "../context/context-builder.js";
import { summaryStatusSchema } from "./conversation-summary.js";
import { fallbackReasonSchema, inferenceNodeSchema } from "./model-resilience.js";
import type { TraceEvent } from "./llm.js";
import { userIdSchema } from "./memory.js";

export const REQUEST_ERROR_CODES = ["VALIDATION_ERROR", "INVALID_URL", "INVALID_QUERY", "METHOD_NOT_ALLOWED", "UNSUPPORTED_MEDIA_TYPE", "INVALID_BODY", "BODY_TOO_LARGE", "INVALID_JSON", "CHAT_STRATEGY_UNAVAILABLE", "CONVERSATION_NOT_FOUND", "CONVERSATION_STORAGE_ERROR", "EMBEDDING_UNAVAILABLE", "MEMORY_STORAGE_ERROR", "CONTEXT_BUILD_ERROR", "LLM_PROVIDER_ERROR", "MODEL_UNAVAILABLE", "CHAT_TIMEOUT", "CHAT_EXECUTION_LIMIT", "INCIDENT_NOT_FOUND", "SERVICE_NOT_FOUND", "OPS_STORAGE_ERROR", "TASK_NOT_FOUND", "REQUEST_CANCELLED", "REQUEST_STORAGE_ERROR", "REQUEST_OBSERVATION_ERROR", "INTERNAL_ERROR"] as const;
export const requestErrorCodeSchema = z.enum(REQUEST_ERROR_CODES);
export const requestIdSchema = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
export const payloadPolicySchema = z.enum(["sanitized_trace", "metadata_only"]);
export type PayloadPolicy = z.infer<typeof payloadPolicySchema>;
export const redactionReasonSchema = z.enum(["policy", "secret_pattern", "size_limit", "invalid_metadata"]);
type RedactionReason = z.infer<typeof redactionReasonSchema>;
export const observationLimits = Object.freeze({ events: 512, payloadBytes: 16 * 1024, answerBytes: 8 * 1024, aggregateBytes: 1024 * 1024 });
export function jsonBytes(value: unknown): number { return new TextEncoder().encode(JSON.stringify(value)).byteLength; }
export function observationSecret(value: string): boolean {
  return containsSecret(value) || /\b(?:sk-(?:or-v1-)?[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9]{16,}|AKIA[A-Z0-9]{16})\b/.test(value);
}
export const technicalIdSchema = z.string().max(256).regex(/^[A-Za-z0-9._:/@+\-]+$/).refine(v => !observationSecret(v));
const nullableId = technicalIdSchema.nullable();
const approvedReason = z.enum([ROUTE_REASONS.react, ROUTE_REASONS.planExecute, ROUTE_REASONS.reflect, ROUTE_REASONS.team, OVERRIDE_REASON]);
const observationCode = z.enum(["UNKNOWN_TOOL", "INVALID_TOOL_ARGUMENTS", "MUTATION_NOT_AUTHORIZED", "VALIDATION_ERROR", "INCIDENT_NOT_FOUND", "SERVICE_NOT_FOUND", "OPS_STORAGE_ERROR"]);
const positive = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
export const tracePayloadSchemas = {
  handoff: z.strictObject({ from: z.literal("supervisor"), to: teamRoleSchema, brief: z.string().max(1000).refine(v => !observationSecret(v)).nullable() }),
  route: z.strictObject({ route: strategyIdSchema, reason: approvedReason.nullable(), override: z.boolean() }),
  action: z.strictObject({ callId: nullableId, tool: nullableId }),
  observation: z.strictObject({ callId: nullableId, tool: nullableId, status: z.enum(["success", "rejected", "error"]), code: observationCode.nullable() }),
  answer: z.strictObject({ content: z.string().refine(v => !observationSecret(v) && new TextEncoder().encode(v).length <= observationLimits.answerBytes).nullable() }),
  summarize: z.strictObject({ conversationId: z.uuid(), revision: positive, throughSeq: positive, messageCount: z.number().int().min(8).max(Number.MAX_SAFE_INTEGER), estimatedSummaryTokens: z.number().int().min(1).max(150) }),
  fallback: z.strictObject({ inferenceId: positive, fromModel: nullableId, toModel: nullableId, reason: fallbackReasonSchema, primaryAttempts: z.number().int().min(1).max(2) }),
};
const payloads = tracePayloadSchemas;
const eventBase = z.strictObject({ seq: z.number().int().min(1).max(512), occurredAt: z.iso.datetime(), redacted: z.boolean(), redactionReason: redactionReasonSchema.nullable() });
export const persistedTraceEventSchema = z.discriminatedUnion("type", [
  eventBase.extend({ type: z.literal("handoff"), node: z.literal("supervisor"), payload: payloads.handoff }),
  eventBase.extend({ type: z.literal("route"), node: z.literal("roteador"), payload: payloads.route }),
  eventBase.extend({ type: z.literal("action"), node: z.enum(["react", "executarPlano", "reflect", "analista", "executor"]), payload: payloads.action }),
  eventBase.extend({ type: z.literal("observation"), node: z.literal("ferramentas"), payload: payloads.observation }),
  eventBase.extend({ type: z.literal("answer"), node: z.enum(["resposta", "local"]), payload: payloads.answer }),
  eventBase.extend({ type: z.literal("summarize"), node: z.literal("contexto"), payload: payloads.summarize }),
  eventBase.extend({ type: z.literal("fallback"), node: inferenceNodeSchema, payload: payloads.fallback }),
]).refine(v => v.redacted === (v.redactionReason !== null) && jsonBytes(v.payload) <= observationLimits.payloadBytes);
export type PersistedTraceEvent = z.infer<typeof persistedTraceEventSchema>;
export const requestMetricsSchema = z.strictObject({
  llmCalls: z.number().int().min(0).max(10).nullable(), toolCalls: z.number().int().min(0).max(20).nullable(),
  latencyMs: z.number().nonnegative().max(Number.MAX_SAFE_INTEGER).nullable(), promptTokens: tokenCountSchema.nullable(),
  contextBreakdown: contextBreakdownSchema.nullable(), contextPruning: contextPruningSchema.nullable(),
  historyMessages: z.number().int().min(0).max(8).nullable(), recalledMemories: z.number().int().min(0).max(3).nullable(),
  summaryCalls: z.number().int().min(0).max(4).nullable(), summaryPromptTokens: tokenCountSchema.nullable(), summaryStatus: summaryStatusSchema.nullable(),
  route: strategyIdSchema.nullable(), routeReason: approvedReason.nullable(), modelUsed: nullableId,
}).refine(v => v.routeReason === null || (v.route !== null && (v.routeReason === ROUTE_REASONS[v.route] || v.routeReason === OVERRIDE_REASON)));
export type RequestMetrics = z.infer<typeof requestMetricsSchema>;
export function emptyRequestMetrics(): RequestMetrics {
  return { llmCalls:null, toolCalls:null, latencyMs:null, promptTokens:null, contextBreakdown:null, contextPruning:null, historyMessages:null, recalledMemories:null, summaryCalls:null, summaryPromptTokens:null, summaryStatus:null, route:null, routeReason:null, modelUsed:null };
}
export const requestRecordSchema = z.strictObject({
  schemaVersion: z.union([z.literal(1),z.literal(2),z.literal(3)]), requestId: requestIdSchema, startedAt: z.iso.datetime(), finishedAt: z.iso.datetime(),
  durationMs: z.number().nonnegative().max(Number.MAX_SAFE_INTEGER), outcome: z.enum(["succeeded", "failed", "cancelled"]),
  httpStatus: z.number().int().min(200).max(599).nullable(), httpStatusKind: z.enum(["prepared", "not_applicable"]),
  mode: z.enum(["local", "llm"]).nullable(), userId:userIdSchema.refine(v=>!observationSecret(v)).nullable(), conversationId: z.uuid().nullable(), errorCode: requestErrorCodeSchema.nullable(),
  metricsStatus: z.enum(["not_started", "partial", "complete"]), metrics: requestMetricsSchema,
  payloadPolicy: payloadPolicySchema, metadataRedacted: z.boolean(), metadataRedactionReason: redactionReasonSchema.nullable(), traceCount: z.number().int().min(0).max(512),
}).refine(v => v.finishedAt >= v.startedAt && v.metadataRedacted === (v.metadataRedactionReason !== null)
  && (v.outcome === "cancelled" ? v.httpStatus === null && v.httpStatusKind === "not_applicable" && v.errorCode === "REQUEST_CANCELLED"
    : v.httpStatusKind === "prepared" && (v.outcome === "succeeded" ? (v.httpStatus === 200 || (v.schemaVersion >= 2 && v.httpStatus === 202)) && v.errorCode === null : v.httpStatus !== null && v.httpStatus >= 400 && v.errorCode !== null))
  && (v.metricsStatus !== "not_started" || Object.values(v.metrics).every(x => x === null))
  && (v.outcome === "succeeded" || v.metrics.modelUsed === null));
export type RequestRecord = z.infer<typeof requestRecordSchema>;
export const requestSnapshotSchema = z.strictObject({ request: requestRecordSchema, trace: z.array(persistedTraceEventSchema).max(512) })
  .refine(v => v.request.traceCount === v.trace.length && v.trace.every((e,i) => e.seq === i+1)
    && (v.request.payloadPolicy !== "metadata_only" || v.trace.every(e => e.type !== "answer" || e.payload.content === null))
    && (v.request.schemaVersion === 3 || (v.request.metrics.route !== "team" && v.trace.every(e =>
      e.type !== "handoff" && !["supervisor","analista","planejador","executor"].includes(e.node)
      && (e.type !== "route" || e.payload.route !== "team"))))
    && jsonBytes(v) <= observationLimits.aggregateBytes);
export type RequestSnapshot = z.infer<typeof requestSnapshotSchema>;

export class RequestStorageError extends Error { readonly code = "REQUEST_STORAGE_ERROR"; constructor() { super("Não foi possível persistir a observação da requisição."); } }
export class RequestObservationError extends Error { readonly code = "REQUEST_OBSERVATION_ERROR"; constructor() { super("Não foi possível registrar a observação da requisição."); } }
export class RequestNotFoundError extends Error { readonly code = "REQUEST_NOT_FOUND"; constructor() { super("Requisição não encontrada."); } }

/** Select before serializing. Never retain arbitrary producer payloads. */
export function projectTrace(event: TraceEvent, seq: number, occurredAt: string, policy: PayloadPolicy): PersistedTraceEvent {
  let reason: RedactionReason | null = null;
  const ranks = { policy:1, invalid_metadata:2, size_limit:3, secret_pattern:4 };
  const redact = (r: RedactionReason) => { if (!reason || ranks[r] > ranks[reason]) reason = r; };
  const id = (value: string) => { if (technicalIdSchema.safeParse(value).success) return value; redact(observationSecret(value) ? "secret_pattern" : "invalid_metadata"); return null; };
  let payload: unknown;
  switch (event.type) {
    case "handoff": {
      let brief: string | null = event.brief;
      if (policy === "metadata_only") { brief = null; redact("policy"); }
      if (observationSecret(event.brief)) { brief = null; redact("secret_pattern"); }
      else if (event.brief.length > 1000) { brief = null; redact("size_limit"); }
      payload = { from: event.from, to: event.to, brief }; break;
    }
    case "route": {
      const safe = event.reason === ROUTE_REASONS[event.route] || event.reason === OVERRIDE_REASON;
      if (!safe) redact("invalid_metadata");
      payload = { route:event.route, reason:safe ? event.reason : null, override:event.override }; break;
    }
    case "action": payload = { callId:id(event.callId), tool:id(event.tool) }; break;
    case "observation": {
      const code = observationCode.safeParse(event.code);
      if (event.code !== undefined && !code.success) redact("invalid_metadata");
      payload = { callId:id(event.callId), tool:id(event.tool), status:event.status, code:code.success ? code.data : null }; break;
    }
    case "answer": {
      let content: string | null = event.content;
      if (policy === "metadata_only") { content = null; redact("policy"); }
      if (observationSecret(event.content)) { content = null; redact("secret_pattern"); }
      else if (new TextEncoder().encode(event.content).length > observationLimits.answerBytes || jsonBytes({content:event.content}) > observationLimits.payloadBytes) { content = null; redact("size_limit"); }
      payload = { content }; break;
    }
    case "summarize": payload = { conversationId:event.conversationId, revision:event.revision, throughSeq:event.throughSeq, messageCount:event.messageCount, estimatedSummaryTokens:event.estimatedSummaryTokens }; break;
    case "fallback": payload = { inferenceId:event.inferenceId, fromModel:id(event.fromModel), toModel:id(event.toModel), reason:event.reason, primaryAttempts:event.primaryAttempts }; break;
  }
  return persistedTraceEventSchema.parse({ seq, occurredAt, type:event.type, node:event.node, payload, redacted:reason !== null, redactionReason:reason });
}
