import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync,rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { SqliteOpsStore } from "./sqlite-ops-stores.js";
import { ApprovalService } from "../service/approval-service.js";
import { incidentSeveritySchema } from "../domain/incident.js";
import { authorizeMutation } from "../agents/mutation-policy.js";

test("public contract uses only low medium high, with mediu accepted in chat",()=>{
 for(const severity of ["low","medium","high"])assert.equal(incidentSeveritySchema.parse(severity),severity);
 for(const severity of ["sev1","sev2","sev3","critical","mediu"])assert.equal(incidentSeveritySchema.safeParse(severity).success,false);
 for(const severity of ["sev1","sev2","sev3","critical"])assert.equal(authorizeMutation("abra um incidente "+severity+" do checkout",["checkout"]).kind,"none");
 assert.deepEqual(authorizeMutation("abra um incidente mediu do checkout",["checkout"]),{kind:"open",serviceId:"checkout",severity:"medium"});
});
test("legacy SQLite rows and pending/completed approvals remain readable with new public names",()=>{
 const dir=mkdtempSync(join(tmpdir(),"opspilot-severity-")),path=join(dir,"ops.db");
 let store:SqliteOpsStore|undefined,db:DatabaseSync|undefined;
 try {
  store=new SqliteOpsStore(path,true);store.close();store=undefined;
  db=new DatabaseSync(path);
  for(const [id,severity]of [["old-high","sev1"],["old-medium","sev2"],["old-low","sev3"]]){
   db.prepare("INSERT INTO incidents(id,title,service_id,severity,status) VALUES(?,?,'checkout',?,'open')").run(id,"Título histórico "+severity,severity);
  }
  db.close();db=undefined;
  store=new SqliteOpsStore(path,true);
  assert.deepEqual(store.listIncidents("all").map(i=>i.severity).sort(),["high","low","medium"]);
  assert.ok(store.listAlerts("all").every(a=>["low","medium","high"].includes(a.severity)));
  assert.ok(store.listIncidents("all").some(i=>i.title==="Título histórico sev1"));
  const service=new ApprovalService(store),proposal=service.propose({tool:"open_incident",args:{title:"Novo medium",service_id:"checkout",severity:"medium"}},{requestId:crypto.randomUUID(),conversationId:crypto.randomUUID(),userId:"u"});
  store.close();store=undefined;
  db=new DatabaseSync(path);
  const pending=JSON.parse(String(db.prepare("SELECT record_json FROM approvals WHERE id=?").get(proposal.approval.id)!.record_json));
  assert.equal(pending.command.args.severity,"sev2");
  db.close();db=undefined;
  store=new SqliteOpsStore(path,true);
  const result=new ApprovalService(store).decide(proposal.approval.id,proposal.approvalToken,{decision:"approve"});
  assert.equal(result.approval.execution.result?.severity,"medium");assert.match(result.approval.summary,/medium/);
  store.close();store=undefined;
  db=new DatabaseSync(path);
  const completed=JSON.parse(String(db.prepare("SELECT record_json FROM approvals WHERE id=?").get(proposal.approval.id)!.record_json));
  assert.equal(completed.execution.result.severity,"sev2");
  db.close();db=undefined;
  store=new SqliteOpsStore(path,true);
  assert.equal(new ApprovalService(store).find(proposal.approval.id,proposal.approvalToken).approval.execution.result?.severity,"medium");
 }finally{db?.close();store?.close();rmSync(dir,{recursive:true,force:true});}
});
