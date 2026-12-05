import test,{type TestContext} from "node:test";
import assert from "node:assert/strict";
import { startApplication } from "../index.js";
import { closeServer } from "./server.js";
import { InMemoryRequestStore } from "../store/in-memory-request-store.js";
import { SqliteConversationStore } from "../store/sqlite-conversation-store.js";
import { emptyMemory } from "../memory/testing.js";
import { RequestStorageError,requestSnapshotSchema,type RequestSnapshot } from "../domain/request-observation.js";
import type { LogEntry } from "../obs/logger.js";
import { MAX_BODY_BYTES } from "./body.js";
import { mkdtempSync,rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import type { ModelReply } from "../llm/model-client.js";
import { adapters,completion,flushUntil } from "../llm/resilience-testing.js";
const env={CHAT_MODE:"llm",OPENROUTER_API_KEY:"fake",OPENROUTER_MODEL:"primary"};
const final:ModelReply={kind:"final",content:"Resposta pública.",usage:{promptTokens:11}};
async function setup(t:TestContext,extra:Partial<Parameters<typeof startApplication>[1]>={}){
 const rows=new InMemoryRequestStore(),logs:LogEntry[]=[];
 const app=await startApplication(0,{opsPath:":memory:",environment:{CHAT_MODE:"local"},memoryStore:emptyMemory,requestStore:rows,logger:{tryWrite(e){logs.push(e);return true;}},...extra});
 t.after(()=>closeServer(app.server));const base="http://127.0.0.1:"+app.port;
 const send=(body:unknown={userId:"private-user",message:"liste serviços"},path="/chat")=>fetch(base+path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
 const get=async(id:string)=>{const r=await fetch(base+"/requests/"+id);assert.equal(r.status,200);return requestSnapshotSchema.parse(await r.json());};
 return{...app,base,rows,logs,send,get};
}
test("local correlation, metadata-only logs, GET read-only, and distinct retries",async t=>{
 const a=await setup(t);const r=await a.send(),body=await r.json();assert.equal(r.status,200);assert.equal(r.headers.get("x-request-id"),body.requestId);
 const saved=await a.get(body.requestId);assert.equal(saved.request.httpStatusKind,"prepared");assert.equal(saved.request.metrics.llmCalls,0);assert.equal(saved.request.metrics.toolCalls,null);assert.equal(saved.trace.length,1);assert.equal(saved.trace[0].node,"local");
 assert.equal(saved.request.userId,"private-user");
 const count=a.logs.length;assert.deepEqual(await a.get(body.requestId),saved);assert.equal(a.logs.length,count);
 assert.ok(!JSON.stringify(a.logs).includes("private-user"));assert.ok(!JSON.stringify(a.logs).includes(body.answer));
 const second=await (await a.send()).json();assert.notEqual(second.requestId,body.requestId);
 const finished=a.logs.filter(e=>e.event==="request_finished");assert.equal(finished.length,2);
});
test("pre-turn errors retain ID/body/header and do not invent metrics",async t=>{
 const a=await setup(t);
 const cases:[string,RequestInit,number][]=[
  ["/chat",{},405],["/chat?bad=1",{method:"POST"},400],
  ["/chat",{method:"POST",headers:{"content-type":"application/json"},body:"{"},400],
  ["/chat",{method:"POST",headers:{"content-type":"text/plain"},body:"{}"},415],
  ["/chat",{method:"POST",headers:{"content-type":"application/json"},body:"x".repeat(MAX_BODY_BYTES+1)},413],
  ["/chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({userId:"u",message:"oi",requestId:"not-input"})},400],
 ];
 for(const [path,init,status]of cases){const r=await fetch(a.base+path,init),body=await r.json();assert.equal(r.status,status);assert.equal(r.headers.get("x-request-id"),body.requestId);const saved=await a.get(body.requestId);assert.equal(saved.trace.length,0);assert.equal(saved.request.metricsStatus,"not_started");assert.ok(Object.values(saved.request.metrics).every(v=>v===null));if(status===405)assert.equal(r.headers.get("allow"),"POST");}
 const external="2f1d6930-36a5-4d80-9aec-55be2de6d823",r=await fetch(a.base+"/chat",{method:"POST",headers:{"content-type":"application/json","X-Request-id":external},body:JSON.stringify({message:"oi",userId:"u"})});assert.notEqual((await r.json()).requestId,external);
});
test("GET validates IDs/query/method, unknown is 404, no trace events replayed",async t=>{
 const a=await setup(t),id=(await(await a.send()).json()).requestId,count=a.logs.length;
 for(const [path,init,status]of [["/requests/bad",{},400],["/requests/00000000-0000-4000-8000-000000000000",{},404],["/requests/"+id+"?x=1",{},400],["/requests/"+id,{method:"POST"},405]] as const){const r=await fetch(a.base+path,init);assert.equal(r.status,status);if(status===405)assert.equal(r.headers.get("allow"),"GET");}
 assert.equal(a.logs.length,count);
});
test("LLM origin order, same clock, route metrics and no duplicate fallback logs",async t=>{
 const a=await setup(t,{environment:env,learningOptions:{enabled:false},summaryOptions:{enabled:false},modelClient:{async complete(){return final;}},routeModel:{async decide(){return {decision:{route:"react"},promptTokens:3};}},observationOptions:{now:()=>"2026-11-02T12:00:00.000Z"}});
 const body=await(await a.send()).json(),saved=await a.get(body.requestId);
 assert.deepEqual(saved.trace.map(e=>e.type),["route","answer"]);assert.deepEqual(saved.trace.map(e=>e.seq),[1,2]);assert.equal(saved.request.metrics.promptTokens,14);assert.equal(saved.request.metrics.modelUsed,"primary");assert.equal(saved.request.metrics.route,"react");
 assert.deepEqual(a.logs.filter(e=>e.event==="trace_event").map(e=>e.seq),[1,2]);
});
test("capture prefix survives later tool exception without final answer",async t=>{
 const conversations=new SqliteConversationStore(":memory:"),id=conversations.create().id;t.after(()=>conversations.close());
 const a=await setup(t,{environment:env,conversationStore:conversations,learningOptions:{enabled:false},summaryOptions:{enabled:false},llmOptions:{limits:{maxToolCalls:1}},modelClient:{async complete(){return {kind:"tools",usage:{promptTokens:5},message:{role:"assistant",content:null,tool_calls:["one","two"].map(id=>({id,type:"function",function:{name:"list_services",arguments:"{}"}}))}};}}});
 const r=await a.send({userId:"u",message:"liste serviços",conversationId:id,strategy:"react"}),body=await r.json();assert.equal(r.status,422);
 const saved=await a.get(body.requestId);assert.deepEqual(saved.trace.map(e=>e.type),["route","action","action","observation"]);assert.equal(saved.request.metrics.toolCalls,1);assert.equal(saved.request.metrics.modelUsed,null);assert.equal(saved.request.metricsStatus,"partial");assert.equal(conversations.lastMessages(id,8).length,0);
});
test("storage failure after history commit returns 500 same ID without replay",async t=>{
 const conversations=new SqliteConversationStore(":memory:");t.after(()=>conversations.close());let calls=0,saves=0;
 const a=await setup(t,{conversationStore:conversations,strategy:{run(){calls++;return {answer:"confirmada",action:null,data:null,mode:"local"};}},requestStore:{listStatusRows(){throw new RequestStorageError();},saveFinal(){saves++;throw new Error("SQL secret path");},get(){return null;},close(){throw new Error("external must stay open");}}});
 const r=await a.send(),body=await r.json();assert.equal(r.status,500);assert.equal(body.error.code,"REQUEST_STORAGE_ERROR");assert.equal(r.headers.get("x-request-id"),body.requestId);assert.equal(calls,1);assert.equal(saves,1);
 assert.equal((await fetch(a.base+"/requests/"+body.requestId)).status,404);assert.ok(!JSON.stringify(body).includes("secret"));assert.equal(a.logs.filter(e=>e.event==="request_finished").length,1);
 // Confirmed answer is still observed and no second strategy invocation occurs.
 assert.ok(a.logs.some(e=>e.event==="trace_event"&&e.type==="answer"));
});
test("logger failure never changes successful persistence or response",async t=>{
 const a=await setup(t,{logger:{tryWrite(){throw new Error("sink failure");}}});const r=await a.send(),body=await r.json();assert.equal(r.status,200);assert.equal((await a.get(body.requestId)).request.outcome,"succeeded");
});
test("concurrent requests and inbound ID are isolated",async t=>{
 const a=await setup(t);const replies=await Promise.all(Array.from({length:5},()=>a.send().then(r=>r.json())));assert.equal(new Set(replies.map(r=>r.requestId)).size,5);
 for(const body of replies){const saved=await a.get(body.requestId);assert.equal(saved.trace.length,1);assert.equal(saved.trace[0].seq,1);assert.equal(a.logs.filter(e=>e.requestId===body.requestId&&e.event==="request_finished").length,1);}
});
test("HTTP snapshots survive restart on same SQLite file",async t=>{
 const dir=mkdtempSync(join(tmpdir(),"request-http-")),file=join(dir,"ops.db");t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const first=await startApplication(0,{opsPath:file,environment:{CHAT_MODE:"local"},memoryStore:emptyMemory,logger:{tryWrite(){return true;}}});
 const response=await fetch("http://127.0.0.1:"+first.port+"/chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({message:"liste serviços",userId:"u"})});const id=(await response.json()).requestId;
 const saved=await(await fetch("http://127.0.0.1:"+first.port+"/requests/"+id)).json();await closeServer(first.server);
 const second=await startApplication(0,{opsPath:file,environment:{CHAT_MODE:"local"},memoryStore:emptyMemory,logger:{tryWrite(){return true;}}});try{assert.deepEqual(await(await fetch("http://127.0.0.1:"+second.port+"/requests/"+id)).json(),saved);}finally{await closeServer(second.server);}
});
test("append failure never publishes answer to persisted trace",async t=>{
 const store=new SqliteConversationStore(":memory:"),id=store.create().id;t.after(()=>store.close());store.append=()=>{throw new Error("append failed");};
 const a=await setup(t,{conversationStore:store});const r=await a.send({userId:"u",message:"liste serviços",conversationId:id}),body=await r.json();assert.equal(r.status,500);assert.equal((await a.get(body.requestId)).trace.some(e=>e.type==="answer"),false);
});
test("read failure is sanitized 500 rather than missing snapshot",async t=>{
 const a=await setup(t,{requestStore:{listStatusRows(){throw new RequestStorageError();},saveFinal(){},get(){throw new RequestStorageError();},close(){}}});const r=await fetch(a.base+"/requests/00000000-0000-4000-8000-000000000000");assert.equal(r.status,500);assert.equal((await r.json()).error.code,"REQUEST_STORAGE_ERROR");
});
test("actual fallback is persisted once and error diagnostics stay compatible",async t=>{
 const a=await setup(t,{environment:{...env,OPENROUTER_MODEL_FALLBACK:"reserve"},summaryOptions:{enabled:false},learningOptions:{enabled:false},modelFactory:adapters(wire=>wire.model==="primary"?Response.json({error:"unavailable"},{status:503}):completion("Resposta da reserva.","effective",7))});
 const r=await a.send({userId:"u",message:"oi",strategy:"react"}),body=await r.json();assert.equal(r.status,200);const saved=await a.get(body.requestId);
 assert.deepEqual(saved.trace.map(e=>e.type),["route","fallback","answer"]);assert.equal(saved.request.metrics.modelUsed,"effective");assert.equal(a.logs.filter(e=>e.event==="trace_event"&&e.type==="fallback").length,1);
});
test("shutdown seals cancelled prefix before resource closure and ignores late model",async t=>{
 let called=false,finish!:(v:ModelReply)=>void;
 const a=await setup(t,{environment:env,summaryOptions:{enabled:false},learningOptions:{enabled:false},modelClient:{complete(){called=true;return new Promise(resolve=>{finish=resolve;});}}});
 const pending=a.send({userId:"u",message:"oi",strategy:"react"}).catch(()=>null);await flushUntil(()=>called);await closeServer(a.server);await pending;
 const start=a.logs.find(e=>e.event==="request_started")!,saved=a.rows.get(start.requestId)!;assert.equal(saved.request.outcome,"cancelled");assert.equal(saved.request.metrics.promptTokens,null);assert.deepEqual(saved.trace.map(e=>e.type),["route"]);
 finish(final);await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(a.rows.get(start.requestId),saved);
 // setup registered an after hook; closing an already closed server must be harmless.
});
