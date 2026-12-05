import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteRequestStore } from "./sqlite-request-store.js";
import { InMemoryRequestStore } from "./in-memory-request-store.js";
import { emptyRequestMetrics,requestSnapshotSchema,RequestStorageError,type RequestSnapshot } from "../domain/request-observation.js";

const id="2f1d6930-36a5-4d80-9aec-55be2de6d823";
function fixture():RequestSnapshot{return requestSnapshotSchema.parse({request:{schemaVersion:1,requestId:id,startedAt:"2026-11-02T12:00:00.000Z",finishedAt:"2026-11-02T12:00:00.005Z",durationMs:5,outcome:"succeeded",httpStatus:200,httpStatusKind:"prepared",mode:null,userId:null,conversationId:null,errorCode:null,metricsStatus:"not_started",metrics:emptyRequestMetrics(),payloadPolicy:"sanitized_trace",metadataRedacted:false,metadataRedactionReason:null,traceCount:2},trace:[1,2].map(seq=>({seq,occurredAt:"2026-11-02T12:00:00.001Z",type:"answer",node:"resposta",payload:{content:"Resposta"},redacted:false,redactionReason:null}))});}
for(const [name,make] of [["memory",()=>new InMemoryRequestStore()],["sqlite",()=>new SqliteRequestStore(":memory:")]] as const){
 test(name+": save/get idempotent, isolated and rejects divergent ID",()=>{
  const store=make();try{const input=fixture();store.saveFinal(input);store.saveFinal(structuredClone(input));assert.deepEqual(store.get(id),input);
   input.trace[0].payload={content:"modificado"};assert.throws(()=>store.saveFinal(input),RequestStorageError);assert.equal(store.get(id)?.trace.length,2);
   const read=store.get(id)!;read.trace.length=0;assert.equal(store.get(id)?.trace.length,2);assert.equal(store.get("00000000-0000-4000-8000-000000000000"),null);
  }finally{store.close();}
 });
}
test("Node 22 SQLite JSON/CHECK/FK gate and atomic rollback of parent/child",()=>{
 const db=new DatabaseSync(":memory:"),store=new SqliteRequestStore(db);
 try{
  assert.equal(db.prepare("PRAGMA foreign_keys").get()?.foreign_keys,1);
  assert.equal(db.prepare("SELECT json_extract('{\"n\":1}','$.n') n").get()?.n,1);
  db.exec("CREATE TRIGGER fail_child BEFORE INSERT ON trace_events WHEN NEW.seq=2 BEGIN SELECT RAISE(ABORT,'test fault'); END");
  assert.throws(()=>store.saveFinal(fixture()),RequestStorageError);assert.equal(store.get(id),null);
  assert.equal(db.prepare("SELECT count(*) n FROM trace_events").get()?.n,0);db.exec("DROP TRIGGER fail_child");store.saveFinal(fixture());
  for(const sql of ["UPDATE requests SET outcome='other'","UPDATE requests SET error_code='raw-secret'","UPDATE requests SET metrics_json='{}'","UPDATE requests SET metrics_json=json_set(metrics_json,'$.summaryStatus','other')","UPDATE trace_events SET node='react' WHERE type='answer'","UPDATE trace_events SET payload_json='{\"content\":42}'","UPDATE trace_events SET redaction_reason='other'","UPDATE trace_events SET request_id='missing'"]){assert.throws(()=>db.exec(sql),sql);}
  store.close();assert.equal(db.prepare("SELECT count(*) n FROM requests").get()?.n,1);
 }finally{db.close();}
});
test("commit failure rolls back aggregate without erasing previous snapshot",()=>{
 const db=new DatabaseSync(":memory:"),store=new SqliteRequestStore(db);
 try{store.saveFinal(fixture());
  db.exec("CREATE TABLE parent_test(id INTEGER PRIMARY KEY); CREATE TABLE deferred_test(id INTEGER REFERENCES parent_test(id) DEFERRABLE INITIALLY DEFERRED); CREATE TRIGGER fail_commit AFTER INSERT ON requests BEGIN INSERT INTO deferred_test VALUES(99); END");
  const second=fixture();second.request.requestId="00000000-0000-4000-8000-000000000000";
  assert.throws(()=>store.saveFinal(second),RequestStorageError);assert.equal(store.get(second.request.requestId),null);assert.deepEqual(store.get(id),fixture());
 }finally{store.close();db.close();}
});
test("reopen, idempotent schema and consistent ordered trace preserve unrelated tables",()=>{
 const dir=mkdtempSync(join(tmpdir(),"request-reopen-")),file=join(dir,"ops.db");
 try{let store=new SqliteRequestStore(file);store.saveFinal(fixture());store.close();
  const db=new DatabaseSync(file);db.exec("CREATE TABLE retained(value TEXT);INSERT INTO retained VALUES('keep')");db.close();
  store=new SqliteRequestStore(file);assert.deepEqual(store.get(id),fixture());store.close();
  const check=new DatabaseSync(file);assert.equal(check.prepare("SELECT value FROM retained").get()?.value,"keep");check.close();
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test("read corruption is storage failure, incompatible schema is not reset",()=>{
 const db=new DatabaseSync(":memory:"),store=new SqliteRequestStore(db);
 try{store.saveFinal(fixture());db.exec("UPDATE requests SET trace_count=1");assert.throws(()=>store.get(id),RequestStorageError);}finally{store.close();db.close();}
 const incompatible=new DatabaseSync(":memory:");try{incompatible.exec("CREATE TABLE requests(request_id TEXT)");assert.throws(()=>new SqliteRequestStore(incompatible),RequestStorageError);assert.equal(incompatible.prepare("SELECT count(*) n FROM requests").get()?.n,0);}finally{incompatible.close();}
});
test("busy database fails once without replacing an existing aggregate",()=>{
 const dir=mkdtempSync(join(tmpdir(),"request-busy-")),file=join(dir,"ops.db");const store=new SqliteRequestStore(file),lock=new DatabaseSync(file);
 try{store.saveFinal(fixture());lock.exec("BEGIN IMMEDIATE");const second=fixture();second.request.requestId="00000000-0000-4000-8000-000000000000";assert.throws(()=>store.saveFinal(second),RequestStorageError);lock.exec("ROLLBACK");assert.deepEqual(store.get(id),fixture());assert.equal(store.get(second.request.requestId),null);}
 finally{lock.close();store.close();rmSync(dir,{recursive:true,force:true});}
});
