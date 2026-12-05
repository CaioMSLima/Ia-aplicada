import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { startApplication } from "../index.js";
import { closeServer } from "./server.js";
import { emptyMemory } from "../memory/testing.js";
import { mapApprovalSeverities } from "../store/severity-codec.js";
import { approvalRecordSchema } from "../domain/approval.js";
import { SqliteOpsStore, APPROVAL_SCHEMA } from "../store/sqlite-ops-stores.js";
import { InMemoryApprovalStore } from "../store/in-memory-approval-store.js";
import { ApprovalService } from "../service/approval-service.js";
import { ServiceNotFoundError } from "../domain/ops.js";
import { ApprovalError } from "../domain/approval.js";
import { parseCorsOrigins } from "./cors.js";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const origin="http://127.0.0.1:5173";
async function setup(t:TestContext,options:Parameters<typeof startApplication>[1]={}) {
  const app=await startApplication(0,{opsPath:":memory:",environment:{CHAT_MODE:"local"},memoryStore:emptyMemory,logger:{tryWrite(){return true;}},corsOrigins:[origin],...options});
  t.after(()=>closeServer(app.server));
  const base="http://127.0.0.1:"+app.port;
  const send=(body:unknown)=>fetch(base+"/chat",{method:"POST",headers:{"Content-Type":"application/json",Origin:origin},body:JSON.stringify(body)});
  const chat=(message:string,extra:object={})=>send({message,userId:"test",approvalMode:"required",...extra});
  return {base,send,chat};
}
test("required local: 202 before write, deny, approve, idempotency, tokens and mixed snapshots",async t=>{
  const a=await setup(t);
  const pending=await a.chat("abra um incidente medium do checkout"),body=await pending.json();
  assert.equal(pending.status,202,JSON.stringify(body));assert.equal(body.approval.state,"pending");
  const count=async()=>{const r=await a.chat("liste incidentes");return (await r.json()).data.length;};
  assert.equal(await count(),0);
  const url=a.base+"/approvals/"+body.approval.id;
  assert.equal((await fetch(url)).status,401);
  assert.equal((await fetch(url,{headers:{Authorization:"Bearer "+"x".repeat(43)}})).status,404);
  const decide=(decision:string)=>fetch(url+"/decision",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+body.approvalToken,Origin:origin},body:JSON.stringify({decision})});
  const approved=await decide("approve"),result=await approved.json();assert.equal(approved.status,200,JSON.stringify(result));assert.equal(result.approval.execution.status,"succeeded");
  assert.equal(await count(),1);assert.deepEqual(await(await decide("approve")).json(),result);
  assert.equal((await decide("deny")).status,409);
  const saved=await(await fetch(a.base+"/requests/"+body.requestId)).json();assert.equal(saved.request.schemaVersion,2);assert.equal(saved.request.httpStatus,202);assert.equal(saved.request.outcome,"succeeded");
  assert.ok(!JSON.stringify(saved).includes(body.approvalToken));
  const legacy=await(await a.send({message:"liste serviços",userId:"test"})).json();
  assert.equal((await(await fetch(a.base+"/requests/"+legacy.requestId)).json()).request.schemaVersion,1);
  const denyBody=await(await a.chat("abra um incidente high do payments")).json();
  const denied=await fetch(a.base+"/approvals/"+denyBody.approval.id+"/decision",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+denyBody.approvalToken},body:JSON.stringify({decision:"deny"})});
  assert.equal((await denied.json()).approval.state,"denied");assert.equal(await count(),1);
  const status=await(await fetch(a.base+"/status")).json();assert.equal(status.summary.error,0);assert.ok(status.summary.total>=5);
});
test("CORS preflight, error responses, header restrictions and no business on OPTIONS",async t=>{
  const a=await setup(t);
  for(const path of ["/chat","/approvals/00000000-0000-4000-8000-000000000000/decision"]) {
    const r=await fetch(a.base+path,{method:"OPTIONS",headers:{Origin:origin,"Access-Control-Request-Method":"POST","Access-Control-Request-Headers":"Content-Type, Authorization"}});
    assert.equal(r.status,204);assert.equal(r.headers.get("access-control-allow-origin"),origin);
  }
  const bad=await a.chat("");assert.equal(bad.status,400);assert.equal(bad.headers.get("access-control-allow-origin"),origin);
  const rejected=await fetch(a.base+"/chat",{method:"OPTIONS",headers:{Origin:"https://evil.test","Access-Control-Request-Method":"POST"}});
  assert.equal(rejected.status,403);assert.equal(rejected.headers.get("access-control-allow-origin"),null);
  assert.equal((await fetch(a.base+"/chat",{method:"OPTIONS",headers:{Origin:origin,"Access-Control-Request-Method":"POST","Access-Control-Request-Headers":"X-Evil"}})).status,403);
  assert.equal((await(await fetch(a.base+"/status")).json()).summary.total,1);
  for(const raw of ['["*"]','["null"]','["http://localhost/path"]',"invalid"])assert.throws(()=>parseCorsOrigins(raw));
});
for(const strategy of ["react","planExecute","reflect"] as const)test("LLM gate "+strategy,async t=>{
  let calls=0;
  const a=await setup(t,{environment:{CHAT_MODE:"llm",OPENROUTER_API_KEY:"fake",OPENROUTER_MODEL:"fake"},summaryOptions:{enabled:false},learningOptions:{enabled:false},
    modelClient:{async complete({tools}){calls++;return tools.length?{kind:"tools",message:{role:"assistant",content:null,tool_calls:[{id:"call-1",type:"function",function:{name:"open_incident",arguments:JSON.stringify({title:"Falha",service_id:"checkout",severity:"medium"})}}]}}:{kind:"final",content:"Consultar e abrir incidente autorizado."};}}});
  const r=await a.chat("abra um incidente medium do checkout",{strategy}),b=await r.json();assert.equal(r.status,202,JSON.stringify(b));
  assert.equal(b.approval.tool,"open_incident");assert.ok(b.trace.some((e:{type:string})=>e.type==="action"));
  assert.ok(!b.trace.some((e:{type:string;status?:string})=>e.type==="observation"&&e.status==="success"));assert.ok(calls<=2);
});
for (const strategy of ["local", "react", "planExecute", "reflect"] as const) test("natural request proposes medium before any effect: " + strategy, async t => {
  const dir = mkdtempSync(join(tmpdir(), "natural-request-"));
  const path = join(dir, "ops.db");
  const a = await setup(t, { opsPath: path, ...(strategy === "local" ? {} : {
    environment: { CHAT_MODE: "llm", OPENROUTER_API_KEY: "fake", OPENROUTER_MODEL: "fake" },
    summaryOptions: { enabled: false }, learningOptions: { enabled: false },
    modelClient: { async complete({ tools }) {
      return tools.length ? { kind: "tools", message: { role: "assistant", content: null, tool_calls: [{
        id: "natural", type: "function", function: { name: "open_incident", arguments: JSON.stringify({ title: "Problema de pagamento", service_id: "checkout", severity: "medium" }) },
      }] } } : { kind: "final", content: "Abrir incidente autorizado para checkout." };
    } },
  }) });
  const response = await a.chat("Quero que crie um incidente medio no checkout sobre pagamento", strategy === "local" ? {} : { strategy });
  const pending = await response.json();
  assert.equal(response.status, 202, JSON.stringify(pending));
  assert.equal(pending.approval.state, "pending");
  const db = new DatabaseSync(path, { readOnly: true });
  t.after(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });
  const count = () => db.prepare("SELECT COUNT(*) AS total FROM incidents").get()!.total;
  assert.equal(count(), 0);
  const approved = await fetch(a.base + "/approvals/" + pending.approval.id + "/decision", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + pending.approvalToken },
    body: JSON.stringify({ decision: "approve" }),
  });
  const result = await approved.json();
  assert.equal(approved.status, 200, JSON.stringify(result));
  assert.equal(result.approval.execution.result.severity, "medium");
  assert.equal(result.approval.execution.result.service_id, "checkout");
  assert.equal(count(), 1);
});

for(const backend of ["sqlite","memory"] as const)test("approval lifecycle, deadline and duplicate decisions "+backend,t=>{
  const store=backend==="sqlite"?new SqliteOpsStore(":memory:",true):new InMemoryApprovalStore();t.after(()=>store.close());
  let now="2026-11-05T12:00:00.000Z";const service=new ApprovalService(store,()=>now);
  const propose=()=>service.propose({tool:"open_incident",args:{title:"Falha",service_id:"checkout",severity:"medium"}},{requestId:crypto.randomUUID(),conversationId:crypto.randomUUID(),userId:"u"});
  const expired=propose();now="2026-11-05T12:15:00.000Z";assert.equal(service.find(expired.approval.id,expired.approvalToken).approval.state,"expired");
  assert.throws(()=>service.decide(expired.approval.id,expired.approvalToken,{decision:"approve"}),e=>e instanceof ApprovalError&&e.status===410);
  const p=propose();const first=service.decide(p.approval.id,p.approvalToken,{decision:"approve"});now="2026-11-06T12:00:00.000Z";
  assert.deepEqual(service.decide(p.approval.id,p.approvalToken,{decision:"approve"}),first);assert.equal(store.listIncidents("all").length,1);
  assert.throws(()=>service.decide(p.approval.id,p.approvalToken,{decision:"deny"}),e=>e instanceof ApprovalError&&e.status===409);
});
test("rollback after effect and reopen preserve decision atomically",t=>{
  const dir=mkdtempSync(join(tmpdir(),"war-room-"));const path=join(dir,"ops.db");
  let reopened:SqliteOpsStore|undefined;
  t.after(()=>{reopened?.close();store.close();rmSync(dir,{recursive:true,force:true});});
  const store=new SqliteOpsStore(path,true),service=new ApprovalService(store);
  const p=service.propose({tool:"open_incident",args:{title:"Falha",service_id:"checkout",severity:"medium"}},{requestId:crypto.randomUUID(),conversationId:crypto.randomUUID(),userId:"u"});
  const db=new DatabaseSync(path);
  db.exec("CREATE TRIGGER reject_approval BEFORE UPDATE ON approvals BEGIN SELECT RAISE(ABORT,'test'); END");
  assert.throws(()=>service.decide(p.approval.id,p.approvalToken,{decision:"approve"}),ApprovalError);
  assert.equal(store.listIncidents("all").length,0);assert.equal(service.find(p.approval.id,p.approvalToken).approval.state,"pending");
  db.exec("DROP TRIGGER reject_approval");db.close();
  const result=service.decide(p.approval.id,p.approvalToken,{decision:"approve"});store.close();
  reopened=new SqliteOpsStore(path,true);const next=new ApprovalService(reopened);
  assert.deepEqual(next.decide(p.approval.id,p.approvalToken,{decision:"approve"}),result);assert.equal(reopened.listIncidents("all").length,1);
});

test("two processes decide one proposal without duplicating the effect",async t=>{
 const {spawn}=await import("node:child_process");const {fileURLToPath}=await import("node:url");
 const dir=mkdtempSync(join(tmpdir(),"approval-race-")),path=join(dir,"ops.db");
 const store=new SqliteOpsStore(path,true);
 t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
 const p=new ApprovalService(store).propose({tool:"open_incident",args:{title:"Falha",service_id:"checkout",severity:"medium"}},{requestId:crypto.randomUUID(),conversationId:crypto.randomUUID(),userId:"u"});
 function decide(){return new Promise<string>((resolve,reject)=>{
   const child=spawn(process.execPath,["--import","tsx",fileURLToPath(new URL("../integration/fixtures/approval-worker.ts",import.meta.url))],{stdio:["pipe","pipe","pipe"],windowsHide:true});
   let output="",errors="";child.stdout.on("data",b=>output+=b);child.stderr.on("data",b=>errors+=b);
   child.on("error",reject);child.on("exit",code=>code===0?resolve(output):reject(new Error(errors)));
   child.stdin.end(JSON.stringify({path,id:p.approval.id,token:p.approvalToken}));
 });}
 const results=await Promise.all([decide(),decide()]);
 assert.deepEqual(JSON.parse(results[0]),JSON.parse(results[1]));assert.equal(store.listIncidents("all").length,1);
});
test("same-origin requests work without explicit CORS origin and concurrent contexts stay isolated",async t=>{
 const a=await setup(t,{corsOrigins:[]});
 const direct=await fetch(a.base+"/chat",{method:"POST",headers:{Origin:a.base,"Content-Type":"application/json"},body:JSON.stringify({message:"liste serviços",userId:"u",approvalMode:"required"})});assert.equal(direct.status,200);
 const [read,write]=await Promise.all([
  a.send({message:"liste serviços",userId:"read",approvalMode:"required"}),
  fetch(a.base+"/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:"abra um incidente medium do checkout",userId:"write",approvalMode:"required"})})
 ]);
 assert.equal(read.status,403);assert.equal(write.status,202);
 const body=await write.json();
 const {chat202Schema}=await import(new URL("../../web/src/api/contracts.ts",import.meta.url).href);
 assert.ok(chat202Schema.safeParse(body).success);
 const {normalizeTrace}=await import(new URL("../../web/src/api/trace.ts",import.meta.url).href);assert.ok(normalizeTrace(body.trace).length);
});
test("SQL constraints reject closed-domain corruption in proposals",()=>{
 const db=new DatabaseSync(":memory:");
 try {
  const schema=approvalRecordSchema.parse({id:crypto.randomUUID(),sourceRequestId:crypto.randomUUID(),conversationId:crypto.randomUUID(),userId:"u",command:{tool:"open_incident",args:{title:"Falha",service_id:"checkout",severity:"medium"}},capabilityHash:"a".repeat(64),createdAt:"2026-11-05T12:00:00.000Z",expiresAt:"2026-11-05T12:15:00.000Z",decision:null,decidedAt:null,execution:{status:"not_started",result:null,errorCode:null}});
  db.exec(APPROVAL_SCHEMA);
  const insert=db.prepare("INSERT INTO approvals VALUES(?,?,?,?)");
  for(const patch of [{command:{...schema.command,args:{...schema.command.args,severity:"sev4"}}},{decision:"unexpected"},{execution:{status:"running",result:null,errorCode:null}}]){
   assert.throws(()=>insert.run(schema.id,schema.sourceRequestId,schema.capabilityHash,JSON.stringify(mapApprovalSeverities({...schema,...patch},"encode"))),/CHECK/);
  }
  insert.run(schema.id,schema.sourceRequestId,schema.capabilityHash,JSON.stringify(mapApprovalSeverities(schema,"encode")));
 }finally{db.close();}
});

test("approval route rejects malformed decisions and resolve is gated too",async t=>{
 const a=await setup(t);
 const p=await(await a.chat("abra um incidente medium do checkout")).json();
 const url=a.base+"/approvals/"+p.approval.id,headers={Authorization:"Bearer "+p.approvalToken,"Content-Type":"application/json"};
 for(const body of [{decision:"approve",args:{}},{decision:"maybe"},null]){
   assert.equal((await fetch(url+"/decision",{method:"POST",headers,body:JSON.stringify(body)})).status,400);
 }
 assert.equal((await fetch(url+"/decision",{headers})).status,405);
 assert.equal((await fetch(url+"?extra=1",{headers})).status,400);
 const created=await(await fetch(url+"/decision",{method:"POST",headers,body:JSON.stringify({decision:"approve"})})).json();
 const incident=created.approval.execution.result;
 const r=await a.chat("resolva o incidente "+incident.id+" resumo: recuperado"),pending=await r.json();assert.equal(r.status,202);assert.equal(pending.approval.tool,"resolve_incident");
 const resolved=await fetch(a.base+"/approvals/"+pending.approval.id+"/decision",{method:"POST",headers:{Authorization:"Bearer "+pending.approvalToken,"Content-Type":"application/json"},body:JSON.stringify({decision:"approve"})});
 const final=await resolved.json();assert.equal(final.approval.execution.result.status,"resolved");assert.equal(final.approval.execution.result.summary,"recuperado");
 const no=await a.chat("não abra um incidente medium do checkout");assert.equal(no.status,200);assert.equal((await no.json()).approval,undefined);
});
test("mock rolls back even a partially applied domain failure",t=>{
 const store=new InMemoryApprovalStore();t.after(()=>store.close());const service=new ApprovalService(store);
 const p=service.propose({tool:"open_incident",args:{title:"Falha",service_id:"checkout",severity:"medium"}},{requestId:crypto.randomUUID(),conversationId:crypto.randomUUID(),userId:"u"});
 const original=store.openIncident.bind(store);
 store.openIncident=input=>{original(input);throw new ServiceNotFoundError("checkout");};
 const result=service.decide(p.approval.id,p.approvalToken,{decision:"approve"});
 assert.equal(result.approval.execution.status,"failed");assert.equal(store.listIncidents("all").length,0);
});
