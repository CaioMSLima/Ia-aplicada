import test from "node:test";
import assert from "node:assert/strict";
import { OpenRouterClient } from "../llm/openrouter-client.js";
import { LlmHistorySummarizer } from "./history-summarizer.js";
import { RequestUsageLedger } from "./request-usage-ledger.js";
import { SummaryCoordinator } from "./summary-coordinator.js";
import { RequestObservationService } from "./request-observation.js";
import { InMemoryRequestStore } from "../store/in-memory-request-store.js";
import { SqliteConversationStore } from "../store/sqlite-conversation-store.js";
import { startApplication } from "../index.js";
import { closeServer } from "../http/server.js";
import { emptyMemory } from "../memory/testing.js";
import { flushUntil } from "../llm/resilience-testing.js";
const usage={prompt_tokens:20,completion_tokens:2,total_tokens:22,cost:.3};
const response=(content='{"summary":"- Decisão preservada."}')=>Response.json({model:"paid/summary",usage,choices:[{finish_reason:"stop",message:{role:"assistant",content}}]});
function conversation(store:SqliteConversationStore){
 const id=store.create().id;for(let i=0;i<8;i++)store.append(id,[{role:"user",content:"u"+i},{role:"assistant",content:"a"+i}]);return id;
}
test("local chat with paid summary reports actual summary usage once, separate from legacy graph input",async t=>{
 const conversations=new SqliteConversationStore(":memory:"),id=conversation(conversations),rows=new InMemoryRequestStore();let sends=0;
 const summarizer=new LlmHistorySummarizer(new OpenRouterClient({apiKey:"fake",model:"paid/summary"},async()=>{sends++;return response();}));
 const app=await startApplication(0,{opsPath:":memory:",environment:{CHAT_MODE:"local"},requestStore:rows,conversationStore:conversations,
  memoryStore:emptyMemory,summarizer,summaryOptions:{enabled:true},logger:{tryWrite(){return true;}}});
 t.after(async()=>{await closeServer(app.server);conversations.close();});
 const base="http://127.0.0.1:"+app.port;
 const reply=await fetch(base+"/chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({userId:"u",message:"liste serviços",conversationId:id})});
 assert.equal(reply.status,200);const body=await reply.json();assert.equal(body.metrics.promptTokens,0);assert.equal(body.metrics.summaryPromptTokens,20);
 const status=await(await fetch(base+"/status")).json();
 assert.equal(sends,1);assert.equal(status.summary.tokens.prompt.total,20);assert.equal(status.summary.tokens.completion.total,2);
 assert.equal(status.summary.tokens.total.total,22);assert.equal(status.summary.cost.total,"0.3");
});
test("structured invalid output and HTTP errors preserve usage observed before semantic validation",async()=>{
 for(const make of [()=>response("not-json"),()=>Response.json({usage},{status:500})]){
   const ledger=new RequestUsageLedger();ledger.trust();
   const client=new OpenRouterClient({apiKey:"fake",model:"paid/summary"},async()=>make());
   await assert.rejects(client.completeStructuredDetailed({name:"test",messages:[],schema:{type:"object"}},{signal:new AbortController().signal,usage:ledger}));
   const result=ledger.seal();assert.equal(result.tokens.prompt.knownSum,20);assert.equal(result.tokens.total.knownSum,22);assert.equal(result.cost.knownSum,"0.3");
   assert.equal(result.attempts,1);assert.equal(result.scopeComplete,true);
 }
});
test("summary owner cancellation freezes incomplete usage, shared consumer owns no duplicated call",async t=>{
 const conversations=new SqliteConversationStore(":memory:"),id=conversation(conversations),rows=new InMemoryRequestStore();
 let sent=false,finish!:(value:Response)=>void;
 const summarizer=new LlmHistorySummarizer(new OpenRouterClient({apiKey:"fake",model:"paid/summary"},()=>{sent=true;return new Promise(resolve=>{finish=resolve;});}));
 const summaries=new SummaryCoordinator(conversations,summarizer);
 t.after(()=>{summaries.close();conversations.close();});
 const observations=new RequestObservationService(rows,{tryWrite(){return true;}});
 const owner=observations.begin(),shared=observations.begin();owner.port.usage.trust();shared.port.usage.trust();
 const controller=new AbortController();
 const first=summaries.prepare(id,controller.signal,undefined,owner.port);await flushUntil(()=>sent);
 const second=summaries.prepare(id,undefined,undefined,shared.port);
 controller.abort();await assert.rejects(first);owner.finalize({status:null,cancelled:true});
 const window={from:"1970-01-01T00:00:00.000Z",to:"2100-01-01T00:00:00.000Z"};
 const before=structuredClone(rows.listStatusRows(window)[0]);
 assert.equal(before.usage?.attempts,1);assert.equal(before.usage?.scopeComplete,false);assert.equal(before.usage?.cost.unknownAttempts,1);
 finish(response());assert.equal((await second).metrics.summaryStatus,"shared");shared.finalize({status:200});
 const all=rows.listStatusRows(window);assert.deepEqual(all[0],before);assert.equal(all[1].usage?.attempts,0);
 assert.equal(all[1].usage?.cost.knownSum,"0");assert.equal(all[1].usage?.scopeComplete,true);
});
test("legacy graph input includes routing but not independent summary input",async t=>{
 const conversations=new SqliteConversationStore(":memory:"),id=conversation(conversations);
 const app=await startApplication(0,{opsPath:":memory:",environment:{CHAT_MODE:"llm",OPENROUTER_API_KEY:"fake",OPENROUTER_MODEL:"paid/model"},
   conversationStore:conversations,memoryStore:emptyMemory,learningOptions:{enabled:false},
   summarizer:new LlmHistorySummarizer(new OpenRouterClient({apiKey:"fake",model:"paid/summary"},async()=>response())),
   summaryOptions:{enabled:true},logger:{tryWrite(){return true;}},
   modelClient:{async complete(){return{kind:"final",content:"ok",usage:{promptTokens:7}};}},
   routeModel:{async decide(){return{decision:{route:"react"},promptTokens:3};}}});
 t.after(async()=>{await closeServer(app.server);conversations.close();});
 const r=await fetch("http://127.0.0.1:"+app.port+"/chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({userId:"u",message:"oi",conversationId:id})});
 assert.equal(r.status,200);const body=await r.json();assert.equal(body.metrics.promptTokens,10);assert.equal(body.metrics.summaryPromptTokens,20);
});
test("an old instrumented client without structured accounting remains conservative",async()=>{
 const ledger=new RequestUsageLedger();ledger.trust();
 const summarizer=new LlmHistorySummarizer({instrumented:true,async complete(){throw new Error("unused");},async completeStructuredDetailed(){return{value:{summary:"- Mantido."},usage:{promptTokens:9}};}});
 await summarizer.summarize({previousSummary:null,messages:Array.from({length:8},(_,i)=>({seq:i+1,id:"00000000-0000-4000-8000-"+(i+1).toString().padStart(12,"0"),conversationId:"00000000-0000-4000-8000-000000000001",createdAt:"2026-11-04T12:00:00.000Z",role:i%2?"assistant" as const:"user" as const,content:"mensagem"}))},
  {signal:new AbortController().signal,usage:ledger});
 const result=ledger.seal();assert.equal(result.attempts,1);assert.equal(result.tokens.prompt.knownSum,9);assert.equal(result.scopeComplete,false);
});
