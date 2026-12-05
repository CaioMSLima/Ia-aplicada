import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { SqliteConversationStore } from "./sqlite-conversation-store.js";
import { ConversationStorageError } from "../domain/conversation.js";
import { summaryTextSchema } from "../domain/conversation-summary.js";
function add(store:SqliteConversationStore,id:string,n:number) {
 for(let i=0;i<n/2;i++)store.append(id,[{role:"user",content:"Decisão "+i},{role:"assistant",content:"Confirmada "+i}]);
}
test("snapshot 8/14/16/22/24, cache e cursor por linhas intercaladas",t=>{
 const store=new SqliteConversationStore(":memory:");t.after(()=>store.close());
 const id=store.create().id,other=store.create().id;
 add(store,id,8);assert.equal(store.summarySnapshot(id).eligibleCount,0);
 add(store,other,8);add(store,id,6);assert.equal(store.summarySnapshot(id).eligibleCount,6);
 add(store,id,2);const snapshot=store.summarySnapshot(id);assert.equal(snapshot.eligibleCount,8);
 assert.equal(store.commitSummary(snapshot,"- Prazo sexta.").current?.throughSeq,snapshot.eligible.at(-1)?.seq);
 add(store,id,6);assert.equal(store.summarySnapshot(id).eligibleCount,6);
 add(store,id,2);const next=store.summarySnapshot(id);assert.equal(next.eligibleCount,8);
 assert.ok(next.eligible.every(m=>m.seq>snapshot.eligible.at(-1)!.seq));
 assert.equal(store.commitSummary(next,"- Incidente resolvido.").current?.revision,2);
 assert.equal(store.currentSummary(other),null);
});
test("commit obsoleto/forjado/incompleto não cobre linhas novas",t=>{
 const store=new SqliteConversationStore(":memory:");t.after(()=>store.close());const id=store.create().id;
 add(store,id,16);const snapshot=store.summarySnapshot(id);
 assert.equal(store.commitSummary({...snapshot,complete:false},"- No").committed,false);
 assert.equal(store.commitSummary({...snapshot,fingerprint:"fake"},"- No").committed,false);
 assert.equal(store.commitSummary({...snapshot,eligible:snapshot.eligible.slice(1)},"- No").committed,false);
 add(store,id,2);
 assert.equal(store.commitSummary(snapshot,"- Snapshot válido.").committed,true);
 assert.equal(store.currentSummary(id)?.throughSeq,snapshot.eligible.at(-1)?.seq);
 assert.equal(store.commitSummary(snapshot,"- Atrasado.").committed,false);
 assert.equal(store.summarySnapshot(id).eligibleCount,2);
});
test("alteração de conteúdo, rollback e abort preservam dados",t=>{
 const db=new DatabaseSync(":memory:"),store=new SqliteConversationStore(db);t.after(()=>{store.close();db.close();});
 const id=store.create().id;add(store,id,16);const before=store.summarySnapshot(id);
 db.prepare("UPDATE messages SET content = ? WHERE seq = ?").run("alterado",before.eligible[0].seq);
 assert.equal(store.commitSummary(before,"- No").committed,false);const fresh=store.summarySnapshot(id);
 db.exec("CREATE TRIGGER fail_summary BEFORE INSERT ON conversation_summaries BEGIN SELECT RAISE(ABORT,'private'); END");
 assert.throws(()=>store.commitSummary(fresh,"- Prazo amanhã."),ConversationStorageError);assert.equal(store.currentSummary(id),null);
 db.exec("DROP TRIGGER fail_summary");const abort=new AbortController();abort.abort(new Error("stop"));
 assert.throws(()=>store.commitSummary(fresh,"- No",{signal:abort.signal}),/stop/);
 assert.equal(store.commitSummary(fresh,"- No",{canCommit:()=>false}).committed,false);
 assert.equal(store.lastMessages(id,100).length,16);
});
test("reabertura, CAS entre conexões e namespace",()=>{
 const directory=mkdtempSync(join(tmpdir(),"summary-store-")),path=join(directory,"test.db");
 let a:SqliteConversationStore|undefined,b:SqliteConversationStore|undefined;
 try{
  a=new SqliteConversationStore(path);b=new SqliteConversationStore(path);assert.equal(a.summaryNamespace,b.summaryNamespace);
  const id=a.create().id;add(a,id,16);const first=a.summarySnapshot(id),second=b.summarySnapshot(id);
  assert.equal(a.commitSummary(first,"- Decisão persistida.").committed,true);
  assert.equal(b.commitSummary(second,"- Atrasado.").committed,false);
  a.close();a=new SqliteConversationStore(path);assert.equal(a.currentSummary(id)?.revision,1);
  assert.equal(a.summarySnapshot(id).eligibleCount,0);assert.equal(a.lastMessages(id,100).length,16);
 }finally{a?.close();b?.close();rmSync(directory,{recursive:true,force:true});}
});
test("snapshot grande é incompleto e bancos em memória são isolados",t=>{
 const a=new SqliteConversationStore(":memory:"),b=new SqliteConversationStore(":memory:");t.after(()=>{a.close();b.close();});
 assert.notEqual(a.summaryNamespace,b.summaryNamespace);const id=a.create().id;
 a.append(id,[{role:"user",content:"x".repeat(100000)},{role:"assistant",content:"ok"}]);add(a,id,14);
 const snapshot=a.summarySnapshot(id);assert.equal(snapshot.eligibleCount,8);assert.equal(snapshot.complete,false);
 assert.equal(a.commitSummary(snapshot,"- Sem cobertura parcial.").committed,false);
});
test("limite de 150 tokens estimados, segredo e vazio",()=>{
 for(const text of ["", " ","x".repeat(601),"senha: ficticia-123","a\0b"])assert.equal(summaryTextSchema.safeParse(text).success,false);
 assert.equal(summaryTextSchema.safeParse("x".repeat(600)).success,true);
});

test("cursor de outra conversa é corrupção mesmo com FK válida",t=>{
 const db=new DatabaseSync(":memory:"),store=new SqliteConversationStore(db);t.after(()=>{store.close();db.close();});
 const id=store.create().id,other=store.create().id;add(store,id,16);add(store,other,16);
 store.commitSummary(store.summarySnapshot(id),"- Texto válido.");
 const foreign=store.lastMessages(other,100)[0].seq;
 db.prepare("UPDATE conversation_summaries SET through_seq=? WHERE conversation_id=?").run(foreign,id);
 assert.throws(()=>store.summarySnapshot(id),ConversationStorageError);
});
