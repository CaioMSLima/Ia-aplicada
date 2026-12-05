import { randomUUID } from "node:crypto";
import { requestIdSchema, requestErrorCodeSchema, emptyRequestMetrics, RequestNotFoundError, RequestStorageError, RequestObservationError, type PayloadPolicy, type RequestRecord } from "../domain/request-observation.js";
import { validate } from "../domain/validate.js";
import type { RequestStore } from "../store/request-store.js";
import { traceLog, finishLog, type MetadataLogger, type LogEntry } from "../obs/logger.js";
import { TurnObservationLedger } from "./turn-observation.js";

export interface ObservationOptions {id?:()=>string;now?:()=>string;monotonic?:()=>number;payloadPolicy?:PayloadPolicy}
export interface PreparedRequestOutcome {status:number|null;cancelled?:boolean;errorCode?:string}
export class RequestObservationService {
  constructor(private readonly store:RequestStore,private readonly logger:MetadataLogger,private readonly options:ObservationOptions={}){}
  private log(entry:LogEntry){try{this.logger.tryWrite(entry);}catch{/* sink never affects persistence */}}
  begin(){
    let schemaVersion: 1 | 2 = 1;
    const id=requestIdSchema.parse((this.options.id??randomUUID)()),now=this.options.now??(()=>new Date().toISOString()),mono=this.options.monotonic??(()=>performance.now());
    const startedAt=now(),start=mono();
    const ledger=new TurnObservationLedger(this.options.payloadPolicy??"sanitized_trace",now,e=>this.log(traceLog(id,e)));
    this.log({v:1,timestamp:startedAt,level:"info",event:"request_started",requestId:id});
    let finalized=false;
    return {requestId:id,port:ledger,useV2:()=>{schemaVersion=2;},finalize:(outcome:PreparedRequestOutcome):void=>{
      if(finalized)return;finalized=true;
      const durationMs=Math.max(0,mono()-start),finishedAt=new Date(Date.parse(startedAt)+durationMs).toISOString();
      const originalCode=outcome.cancelled?"REQUEST_CANCELLED":outcome.errorCode;
      const code=originalCode===undefined?null:requestErrorCodeSchema.safeParse(originalCode);
      if(code!==null&&!code.success)ledger.markMetadataRedacted();
      const base={schemaVersion,requestId:id,startedAt,finishedAt,durationMs,outcome:outcome.cancelled?"cancelled" as const:(outcome.status===200||outcome.status===202)?"succeeded" as const:"failed" as const,
        httpStatus:outcome.cancelled?null:outcome.status,httpStatusKind:outcome.cancelled?"not_applicable" as const:"prepared" as const,errorCode:code===null?null:code.success?code.data:"INTERNAL_ERROR" as const};
      let record:RequestRecord|undefined;
      try {const snapshot=ledger.seal(base);record=snapshot.request;this.store.saveFinal(snapshot,ledger.usage.seal());this.log(finishLog(record,"committed"));}
      catch(error){
        const failure=error instanceof RequestObservationError?error:new RequestStorageError();
        this.log({v:1,timestamp:finishedAt,level:"error",event:"request_storage_error",requestId:id,code:failure.code,originalOutcome:base.outcome,originalHttpStatus:base.httpStatus,originalErrorCode:base.errorCode});
        const failed:RequestRecord={...(record??{...base,mode:null,userId:null,conversationId:null,metrics:emptyRequestMetrics(),metricsStatus:"not_started",payloadPolicy:this.options.payloadPolicy??"sanitized_trace",metadataRedacted:false,metadataRedactionReason:null,traceCount:0}),
          outcome:outcome.cancelled?"cancelled":"failed",httpStatus:outcome.cancelled?null:500,httpStatusKind:outcome.cancelled?"not_applicable":"prepared",errorCode:outcome.cancelled?"REQUEST_CANCELLED":failure.code};
        this.log(finishLog(failed,"failed"));throw failure;
      }
    }};
  }
  find(input:unknown){const id=validate(requestIdSchema,input);let value;try{value=this.store.get(id);}catch{throw new RequestStorageError();}if(!value)throw new RequestNotFoundError();return value;}
}
