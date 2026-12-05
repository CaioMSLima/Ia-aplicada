import test from "node:test";
import assert from "node:assert/strict";
import { RequestObservationService } from "./request-observation.js";
import { InMemoryRequestStore } from "../store/in-memory-request-store.js";
import { RequestObservationError } from "../domain/request-observation.js";
import type { LogEntry } from "../obs/logger.js";
import { ConversationChat } from "./conversation-chat.js";
import { SqliteConversationStore } from "../store/sqlite-conversation-store.js";
import { emptyMemory } from "../memory/testing.js";
import { createChatApplication } from "../chat-application.js";
import { createOpsApplication } from "../ops-application.js";
import { SummaryCoordinator } from "./summary-coordinator.js";
import { flushUntil } from "../llm/resilience-testing.js";
const id="2f1d6930-36a5-4d80-9aec-55be2de6d823",at="2026-11-02T12:00:00.000Z";
function setup(policy:"sanitized_trace"|"metadata_only"="sanitized_trace"){
 const rows=new InMemoryRequestStore(),logs:LogEntry[]=[];
 const service=new RequestObservationService(rows,{tryWrite(e){logs.push(e);return true;}},{id:()=>id,now:()=>at,monotonic:()=>0,payloadPolicy:policy});
 return{rows,logs,service};
}
test("seal once, stable order, same timestamps and late callbacks are ignored",()=>{
 const a=setup(),h=a.service.begin();for(let i=0;i<2;i++)h.port.recordTrace({type:"action",node:"react",callId:"same",tool:"list_services"});
 h.finalize({status:500,errorCode:"INTERNAL_ERROR"});const before=a.rows.get(id);h.port.recordTrace({type:"answer",node:"resposta",content:"late"});h.port.updateMetrics({llmCalls:7});h.finalize({status:200});
 assert.deepEqual(a.rows.get(id),before);assert.deepEqual(before?.trace.map(e=>e.seq),[1,2]);assert.equal(a.logs.filter(e=>e.event==="request_finished").length,1);
});
test("512 events succeed, overflow fails capture with no partial aggregate",()=>{
 for(const count of [512,513]){const a=setup(),h=a.service.begin();for(let i=0;i<count;i++)h.port.recordTrace({type:"action",node:"react",callId:"x",tool:"list_services"});
  if(count===512){h.finalize({status:200});assert.equal(a.rows.get(id)?.trace.length,512);}else{assert.throws(()=>h.finalize({status:200}),RequestObservationError);assert.equal(a.rows.get(id),null);assert.equal(a.logs.filter(e=>e.event==="request_storage_error").length,1);}}
});
test("metadata policy and unsafe model identity cannot leak through persisted record",()=>{
 const a=setup("metadata_only"),h=a.service.begin();h.port.updateMetrics({modelUsed:"Bearer abcdefghijklmnop"});h.port.recordTrace({type:"answer",node:"resposta",content:"private"});h.finalize({status:200});
 const saved=a.rows.get(id)!;assert.deepEqual(saved.trace[0].payload,{content:null});assert.equal(saved.request.metrics.modelUsed,null);assert.equal(saved.request.metadataRedacted,true);assert.ok(!JSON.stringify(saved).includes("Bearer"));
});
test("aggregate byte overflow is capture failure rather than a truncated success",()=>{
 const a=setup(),h=a.service.begin();for(let i=0;i<512;i++)h.port.recordTrace({type:"answer",node:"resposta",content:"x".repeat(8192)});
 assert.throws(()=>h.finalize({status:200}),RequestObservationError);assert.equal(a.rows.get(id),null);
});
test("validated user identity is stored but never logged, unsafe identity is removed",()=>{
 for(const userId of ["public-user","password=private"]){const a=setup(),h=a.service.begin();h.port.updateContext({userId});h.finalize({status:200});assert.equal(a.rows.get(id)?.request.userId,userId==="public-user"?userId:null);assert.ok(!JSON.stringify(a.logs).includes(userId));}
});
test("abort before usage finally preserves unknown promptTokens and frozen prefix",async t=>{
 const ops=createOpsApplication({path:":memory:"}),conversations=new SqliteConversationStore(":memory:"),controller=new AbortController();let called=false,finish!:(v:{kind:"final";content:string})=>void;
 const app=createChatApplication(ops.tools,{conversationStore:conversations,memoryStore:emptyMemory,environment:{CHAT_MODE:"llm",OPENROUTER_API_KEY:"fake",OPENROUTER_MODEL:"primary"},summaryOptions:{enabled:false},learningOptions:{enabled:false},modelClient:{complete(){called=true;return new Promise(resolve=>{finish=resolve;});}}});
 t.after(()=>{app.close();conversations.close();ops.close();});
 const a=setup(),h=a.service.begin(),promise=app.chat.respond({userId:"u",message:"oi",strategy:"react"},{signal:controller.signal,observation:h.port});
 await flushUntil(()=>called);controller.abort();await assert.rejects(promise);h.finalize({status:null,cancelled:true});
 const saved=a.rows.get(id)!;assert.equal(saved.request.metrics.llmCalls,1);assert.equal(saved.request.metrics.promptTokens,null);assert.equal(saved.request.metrics.modelUsed,null);assert.equal(saved.request.outcome,"cancelled");assert.equal(saved.request.httpStatus,null);
 finish({kind:"final",content:"late"});await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(a.rows.get(id),saved);
});
test("summary commit is captured before later context preparation failure",async t=>{
 const store=new SqliteConversationStore(":memory:"),conversationId=store.create().id;for(let i=0;i<8;i++)store.append(conversationId,[{role:"user",content:"u"+i},{role:"assistant",content:"a"+i}]);
 const real=store.summarySnapshot.bind(store);let reads=0;store.summarySnapshot=(id)=>{if(++reads===2)throw new Error("context read failed");return real(id);};
 const summaries=new SummaryCoordinator(store,{async summarize(){return{summary:"Decisão mantida.",calls:1,promptTokens:10};}});
 const chat=new ConversationChat(store,{run(){throw new Error("must not run");}},emptyMemory,{},undefined,summaries);t.after(()=>{summaries.close();store.close();});
 const a=setup(),h=a.service.begin();await assert.rejects(chat.respond({userId:"u",message:"oi",conversationId},{observation:h.port}));h.finalize({status:500,errorCode:"INTERNAL_ERROR"});
 assert.equal(store.currentSummary(conversationId)?.revision,1);assert.deepEqual(a.rows.get(id)?.trace.map(e=>e.type),["summarize"]);assert.equal(a.rows.get(id)?.request.metrics.summaryPromptTokens,10);
});
test("cancelled summary owner is not reopened and shared turn gets no fake summarize",async t=>{
 const store=new SqliteConversationStore(":memory:"),conversationId=store.create().id;for(let i=0;i<8;i++)store.append(conversationId,[{role:"user",content:"u"},{role:"assistant",content:"a"}]);
 let called=false,finish!:(v:{summary:string;calls:number;promptTokens:number})=>void;
 const summaries=new SummaryCoordinator(store,{summarize(){called=true;return new Promise(resolve=>{finish=resolve;});}});
 const chat=new ConversationChat(store,{run(){return{answer:"ok",action:null,data:null,mode:"local"};}},emptyMemory,{},undefined,summaries);t.after(()=>{summaries.close();store.close();});
 const owner=setup(),shared=setup(),h1=owner.service.begin(),h2=shared.service.begin(),controller=new AbortController();
 const p1=chat.respond({userId:"u",message:"oi",conversationId},{signal:controller.signal,observation:h1.port});await flushUntil(()=>called);
 const p2=chat.respond({userId:"v",message:"oi",conversationId},{observation:h2.port});await new Promise(resolve=>setImmediate(resolve));controller.abort();await assert.rejects(p1);h1.finalize({status:null,cancelled:true});
 finish({summary:"Decisão mantida.",calls:1,promptTokens:10});await p2;h2.finalize({status:200});
 assert.equal(store.currentSummary(conversationId)?.revision,1);assert.equal(owner.rows.get(id)?.trace.length,0);assert.equal(shared.rows.get(id)?.trace.some(e=>e.type==="summarize"),false);assert.equal(shared.rows.get(id)?.request.metrics.summaryStatus,"shared");
});
