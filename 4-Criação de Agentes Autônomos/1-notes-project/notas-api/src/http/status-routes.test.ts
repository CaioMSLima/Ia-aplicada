import test,{type TestContext} from "node:test";
import assert from "node:assert/strict";
import { startApplication } from "../index.js";
import { closeServer,createTaskServer } from "./server.js";
import { TaskService } from "../service/task-service.js";
import { InMemoryTaskStore } from "../store/in-memory-task-store.js";
import { InMemoryRequestStore } from "../store/in-memory-request-store.js";
import { emptyMemory } from "../memory/testing.js";
import { adapters,flushUntil } from "../llm/resilience-testing.js";
import { statusResponseSchema } from "../domain/request-status.js";
import { requestFixture } from "../store/request-status-fixtures.js";
import type { ModelReply } from "../llm/model-client.js";
import type { LogEntry } from "../obs/logger.js";
const environment={CHAT_MODE:"llm",OPENROUTER_API_KEY:"fake",OPENROUTER_MODEL:"paid/model"};
async function setup(t:TestContext,extra:Partial<Parameters<typeof startApplication>[1]>={}){
 const store=new InMemoryRequestStore(),logs:LogEntry[]=[];
 const app=await startApplication(0,{opsPath:":memory:",environment:{CHAT_MODE:"local"},memoryStore:emptyMemory,
 requestStore:store,logger:{tryWrite(e){logs.push(e);return true;}},learningOptions:{enabled:false},summaryOptions:{enabled:false},...extra});
 t.after(()=>closeServer(app.server));
 const base="http://127.0.0.1:"+app.port;
 const send=(input:unknown={userId:"canary-user",message:"liste serviços"})=>fetch(base+"/chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(input)});
 const status=async()=>{const r=await fetch(base+"/status?since=24");assert.equal(r.status,200);return statusResponseSchema.parse(await r.json());};
 return {base,send,status,store,logs,app};
}
const response=(content:string,model:string,prompt=10,cost:number|null=.1)=>Response.json({
 model,choices:[{index:0,finish_reason:"stop",message:{role:"assistant",content}}],
 usage:{prompt_tokens:prompt,completion_tokens:2,total_tokens:prompt+2,...(cost===null?{}:{cost})}
});
test("GET status empty, query validation, precedence and exact routing have no observation side effects",async t=>{
 const a=await setup(t);const first=await a.status();assert.equal(first.summary.total,0);assert.equal(first.summary.cost.total,"0");
 for(const query of ["since=","since=0","since=-1","since=%2B24","since=24.5","since=1e2","since=721","since=24&since=24","other=1"]){
   const r=await fetch(a.base+"/status?"+query);assert.equal(r.status,400,query);assert.equal((await r.json()).error.code,"INVALID_QUERY");
 }
 for(const query of ["","?since=024","?since=1","?since=720"]){const r=await fetch(a.base+"/status"+query);assert.equal(r.status,200);assert.equal(r.headers.get("cache-control"),"no-store");}
 const method=await fetch(a.base+"/status?since=bad",{method:"POST"});assert.equal(method.status,405);assert.equal(method.headers.get("allow"),"GET");
 assert.equal((await fetch(a.base+"/status/")).status,404);assert.equal(a.logs.length,0);
});
test("local requests and pre-chat failures are known zero; GET stays read-only/private",async t=>{
 const a=await setup(t);const first=await(await a.send()).json();assert.equal(typeof first.requestId,"string");
 await fetch(a.base+"/chat",{method:"POST",headers:{"content-type":"application/json"},body:"{"});
 const before=a.logs.length,result=await a.status();await a.status();
 assert.equal(result.summary.total,2);assert.equal(result.summary.succeeded,1);assert.equal(result.summary.error,1);
 assert.equal(result.summary.tokens.total.total,0);assert.equal(result.summary.cost.total,"0");
 assert.equal(result.byModel[0].model,null);assert.equal(a.logs.length,before);
 const serialized=JSON.stringify(result);assert.ok(!serialized.includes(first.requestId));assert.ok(!serialized.includes("canary-user"));
 const saved=await(await fetch(a.base+"/requests/"+first.requestId)).json();assert.equal(saved.request.schemaVersion,1);assert.equal(saved.request.usage,undefined);
});
test("live graph captures router and answer once using real adapters with fake transport",async t=>{
 let sends=0;
 const a=await setup(t,{environment,modelFactory:adapters(wire=>{sends++;return response(wire.response_format?'{"route":"react"}':"Resposta.","paid/model");})});
 assert.equal((await a.send()).status,200);
 const result=await a.status();assert.equal(sends,2);assert.equal(result.summary.total,1);
 assert.equal(result.summary.tokens.prompt.total,20);assert.equal(result.summary.tokens.completion.total,4);assert.equal(result.summary.tokens.total.total,24);
 assert.equal(result.summary.cost.total,"0.2");assert.equal(result.byRoute[0].route,"react");assert.equal(result.byModel[0].model,"paid/model");
});
test("paid attempts followed by free fallback retain previous cost and one request",async t=>{
 let paid=0,free=0;
 const a=await setup(t,{environment:{...environment,OPENROUTER_MODEL_FALLBACK:"vendor/reserve:free"},
 modelFactory:adapters(wire=>{
   if(wire.model==="paid/model"){paid++;return Response.json({usage:{prompt_tokens:5,completion_tokens:1,total_tokens:6,cost:.1}},{status:503});}
   free++;return response("Resposta.","vendor/reserve:free",3,null);
 })});
 assert.equal((await a.send({userId:"u",message:"oi",strategy:"react"})).status,200);
 const result=await a.status();assert.equal(result.summary.total,1);assert.equal(result.summary.error,0);
 assert.ok(paid>=1);assert.equal(free,1);assert.equal(Number(result.summary.cost.total),paid*.1);
 assert.equal(result.summary.tokens.prompt.total,paid*5+3);assert.equal(result.byModel[0].model,"vendor/reserve:free");
});
test("opaque custom handler remains unknown; historical input is a subtotal",async t=>{
 const a=await setup(t,{strategy:{run(){return {answer:"ok",action:null,data:null,mode:"local"};}}});
 await a.send();const legacy=requestFixture(200,"succeeded",10,new Date().toISOString());a.store.saveFinal(legacy);
 const result=await a.status();assert.equal(result.summary.total,2);assert.equal(result.summary.cost.total,null);
 assert.equal(result.summary.cost.unknownRequests,2);assert.equal(result.summary.tokens.prompt.knownSum,30);
});
test("storage failure is sanitized 500 and does not become an empty report",async t=>{
 const a=await setup(t);a.store.listStatusRows=()=>{throw new Error("private SQL path");};
 const r=await fetch(a.base+"/status");assert.equal(r.status,500);const body=await r.json();
 assert.equal(body.error.code,"REQUEST_STORAGE_ERROR");assert.ok(!JSON.stringify(body).includes("private"));assert.equal(a.logs.length,0);
});
test("status is absent on task-only server without injected service",async t=>{
 const server=createTaskServer(new TaskService(new InMemoryTaskStore(),()=>"id"));t.after(()=>closeServer(server));
 await new Promise<void>(resolve=>server.listen(0,"127.0.0.1",resolve));const address=server.address();assert.ok(address&&typeof address!=="string");
 assert.equal((await fetch("http://127.0.0.1:"+address.port+"/status")).status,404);
});
test("shutdown seals cancellation once and ignores late model usage",async t=>{
 let started=false,finish!:(value:ModelReply)=>void;
 const a=await setup(t,{environment,modelClient:{complete(){started=true;return new Promise(resolve=>{finish=resolve;});}}});
 const pending=a.send({userId:"u",message:"oi",strategy:"react"}).catch(()=>null);await flushUntil(()=>started);
 await closeServer(a.app.server);await pending;
 const from="1970-01-01T00:00:00.000Z",to="2100-01-01T00:00:00.000Z",before=a.store.listStatusRows({from,to});
 assert.equal(before.length,1);assert.equal(before[0].outcome,"cancelled");assert.equal(before[0].usage?.tokens.prompt.unknownAttempts,1);
 finish({kind:"final",content:"late",usage:{promptTokens:9}});await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(a.store.listStatusRows({from,to}),before);
});

test("all configured free sends have zero known cost even without reported usage",async t=>{
 const a=await setup(t,{environment:{...environment,OPENROUTER_MODEL:"vendor/a:free"},modelFactory:adapters(wire=>Response.json({
   model:"vendor/effective",choices:[{finish_reason:"stop",message:{role:"assistant",content:wire.response_format?'{"route":"react"}':"ok"}}]
 }))});
 assert.equal((await a.send()).status,200);const result=await a.status();
 assert.equal(result.summary.cost.total,"0");assert.equal(result.summary.cost.unknownRequests,0);
 assert.equal(result.summary.tokens.prompt.total,null);assert.equal(result.summary.tokens.prompt.unknownRequests,1);
});
test("provider semantic failure keeps observed usage without a fictitious winning model",async t=>{
 const a=await setup(t,{environment,modelFactory:adapters(()=>response("","paid/model",7,.4))});
 const reply=await a.send({userId:"u",message:"oi",strategy:"react"});assert.ok(reply.status>=400);
 const result=await a.status();assert.equal(result.summary.total,1);assert.equal(result.summary.error,1);
 assert.equal(result.summary.tokens.prompt.total,7);assert.equal(result.summary.cost.total,"0.4");assert.equal(result.byModel[0].model,null);
});

test("concurrent requests using shared adapters keep each accounting isolated",async t=>{
 const queued:{resolve:(value:Response)=>void;alpha:boolean}[]=[];
 const a=await setup(t,{environment,modelFactory:adapters(wire=>new Promise(resolve=>{
   queued.push({resolve,alpha:wire.messages.some(m=>"content" in m&&typeof m.content==="string"&&m.content.includes("alpha"))});
   if(queued.length===2)for(const item of queued)item.resolve(response(item.alpha?"alpha":"beta","paid/model",item.alpha?11:22,item.alpha?.1:.2));
 }))});
 const replies=await Promise.all(["alpha","beta"].map(message=>a.send({userId:"u",message,strategy:"react"})));
 const bodies=await Promise.all(replies.map(r=>r.json()));assert.ok(replies.every(r=>r.status===200));
 for(const body of bodies)assert.equal(a.store.get(body.requestId)?.request.metrics.promptTokens,body.answer==="alpha"?11:22);
 const result=await a.status();assert.equal(result.summary.total,2);assert.equal(result.summary.tokens.prompt.total,33);assert.equal(result.summary.cost.total,"0.3");
 const rows=a.store.listStatusRows({from:"1970-01-01T00:00:00.000Z",to:"2100-01-01T00:00:00.000Z"});
 assert.deepEqual(rows.map(r=>r.usage?.tokens.prompt.knownSum).sort((x,y)=>x!-y!),[11,22]);
});
