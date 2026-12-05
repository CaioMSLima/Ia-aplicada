import { z } from "zod";
import type { Writable } from "node:stream";
import { requestIdSchema, requestErrorCodeSchema, technicalIdSchema, type PersistedTraceEvent, type RequestRecord } from "../domain/request-observation.js";
import { nodeIdSchema, strategyIdSchema } from "../domain/chat-routing.js";
import { fallbackReasonSchema } from "../domain/model-resilience.js";

const base = z.strictObject({ v:z.literal(1), timestamp:z.iso.datetime(), level:z.enum(["info","warn","error"]), requestId:requestIdSchema });
const n = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const logEntrySchema = z.discriminatedUnion("event",[
  base.extend({ event:z.literal("request_started") }),
  base.extend({ event:z.literal("trace_event"), seq:n, type:z.enum(["route","action","observation","answer","summarize","fallback","handoff"]), node:nodeIdSchema, redacted:z.boolean(),
    callId:technicalIdSchema.nullable().optional(), tool:technicalIdSchema.nullable().optional(), status:z.enum(["success","rejected","error"]).optional(),
    code:z.enum(["UNKNOWN_TOOL","INVALID_TOOL_ARGUMENTS","MUTATION_NOT_AUTHORIZED","VALIDATION_ERROR","INCIDENT_NOT_FOUND","SERVICE_NOT_FOUND","OPS_STORAGE_ERROR"]).nullable().optional(),
    inferenceId:n.optional(), fromModel:technicalIdSchema.nullable().optional(), toModel:technicalIdSchema.nullable().optional(), reasonCode:fallbackReasonSchema.optional(), primaryAttempts:z.number().int().min(1).max(2).optional(),
    from:z.literal("supervisor").optional(), to:z.enum(["analista","planejador","executor"]).optional(),
    route:strategyIdSchema.optional(), override:z.boolean().optional(), revision:n.optional(), throughSeq:n.optional(), messageCount:n.optional(), estimatedSummaryTokens:n.optional(),
  }),
  base.extend({ event:z.literal("request_storage_error"), code:z.enum(["REQUEST_STORAGE_ERROR","REQUEST_OBSERVATION_ERROR"]), originalOutcome:z.enum(["succeeded","failed","cancelled"]), originalHttpStatus:n.nullable(), originalErrorCode:requestErrorCodeSchema.nullable() }),
  base.extend({ event:z.literal("request_finished"), outcome:z.enum(["succeeded","failed","cancelled"]), httpStatus:n.nullable(), httpStatusKind:z.enum(["prepared","not_applicable"]), errorCode:requestErrorCodeSchema.nullable(), durationMs:z.number().nonnegative(), metricsStatus:z.enum(["not_started","partial","complete"]), persistence:z.enum(["committed","failed"]), llmCalls:n.nullable(), toolCalls:n.nullable(), promptTokens:n.nullable() }),
]).refine(e=>e.level===(e.event==="request_started"?"info":e.event==="request_storage_error"?"error":e.event==="trace_event"?
  (e.type==="fallback"||(e.type==="observation"&&e.status!=="success")?"warn":"info"):
  (e.outcome==="succeeded"?"info":e.outcome==="cancelled"||(e.httpStatus!==null&&e.httpStatus<500)?"warn":"error")));
export type LogEntry = z.infer<typeof logEntrySchema>;
export interface MetadataLogger { tryWrite(entry: LogEntry): boolean }
export function traceLog(requestId:string,e:PersistedTraceEvent): LogEntry {
  let extra: Record<string,unknown> = {};
  switch(e.type) {
    case "handoff": extra={from:e.payload.from,to:e.payload.to}; break;
    case "route": extra={route:e.payload.route,override:e.payload.override}; break;
    case "action": case "observation": extra={...e.payload}; break;
    case "fallback": { const {reason,...rest}=e.payload; extra={...rest,reasonCode:reason}; break; }
    case "summarize": { const {conversationId:_,...rest}=e.payload; extra=rest; break; }
    case "answer": break;
  }
  return logEntrySchema.parse({v:1,timestamp:e.occurredAt,level:e.type==="fallback" || (e.type==="observation" && e.payload.status!=="success") ? "warn":"info",event:"trace_event",requestId,seq:e.seq,type:e.type,node:e.node,redacted:e.redacted,...extra});
}
export function finishLog(r:RequestRecord,persistence:"committed"|"failed"):LogEntry {
  return {v:1,timestamp:r.finishedAt,level:r.outcome==="succeeded"?"info":r.outcome==="cancelled" || (r.httpStatus!==null && r.httpStatus<500)?"warn":"error",event:"request_finished",requestId:r.requestId,outcome:r.outcome,httpStatus:r.httpStatus,httpStatusKind:r.httpStatusKind,errorCode:r.errorCode,durationMs:r.durationMs,metricsStatus:r.metricsStatus,persistence,llmCalls:r.metrics.llmCalls,toolCalls:r.metrics.toolCalls,promptTokens:r.metrics.promptTokens};
}

/** Owns its listeners/queue, never the supplied stream. No response waits for drain. */
export class JsonLogger implements MetadataLogger {
  private readonly queue:string[]=[];
  private bytes=0;
  private blocked=false;
  private failed=false;
  private closed=false;
  private inflight=0;
  private readonly waiters=new Set<()=>void>();
  readonly diagnostics={rejected:0,sinkErrors:0};
  constructor(private readonly sink:Writable=process.stderr) { sink.on("error",this.onError); sink.on("drain",this.onDrain); }
  private readonly onError=()=>{this.failed=true;this.diagnostics.sinkErrors++;this.queue.length=0;this.bytes=0;this.wake();};
  private readonly onDrain=()=>{this.blocked=false;this.pump();};
  private wake(){for(const f of this.waiters)f();}
  private pump():void {
    while(!this.closed && !this.failed && !this.blocked && this.queue.length){
      const line=this.queue.shift()!;this.bytes-=Buffer.byteLength(line);this.inflight++;
      try { const accepted=this.sink.write(line,error=>{
        this.inflight--;if(error)this.onError();this.wake();
        if(this.closed&&!this.inflight)setImmediate(()=>{if(!this.inflight)this.sink.off("error",this.onError);});
      }); if(!accepted)this.blocked=true; }
      catch {this.inflight--;this.onError();}
    }
    this.wake();
  }
  tryWrite(entry:LogEntry):boolean {
    try {
      if(this.closed||this.failed)throw new Error();
      const line=JSON.stringify(logEntrySchema.parse(entry))+"\n",size=Buffer.byteLength(line);
      if(size>4096||this.queue.length>=512||this.bytes+size>1048576)throw new Error();
      this.queue.push(line);this.bytes+=size;this.pump();return !this.failed;
    }catch{this.diagnostics.rejected++;return false;}
  }
  async flush(timeoutMs=1000):Promise<boolean>{
    if(this.failed)return false;
    if(!this.queue.length&&!this.inflight)return true;
    return new Promise(resolve=>{
      const finish=(ok:boolean)=>{clearTimeout(timer);this.waiters.delete(check);resolve(ok);};
      const check=()=>{if(this.failed)finish(false);else if(!this.queue.length&&!this.inflight)finish(true);};
      const timer=setTimeout(()=>finish(false),Math.min(1000,Math.max(0,timeoutMs)));
      this.waiters.add(check);check();
    });
  }
  async close():Promise<void>{if(this.closed)return;await this.flush();this.closed=true;this.queue.length=0;this.bytes=0;this.sink.off("drain",this.onDrain);
    // Keep an error listener until callbacks admitted before timeout have completed.
    if(!this.inflight)setImmediate(()=>{if(!this.inflight)this.sink.off("error",this.onError);});
  }
}
