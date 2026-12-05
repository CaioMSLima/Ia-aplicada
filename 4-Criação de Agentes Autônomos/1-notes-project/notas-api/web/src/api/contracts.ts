import { z } from "zod";
export const messageSchema=z.string().trim().min(1,"Escreva uma mensagem.").max(2000,"Use até 2.000 caracteres.").refine(v=>!v.includes("\0"),"A mensagem contém um caractere inválido.");
const incident=z.object({id:z.string(),title:z.string(),service_id:z.string(),severity:z.enum(["high","medium","low"]),status:z.enum(["open","mitigated","resolved"]),created_at:z.string(),resolved_at:z.string().nullable(),summary:z.string().nullable()});
const execution=z.object({status:z.enum(["not_started","succeeded","failed"]),result:incident.nullable(),errorCode:z.enum(["INCIDENT_NOT_FOUND","SERVICE_NOT_FOUND","VALIDATION_ERROR"]).nullable()});
export const approvalSchema=z.object({
 id:z.uuid(),sourceRequestId:z.uuid(),conversationId:z.uuid(),state:z.enum(["pending","approved","denied","expired"]),
 tool:z.enum(["open_incident","resolve_incident"]),summary:z.string().min(1),target:z.string().min(1),consequences:z.string().min(1),
 createdAt:z.iso.datetime(),expiresAt:z.iso.datetime(),decidedAt:z.iso.datetime().optional(),decision:z.enum(["approve","deny"]).nullable(),execution,
}).refine(a=>a.expiresAt>a.createdAt && (a.state==="approved"
 ? a.decision==="approve"&&a.decidedAt!==undefined&&(a.execution.status==="succeeded"?a.execution.result!==null&&a.execution.errorCode===null:a.execution.status==="failed"&&a.execution.result===null&&a.execution.errorCode!==null)
 : a.state==="denied"?a.decision==="deny"&&a.decidedAt!==undefined&&a.execution.status==="not_started"&&a.execution.result===null
 : a.decision===null&&a.decidedAt===undefined&&a.execution.status==="not_started"&&a.execution.result===null));
export type Approval=z.infer<typeof approvalSchema>;
const base=z.object({answer:z.string().min(1),action:z.string().nullable(),data:z.unknown(),mode:z.enum(["local","llm"]),conversationId:z.uuid(),requestId:z.uuid(),metrics:z.record(z.string(),z.unknown()),trace:z.array(z.unknown()).optional()});
export const chat200Schema=base.extend({approval:z.never().optional(),approvalToken:z.never().optional()});
export const chat202Schema=base.extend({action:z.null(),data:z.null(),approval:approvalSchema,approvalToken:z.string().regex(/^[A-Za-z0-9_-]{43}$/)})
.refine(b=>b.approval.state==="pending"&&b.approval.sourceRequestId===b.requestId&&b.approval.conversationId===b.conversationId);
export type ChatResponse=z.infer<typeof chat200Schema>|z.infer<typeof chat202Schema>;
export const approvalResponseSchema=z.object({approval:approvalSchema});
