import { InMemoryOpsStore } from "./in-memory-ops-store.js";
import type { ApprovalStore } from "./approval-store.js";
import { ApprovalError, approvalRecordSchema, requireDecision, type ApprovalRecord, type Decision } from "../domain/approval.js";
import { IncidentNotFoundError } from "../domain/incident.js";
import { ServiceNotFoundError } from "../domain/ops.js";
export class InMemoryApprovalStore extends InMemoryOpsStore implements ApprovalStore {
  private records=new Map<string,ApprovalRecord>();
  createApproval(input:ApprovalRecord) {
    this.listServices(); // Enforces lifecycle.
    const r=approvalRecordSchema.parse(input);
    if(this.records.has(r.id)||[...this.records.values()].some(p=>p.sourceRequestId===r.sourceRequestId))throw new ApprovalError("APPROVAL_STORAGE_ERROR",500,"Proposta duplicada.");
    const c=r.command;
    if(c.tool==="open_incident") { const id=c.args.service_id; if(!this.listServices().some(s=>s.id===id))throw new ServiceNotFoundError(id); }
    else { const id=c.args.id;if(!this.listIncidents("all").some(i=>i.id===id))throw new IncidentNotFoundError(id); }
    this.records.set(r.id,structuredClone(r));
  }
  findApproval(id:string,digest:string) { this.listServices(); const r=this.records.get(id);return r?.capabilityHash===digest?structuredClone(r):null; }
  decideAndApply(id:string,digest:string,decision:Decision,clock:()=>string) {
    return this.transaction(()=>{
      const at=clock(),r=requireDecision(this.findApproval(id,digest),decision,at);
      if(r.decision!==null)return r;
      r.decision=decision;r.decidedAt=at;
      if(decision==="approve") {
        try { const c=r.command; const result=this.transaction(()=>c.tool==="open_incident"?this.openIncident(c.args):this.resolveIncident(c.args.id,c.args.summary));r.execution={status:"succeeded",result,errorCode:null}; }
        catch(error) {if(!(error instanceof IncidentNotFoundError||error instanceof ServiceNotFoundError))throw error;r.execution={status:"failed",result:null,errorCode:error.code};}
      }
      const saved=approvalRecordSchema.parse(r);this.records.set(id,structuredClone(saved));return saved;
    });
  }
}
