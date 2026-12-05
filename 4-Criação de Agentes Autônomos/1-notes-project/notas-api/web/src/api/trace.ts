import { z } from "zod";
const text=z.string().min(1),maybe=text.nullable();
const route=z.enum(["react","planExecute","reflect","team"]);
const definitions={
 handoff:z.object({from:z.literal("supervisor"),to:z.enum(["analista","planejador","executor"]),brief:maybe}),
 route:z.object({route,reason:maybe,override:z.boolean()}),
 action:z.object({callId:maybe,tool:maybe}),
 observation:z.object({callId:maybe,tool:maybe,status:z.enum(["success","rejected","error"]),code:text.nullable().optional(),message:text.optional()}),
 answer:z.object({content:maybe}),
 summarize:z.object({conversationId:z.uuid(),revision:z.number().int().positive(),throughSeq:z.number().int().positive(),messageCount:z.number().int().nonnegative(),estimatedSummaryTokens:z.number().nonnegative()}),
 fallback:z.object({inferenceId:z.number().int().positive(),fromModel:maybe,toModel:maybe,reason:text,primaryAttempts:z.number().int().positive()}),
};
export type KnownTraceType=keyof typeof definitions;
export interface TraceItem {type:KnownTraceType|"unsupported";node:string;fields:Record<string,unknown>;seq:number;time?:string;redacted:boolean;reason?:string|null}
export function normalizeTrace(input:unknown,persisted=false):TraceItem[] {
 return z.array(z.unknown()).max(512).parse(input).map((raw,i)=>{
  const e=z.object({type:text,node:text}).passthrough().parse(raw);
  if(!Object.hasOwn(definitions,e.type))return {type:"unsupported",node:e.node,fields:{tipo:e.type},seq:i+1,redacted:false};
  const type=e.type as KnownTraceType;
  const nodes:Record<KnownTraceType,string[]>={handoff:["supervisor"],route:["roteador"],action:["react","executarPlano","reflect","analista","executor"],observation:["ferramentas"],answer:["local","resposta"],summarize:["contexto"],fallback:["roteador","react","planExecute","executarPlano","reflect","revisar","supervisor","analista","planejador","executor"]};
  if(!nodes[type].includes(e.node))throw Error("Nó de trace inválido.");
  if(persisted) {
   const meta=z.object({seq:z.number().int().positive(),occurredAt:z.iso.datetime(),redacted:z.boolean(),redactionReason:text.nullable(),payload:z.unknown()}).parse(raw);
   if(meta.seq!==i+1||meta.redacted!==(meta.redactionReason!==null))throw Error("Sequência ou ocultação de trace inválida.");
   return {type,node:e.node,fields:definitions[type].parse(meta.payload),seq:meta.seq,time:meta.occurredAt,redacted:meta.redacted,reason:meta.redactionReason};
  }
  // The inline producer has stricter non-null identifiers; persisted redaction permits null.
  const fields=definitions[type].parse(e);
  if(Object.values(fields).some(v=>v===null))throw Error("Evento inline incompleto.");
  return {type,node:e.node,fields,seq:i+1,redacted:false};
 });
}
export const labels:Record<TraceItem["type"],string>={handoff:"Handoff",route:"Roteamento",action:"Ação solicitada",observation:"Observação",answer:"Resposta",summarize:"Sumarização",fallback:"Alternativa de modelo",unsupported:"Evento não suportado"};
