import { RequestUsageLedger, type UsageAccounting } from "./request-usage-ledger.js";
import type { TraceEvent } from "../domain/llm.js";
import { userIdSchema } from "../domain/memory.js";
import { emptyRequestMetrics, requestMetricsSchema, projectTrace, observationLimits, jsonBytes, technicalIdSchema,
  requestErrorCodeSchema, observationSecret, RequestObservationError, type RequestMetrics, type PersistedTraceEvent, type PayloadPolicy, type RequestRecord, requestSnapshotSchema } from "../domain/request-observation.js";

export interface TurnObservation {
  readonly usage?: UsageAccounting;
  recordTrace(event:TraceEvent):void;
  updateMetrics(patch:Partial<RequestMetrics>):void;
  updateContext(context:{conversationId?:string;userId?:string;mode?:"local"|"llm"}):void;
}
/** An optional observer may never throw into business execution. */
export function observe(observer:TurnObservation|undefined,operation:(port:TurnObservation)=>void):void {try{if(observer)operation(observer);}catch{/* external observer cannot replay business */}}
export class TurnObservationLedger implements TurnObservation {
  readonly usage = new RequestUsageLedger();
  private readonly events:PersistedTraceEvent[]=[];
  private metrics=emptyRequestMetrics();
  private context:{conversationId:string|null;userId:string|null;mode:"local"|"llm"|null}={conversationId:null,userId:null,mode:null};
  private failed=false;
  private sealed=false;
  private started=false;
  private bytes=0;
  private metadataRedacted=false;
  private metadataReason:RequestRecord["metadataRedactionReason"]=null;
  markMetadataRedacted(reason:NonNullable<RequestRecord["metadataRedactionReason"]>="invalid_metadata"):void {
    if(this.sealed)return;
    this.metadataRedacted=true;
    const rank={policy:1,invalid_metadata:2,size_limit:3,secret_pattern:4};
    if(!this.metadataReason||rank[reason]>rank[this.metadataReason])this.metadataReason=reason;
  }
  constructor(private readonly policy:PayloadPolicy,private readonly now:()=>string,private readonly onEvent:(event:PersistedTraceEvent)=>void){}
  recordTrace(event:TraceEvent):void {
    if(this.sealed||this.failed)return;
    try {
      if(this.events.length>=observationLimits.events)throw new RequestObservationError();
      const projected=projectTrace(event,this.events.length+1,this.now(),this.policy);
      this.bytes+=jsonBytes(projected);
      if(this.bytes>observationLimits.aggregateBytes)throw new RequestObservationError();
      this.events.push(projected);
      try{this.onEvent(projected);}catch{/* logger fault is isolated */}
    }catch{this.failed=true;}
  }
  updateMetrics(patch:Partial<RequestMetrics>):void {
    if(this.sealed||this.failed)return;
    try {
      const projected={...patch};
      if(projected.modelUsed!==undefined&&projected.modelUsed!==null&&!technicalIdSchema.safeParse(projected.modelUsed).success){this.markMetadataRedacted(observationSecret(projected.modelUsed)?"secret_pattern":"invalid_metadata");projected.modelUsed=null;}
      if(projected.routeReason!==undefined&&!requestMetricsSchema.shape.routeReason.safeParse(projected.routeReason).success){this.markMetadataRedacted();projected.routeReason=null;}
      this.metrics=requestMetricsSchema.parse({...this.metrics,...projected});this.started=true;
    }catch{this.failed=true;}
  }
  updateContext(context:{conversationId?:string;userId?:string;mode?:"local"|"llm"}):void{
    if(this.sealed||this.failed)return;
    const {userId,...rest}=context;
    this.context={...this.context,...rest};
    if(userId!==undefined){
      if(!userIdSchema.safeParse(userId).success||observationSecret(userId)){this.context.userId=null;this.markMetadataRedacted(observationSecret(userId)?"secret_pattern":"invalid_metadata");}
      else this.context.userId=userId;
    }
    if(context.conversationId!==undefined||context.mode!==undefined)this.started=true;
  }
  seal(base:Omit<RequestRecord,"metrics"|"metricsStatus"|"mode"|"conversationId"|"userId"|"payloadPolicy"|"traceCount"|"metadataRedacted"|"metadataRedactionReason">){
    this.sealed=true;
    if(this.failed)throw new RequestObservationError();
    try {
      const code=base.errorCode===null?null:requestErrorCodeSchema.safeParse(base.errorCode);
      const invalidCode=code!==null&&!code.success;
      const metrics={...this.metrics,modelUsed:base.outcome==="succeeded"?this.metrics.modelUsed:null};
      return requestSnapshotSchema.parse({request:{...base, schemaVersion: this.metrics.route === "team" || this.events.some(e => e.type === "handoff") ? 3 : base.schemaVersion, errorCode:invalidCode?"INTERNAL_ERROR":base.errorCode,...this.context,
        metrics,metricsStatus:!this.started?"not_started":base.outcome==="succeeded"?"complete":"partial",payloadPolicy:this.policy,
        traceCount:this.events.length,metadataRedacted:this.metadataRedacted||invalidCode,metadataRedactionReason:this.metadataReason??(invalidCode?"invalid_metadata":null)},trace:this.events});
    }catch{throw new RequestObservationError();}
  }
}
