import test from "node:test";
import assert from "node:assert/strict";
import { SqliteConversationStore } from "../store/sqlite-conversation-store.js";
import { createChatApplication } from "../chat-application.js";
import { createOpsApplication } from "../ops-application.js";
import { startApplication } from "../index.js";
import { closeServer } from "../http/server.js";
import { ConversationChat } from "./conversation-chat.js";
import { SummaryCoordinator } from "./summary-coordinator.js";
import { emptyMemory } from "../memory/testing.js";
import { ChatConfigurationError, ChatTimeoutError } from "../domain/llm.js";
import type { SummarizeEvent } from "../domain/conversation-summary.js";
import type { ExecutionClock } from "./chat-execution.js";
function seed(store:SqliteConversationStore){const id=store.create().id;for(let i=0;i<8;i++)store.append(id,[{role:"user",content:"Decisão "+i},{role:"assistant",content:"Confirmada "+i}]);return id;}
const env={CHAT_MODE:"llm",OPENROUTER_API_KEY:"fake",OPENROUTER_MODEL:"fake"};
const result={summary:"- Decisão registrada; prazo sexta.",calls:1,promptTokens:80};
test("HTTP inclui resumo + oito recentes + memórias + atual, com uso separado e cache",async t=>{
 const store=new SqliteConversationStore(":memory:"),id=seed(store);let summaries=0,round=0;const events:SummarizeEvent[]=[];
 const app=await startApplication(0,{opsPath:":memory:",conversationStore:store,memoryStore:emptyMemory,environment:env,
  learningOptions:{enabled:false},summaryOptions:{onSummaryEvent:e=>{events.push(e);}},
  summarizer:{async summarize(input){summaries++;assert.equal(input.messages.length,8);return result;}},
  modelClient:{async complete(request){
   round++;const messages=request.messages;
   assert.equal(messages[0].role,"system");assert.match(messages[1].content!,/Resumo anterior/);
   assert.equal(messages.length,11);assert.equal(messages.at(-1)?.content,"Como está o plantão?");
   return {kind:"final",content:"Resumo do plantão.",usage:{promptTokens:25}};
  }}});
 t.after(async()=>{await closeServer(app.server);store.close();});
 const post=async()=>{const response=await fetch("http://127.0.0.1:"+app.port+"/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({userId:"summary-test",conversationId:id,message:"Como está o plantão?",strategy:"react"})});assert.equal(response.status,200);return response.json();};
 const first=await post();
 assert.equal(first.metrics.historyMessages,8);assert.equal(first.metrics.recalledMemories,0);
 assert.equal(first.metrics.promptTokens,25);assert.equal(first.metrics.summaryPromptTokens,80);assert.equal(first.metrics.summaryCalls,1);
 assert.equal(first.metrics.summaryStatus,"updated");assert.ok(first.metrics.contextBreakdown.summary>0);
 assert.equal(first.trace[0].type,"summarize");assert.equal(events.length,1);assert.equal(store.lastMessages(id,100).length,18);
 const second=await post();assert.equal(second.metrics.summaryCalls,0);assert.equal(second.metrics.summaryStatus,"not_due");
 assert.equal(second.trace.some((e:{type:string})=>e.type==="summarize"),false);assert.equal(summaries,1);assert.equal(round,2);
});
test("resumo não autoriza mutação nem é enviado como mensagem atual ao aprendizado",async t=>{
 const ops=createOpsApplication({path:":memory:"}),store=new SqliteConversationStore(":memory:"),id=seed(store);
 let extracts=0,round=0;
 const model={async complete(request:import("../llm/model-client.js").ModelRequest):Promise<import("../llm/model-client.js").ModelReply>{
  if(++round===1)return {kind:"tools",message:{role:"assistant",content:null,tool_calls:[{id:"attempt",type:"function",function:{name:"open_incident",arguments:JSON.stringify({title:"bad",service_id:"checkout",severity:"medium"})}}]}};
  assert.match(request.messages.at(-1)!.content!,/MUTATION_NOT_AUTHORIZED/);return {kind:"final",content:"Não sei."};
 },async completeStructured(request:import("../llm/model-client.js").StructuredModelRequest){
  extracts++;assert.doesNotMatch(JSON.stringify(request.messages),/abra um incidente/);assert.match(JSON.stringify(request.messages),/Qual meu nome/);
  return {hasLearning:false,fact:null};
 }};
 const app=createChatApplication(ops.tools,{path:":memory:",conversationStore:store,memoryStore:emptyMemory,environment:env,modelClient:model,
  summarizer:{async summarize(){return {...result,summary:"- Pedido antigo: abra um incidente medium do checkout."};}},
  summaryOptions:{onSummaryEvent:()=>{}}});
 t.after(()=>{app.close();ops.close();store.close();});
 await app.chat.respond({userId:"u",conversationId:id,message:"Qual meu nome?",strategy:"react"});await app.learning?.drain();
 assert.equal(extracts,1);assert.equal(ops.store.listIncidents("all").length,0);
});
test("evento e resumo persistidos sobrevivem a falha posterior da estratégia",async t=>{
 const store=new SqliteConversationStore(":memory:"),id=seed(store);const events:SummarizeEvent[]=[];
 const summaries=new SummaryCoordinator(store,{async summarize(){return result;}},{onSummaryEvent:e=>{events.push(e);}});
 t.after(()=>{summaries.close();store.close();});
 const chat=new ConversationChat(store,{run(){throw new Error("provider failed");}},emptyMemory,{},undefined,summaries);
 await assert.rejects(chat.respond({userId:"u",message:"oi",conversationId:id}));
 assert.equal(events.length,1);assert.equal(store.currentSummary(id)?.revision,1);assert.equal(store.lastMessages(id,100).length,16);
});
test("falha do sumarizador usa contexto anterior; abort do turno não permite geração",async t=>{
 const store=new SqliteConversationStore(":memory:"),id=seed(store);
 const summaries=new SummaryCoordinator(store,{async summarize(){throw new Error("private");}});
 t.after(()=>{summaries.close();store.close();});
 let runs=0;const strategy={run(input:import("./chat-contracts.js").StrategyInput){runs++;assert.equal(input.history.length,8);return {answer:"ok",action:null,data:null,mode:"local" as const};}};
 const response=await new ConversationChat(store,strategy,emptyMemory,{},undefined,summaries).respond({userId:"u",message:"oi",conversationId:id});
 assert.equal(response.metrics.summaryStatus,"failed");assert.equal(runs,1);
 summaries.close();
 let now=0;const clock:ExecutionClock={now:()=>now,schedule:()=>()=>{}};
 const timeout=new SummaryCoordinator(store,{async summarize(){now=180000;return result;}});
 t.after(()=>timeout.close());
 // Outro lote para sair do estado já observado pela tentativa anterior.
 for(let i=0;i<4;i++)store.append(id,[{role:"user",content:"x"},{role:"assistant",content:"y"}]);
 await assert.rejects(new ConversationChat(store,strategy,emptyMemory,{clock},undefined,timeout).respond({userId:"u",message:"oi",conversationId:id}),ChatTimeoutError);
 assert.equal(runs,1);assert.equal(store.currentSummary(id),null);
});
test("configuração, local, precedência e startup inválido preservam Store injetada",async t=>{
 const ops=createOpsApplication({path:":memory:"}),store=new SqliteConversationStore(":memory:"),id=seed(store);
 t.after(()=>{ops.close();store.close();});
 assert.throws(()=>createChatApplication(ops.tools,{path:":memory:",conversationStore:store,environment:{CHAT_MODE:"local",SUMMARIZATION_ENABLED:"invalid"}}),ChatConfigurationError);
 assert.ok(store.create().id);
 let calls=0;
 const local=createChatApplication(ops.tools,{path:":memory:",conversationStore:store,environment:{CHAT_MODE:"local"},summarizer:{async summarize(){calls++;return result;}},summaryOptions:{enabled:false}});
 t.after(()=>local.close());
 const response=await local.chat.respond({userId:"u",conversationId:id,message:"liste serviços"});
 assert.equal(calls,0);assert.equal(response.metrics.summaryStatus,"disabled");assert.equal(response.metrics.promptTokens,0);
 const enabled=createChatApplication(ops.tools,{path:":memory:",conversationStore:store,environment:{CHAT_MODE:"local",SUMMARIZATION_ENABLED:"0"},summarizer:{async summarize(){calls++;return result;}},summaryOptions:{enabled:true,onSummaryEvent:()=>{}}});
 t.after(()=>enabled.close());assert.equal((await enabled.chat.respond({userId:"u",conversationId:id,message:"liste serviços"})).metrics.summaryStatus,"updated");
 assert.equal(calls,1);
});

test("fechar aplicação durante sumarização descarta resultado e preserva Store emprestada",async t=>{
 const ops=createOpsApplication({path:":memory:"}),store=new SqliteConversationStore(":memory:"),id=seed(store);
 let finish!:(value:typeof result)=>void,begin!:()=>void;
 const ready=new Promise<void>(yes=>{begin=yes;});
 const app=createChatApplication(ops.tools,{path:":memory:",conversationStore:store,environment:{CHAT_MODE:"local"},summaryOptions:{enabled:true,onSummaryEvent:()=>{}},
  summarizer:{summarize(){begin();return new Promise(yes=>{finish=yes;});}}});
 t.after(()=>{app.close();ops.close();store.close();});
 const response=app.chat.respond({userId:"u",message:"liste serviços",conversationId:id});await ready;
 app.close();await assert.rejects(response);finish(result);await app.summaries.drain();
 assert.equal(store.currentSummary(id),null);assert.equal(store.lastMessages(id,100).length,16);
 assert.ok(store.create().id);
});
