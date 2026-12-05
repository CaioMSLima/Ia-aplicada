import test from "node:test";
import assert from "node:assert/strict";
import { SqliteConversationStore } from "../store/sqlite-conversation-store.js";
import { SummaryCoordinator } from "./summary-coordinator.js";
import type { HistorySummarizer } from "./history-summarizer.js";
import type { ExecutionClock } from "./chat-execution.js";
import type { SummaryResult, SummarizeEvent } from "../domain/conversation-summary.js";
function add(store:SqliteConversationStore,id:string,n:number){for(let i=0;i<n/2;i++)store.append(id,[{role:"user",content:"nome Caio; prazo sexta"},{role:"assistant",content:"decidido"}]);}
function deferred<T>(){let resolve!:(value:T)=>void,reject!:(error:unknown)=>void;const promise=new Promise<T>((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}
const result:SummaryResult={summary:"- Caio; prazo sexta; validar checkout.",calls:1,promptTokens:40};
function setup(t:{after(fn:()=>void):unknown},summarizer:HistorySummarizer,options:ConstructorParameters<typeof SummaryCoordinator>[2]={}){
 const store=new SqliteConversationStore(":memory:");const id=store.create().id;
 const coordinator=new SummaryCoordinator(store,summarizer,options);t.after(()=>{coordinator.close();store.close();});return {store,id,coordinator};
}
test("0–7 elegíveis não chamam; lote8 mescla anterior e cache não escreve/emite evento",async t=>{
 let calls=0;const inputs:Parameters<HistorySummarizer["summarize"]>[0][]=[];const events:SummarizeEvent[]=[];
 const {store,id,coordinator}=setup(t,{async summarize(input){calls++;inputs.push(input);return result;}},{onSummaryEvent:e=>{events.push(e);}});
 add(store,id,14);assert.equal((await coordinator.prepare(id)).metrics.summaryStatus,"not_due");assert.equal(calls,0);
 add(store,id,2);const first=await coordinator.prepare(id);assert.equal(first.metrics.summaryStatus,"updated");assert.equal(events.length,1);
 const persisted=store.currentSummary(id);await coordinator.prepare(id);assert.deepEqual(store.currentSummary(id),persisted);assert.equal(calls,1);
 add(store,id,6);await coordinator.prepare(id);assert.equal(calls,1);
 add(store,id,2);await coordinator.prepare(id);assert.equal(calls,2);assert.equal(events.length,2);
 assert.equal(inputs[1].previousSummary,result.summary);assert.equal(inputs[1].messages.length,8);
});
test("concorrentes compartilham chamada/evento; somente proprietário recebe uso",async t=>{
 const ready=deferred<void>(),pending=deferred<SummaryResult>();let calls=0,events=0;
 const {store,id,coordinator}=setup(t,{summarize(){calls++;ready.resolve();return pending.promise;}},{onSummaryEvent:()=>{events++;}});
 add(store,id,16);const a=coordinator.prepare(id),b=coordinator.prepare(id);await ready.promise;assert.equal(calls,1);
 add(store,id,2);pending.resolve(result);const [one,two]=await Promise.all([a,b]);
 assert.equal(one.metrics.summaryCalls,1);assert.equal(two.metrics.summaryCalls,0);
 assert.equal(two.metrics.summaryStatus,"shared");assert.equal(events,1);assert.ok(one.event);assert.equal(two.event,undefined);
 assert.equal(store.summarySnapshot(id).eligibleCount,2);
});
test("cancelar um consumidor preserva os demais; todos cancelados descartam resultado",async t=>{
 const ready=deferred<void>(),pending=deferred<SummaryResult>();
 const {store,id,coordinator}=setup(t,{summarize(){ready.resolve();return pending.promise;}});
 add(store,id,16);const abort=new AbortController();const a=coordinator.prepare(id,abort.signal),b=coordinator.prepare(id);
 await ready.promise;abort.abort(new Error("stop"));await assert.rejects(a,/stop/);pending.resolve(result);
 assert.equal((await b).snapshot.summary?.revision,1);
 const late=deferred<SummaryResult>(),began=deferred<void>();
 const other=setup(t,{summarize(){began.resolve();return late.promise;}});add(other.store,other.id,16);
 const stop=new AbortController();const request=other.coordinator.prepare(other.id,stop.signal);await began.promise;stop.abort(new Error("cancel"));
 await assert.rejects(request,/cancel/);late.resolve(result);await other.coordinator.drain();assert.equal(other.store.currentSummary(other.id),null);
});
test("falha preserva resumo e cooldown só tenta após 60 segundos",async t=>{
 let now=0,calls=0;const clock:ExecutionClock={now:()=>now,schedule:()=>()=>{}};
 const {store,id,coordinator}=setup(t,{async summarize(){calls++;throw new Error("private");}},{clock});
 add(store,id,16);assert.equal((await coordinator.prepare(id)).metrics.summaryStatus,"failed");assert.equal(store.currentSummary(id),null);
 now=59999;assert.equal((await coordinator.prepare(id)).metrics.summaryStatus,"cooldown");assert.equal(calls,1);
 now=60000;await coordinator.prepare(id);assert.equal(calls,2);
});
test("timeout e close não escrevem depois; observador falho não desfaz commit",async t=>{
 let fire!:()=>void;const clock:ExecutionClock={now:()=>0,schedule(callback){fire=callback;return ()=>{};}};
 const pending=deferred<SummaryResult>(),ready=deferred<void>();
 const {store,id,coordinator}=setup(t,{summarize(){ready.resolve();return pending.promise;}},{clock});
 add(store,id,16);const request=coordinator.prepare(id);await ready.promise;fire();
 assert.equal((await request).metrics.summaryStatus,"failed");pending.resolve(result);await coordinator.drain();assert.equal(store.currentSummary(id),null);
 const good=setup(t,{async summarize(){return result;}},{onSummaryEvent(){throw new Error("observer");}});add(good.store,good.id,16);
 assert.equal((await good.coordinator.prepare(good.id)).metrics.summaryStatus,"updated");assert.equal(good.store.currentSummary(good.id)?.revision,1);
 const closePending=deferred<SummaryResult>(),closeReady=deferred<void>();
 const closing=setup(t,{summarize(){closeReady.resolve();return closePending.promise;}});add(closing.store,closing.id,16);
 const closed=closing.coordinator.prepare(closing.id);await closeReady.promise;closing.coordinator.close();await assert.rejects(closed);
 closePending.resolve(result);await closing.coordinator.drain();assert.equal(closing.store.currentSummary(closing.id),null);
});
test("bancos isolados e conflito de revisão não emite evento",async t=>{
 const pending=deferred<SummaryResult>(),ready=deferred<void>();let events=0;
 const {store,id,coordinator}=setup(t,{summarize(){ready.resolve();return pending.promise;}},{onSummaryEvent(){events++;}});
 add(store,id,16);const request=coordinator.prepare(id);await ready.promise;
 store.commitSummary(store.summarySnapshot(id),"- Outra revisão válida.");pending.resolve(result);
 assert.equal((await request).metrics.summaryStatus,"conflict");assert.equal(events,0);assert.equal(store.currentSummary(id)?.summary,"- Outra revisão válida.");
 const second=setup(t,{async summarize(){return result;}});add(second.store,second.id,16);
 assert.equal((await second.coordinator.prepare(second.id)).metrics.summaryStatus,"updated");
});
test("capacidade rejeita novo trabalho sem remover ativo; disabled reutiliza cache",async t=>{
 const ready=deferred<void>(),pending=deferred<SummaryResult>();
 const {store,id,coordinator}=setup(t,{summarize(){ready.resolve();return pending.promise;}},{capacity:1});
 add(store,id,16);const request=coordinator.prepare(id);await ready.promise;
 const other=store.create().id;add(store,other,16);assert.equal((await coordinator.prepare(other)).metrics.summaryStatus,"failed");
 pending.resolve(result);await request;
 const disabled=new SummaryCoordinator(store,undefined,{enabled:false});t.after(()=>disabled.close());
 assert.equal((await disabled.prepare(id)).snapshot.summary?.summary,result.summary);
 assert.equal((await disabled.prepare(id)).metrics.summaryStatus,"disabled");
});

test("duas composições/conexões do mesmo arquivo compartilham o trabalho no processo",async()=>{
 const {mkdtempSync,rmSync}=await import("node:fs");const {join}=await import("node:path");const {tmpdir}=await import("node:os");
 const directory=mkdtempSync(join(tmpdir(),"summary-shared-")),path=join(directory,"test.db");
 const a=new SqliteConversationStore(path),b=new SqliteConversationStore(path);
 const ready=deferred<void>(),pending=deferred<SummaryResult>();let calls=0;
 const first=new SummaryCoordinator(a,{summarize(){calls++;ready.resolve();return pending.promise;}});
 const second=new SummaryCoordinator(b,{async summarize(){throw new Error("não duplicar chamada");}});
 try{
  const id=a.create().id;add(a,id,16);const one=first.prepare(id);await ready.promise;const two=second.prepare(id);
  pending.resolve(result);const [x,y]=await Promise.all([one,two]);
  assert.equal(calls,1);assert.equal(x.metrics.summaryStatus,"updated");assert.equal(y.metrics.summaryStatus,"shared");assert.equal(b.currentSummary(id)?.revision,1);
 }finally{first.close();second.close();a.close();b.close();rmSync(directory,{recursive:true,force:true});}
});
