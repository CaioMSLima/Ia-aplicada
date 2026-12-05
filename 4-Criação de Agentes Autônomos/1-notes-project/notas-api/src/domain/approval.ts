import { z } from "zod";
import { openIncidentSchema, incidentSchema } from "./incident.js";
import { userIdSchema } from "./memory.js";

export const approvalCommandSchema = z.discriminatedUnion("tool", [
  z.strictObject({ tool: z.literal("open_incident"), args: openIncidentSchema }),
  z.strictObject({ tool: z.literal("resolve_incident"), args: z.strictObject({ id: z.uuid(), summary: z.string().nullable().default(null) }) }),
]);
export type ApprovalCommand = z.infer<typeof approvalCommandSchema>;
export const decisionSchema = z.strictObject({ decision: z.enum(["approve", "deny"]) });
export type Decision = z.infer<typeof decisionSchema>["decision"];
export const executionSchema = z.strictObject({
  status: z.enum(["not_started", "succeeded", "failed"]),
  result: incidentSchema.nullable(),
  errorCode: z.enum(["INCIDENT_NOT_FOUND", "SERVICE_NOT_FOUND", "VALIDATION_ERROR"]).nullable(),
});
export const approvalRecordSchema = z.strictObject({
  id: z.uuid(), sourceRequestId: z.uuid(), conversationId: z.uuid(), userId: userIdSchema,
  command: approvalCommandSchema, capabilityHash: z.string().regex(/^[a-f0-9]{64}$/),
  createdAt: z.iso.datetime(), expiresAt: z.iso.datetime(),
  decision: z.enum(["approve", "deny"]).nullable(), decidedAt: z.iso.datetime().nullable(),
  execution: executionSchema,
}).refine(r => r.expiresAt > r.createdAt && (r.decision === null
  ? r.decidedAt === null && r.execution.status === "not_started" && r.execution.result === null && r.execution.errorCode === null
  : r.decidedAt !== null && r.decidedAt >= r.createdAt && r.decidedAt < r.expiresAt && (r.decision === "deny"
    ? r.execution.status === "not_started" && r.execution.result === null && r.execution.errorCode === null
    : r.execution.status === "succeeded" ? r.execution.result !== null && r.execution.errorCode === null
      : r.execution.status === "failed" && r.execution.result === null && r.execution.errorCode !== null)));
export type ApprovalRecord = z.infer<typeof approvalRecordSchema>;
export function publicApproval(r: ApprovalRecord, now: string) {
  const c = r.command;
  return {
    id: r.id, sourceRequestId: r.sourceRequestId, conversationId: r.conversationId,
    state: r.decision === "approve" ? "approved" as const : r.decision === "deny" ? "denied" as const : now >= r.expiresAt ? "expired" as const : "pending" as const,
    tool: r.command.tool,
    summary: c.tool === "open_incident" ? "Abrir incidente " + c.args.severity + " para " + c.args.service_id + ": " + c.args.title : "Resolver incidente " + c.args.id,
    target: c.tool === "open_incident" ? c.args.service_id : c.args.id,
    consequences: c.tool === "open_incident" ? "Cria um registro de incidente. Não executa remediação." : "Marca o incidente como resolvido. Resumo: " + (c.args.summary ?? "não informado"),
    createdAt: r.createdAt, expiresAt: r.expiresAt,
    ...(r.decidedAt ? { decidedAt: r.decidedAt } : {}),
    decision: r.decision, execution: structuredClone(r.execution),
  };
}
export type PublicApproval = ReturnType<typeof publicApproval>;
export class ApprovalError extends Error {
  constructor(readonly code: "APPROVAL_NOT_FOUND" | "APPROVAL_ALREADY_DECIDED" | "APPROVAL_EXPIRED" | "APPROVAL_STORAGE_ERROR", readonly status: number, message: string) { super(message); this.name = "ApprovalError"; }
}
export function requireDecision(r: ApprovalRecord | null, decision: Decision, now: string): ApprovalRecord {
  if (!r) throw new ApprovalError("APPROVAL_NOT_FOUND", 404, "Proposta não encontrada.");
  if (r.decision !== null) {
    if (r.decision !== decision) throw new ApprovalError("APPROVAL_ALREADY_DECIDED", 409, "A proposta já recebeu outra decisão.");
    return r;
  }
  if (now >= r.expiresAt) throw new ApprovalError("APPROVAL_EXPIRED", 410, "A proposta expirou. Envie um novo pedido.");
  return r;
}
