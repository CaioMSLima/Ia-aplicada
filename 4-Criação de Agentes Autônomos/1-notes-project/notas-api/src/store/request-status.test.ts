import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { SqliteRequestStore } from "./sqlite-request-store.js";
import { InMemoryRequestStore } from "./in-memory-request-store.js";
import { REQUEST_SCHEMA } from "./request-schema.js";
import { emptyUsage } from "../domain/request-usage.js";
import { RequestStorageError } from "../domain/request-observation.js";
import { requestFixture, statusAt } from "./request-status-fixtures.js";
const window={from:"2026-11-03T12:00:00.000Z",to:statusAt};
for(const [name,make]of [["memory",()=>new InMemoryRequestStore()],["sqlite",()=>new SqliteRequestStore(":memory:")]]as const){
  test(name+": inclusive millisecond window, noncanonical ISO and defensive projections",()=>{
    const store=make();
    try{
      const times=["2026-11-03T11:59:59.999Z",window.from,"2026-11-03T12:00:00Z",statusAt,"2026-11-04T12:00:00.001Z"];
      times.forEach((at,i)=>store.saveFinal(requestFixture(i+1,"succeeded",0,at),emptyUsage()));
      const rows=store.listStatusRows(window);assert.equal(rows.length,3);
      assert.ok(rows.every(row=>row.usage?.scopeComplete));assert.ok(!JSON.stringify(rows).includes("private-canary-user"));
      rows[0].usage!.scopeComplete=false;assert.ok(store.listStatusRows(window).every(row=>row.usage?.scopeComplete));
    }finally{store.close();}
  });
  test(name+": atomic idempotence includes usage and cannot retroactively backfill legacy",()=>{
    const store=make(),fixture=requestFixture(),usage=emptyUsage();
    try{
      store.saveFinal(fixture,usage);store.saveFinal(fixture,usage);assert.deepEqual(store.get(fixture.request.requestId),fixture);
      assert.throws(()=>store.saveFinal(fixture),RequestStorageError);
      const changed=emptyUsage();changed.scopeComplete=false;assert.throws(()=>store.saveFinal(fixture,changed),RequestStorageError);
      const legacy=requestFixture(2);store.saveFinal(legacy);assert.throws(()=>store.saveFinal(legacy,usage),RequestStorageError);
      assert.equal(store.listStatusRows(window)[1].usage,null);
    }finally{store.close();}
    assert.throws(()=>store.listStatusRows(window),RequestStorageError);
  });
}
test("usage side table constraints and failed insert roll back parent",()=>{
  const db=new DatabaseSync(":memory:"),store=new SqliteRequestStore(db);
  try{
    db.exec("CREATE TRIGGER fail_usage BEFORE INSERT ON request_usage BEGIN SELECT RAISE(ABORT,'test'); END");
    assert.throws(()=>store.saveFinal(requestFixture(),emptyUsage()),RequestStorageError);
    for(const table of ["requests","trace_events","request_usage"])assert.equal(db.prepare("SELECT count(*) n FROM "+table).get()?.n,0);
    db.exec("DROP TRIGGER fail_usage");store.saveFinal(requestFixture(),emptyUsage());
    for(const [path,value]of [["version",2],["scopeComplete","bad"],["attempts",-1],["tokens.prompt.unknownAttempts",1],["tokens.prompt.knownSum",1],["cost.knownSum","not-cost"]]as const){
      assert.throws(()=>db.prepare("UPDATE request_usage SET usage_json=json_set(usage_json,?,?)").run("$."+path,value),path);
    }
    assert.throws(()=>db.prepare("INSERT INTO request_usage VALUES(?,?)").run("missing",JSON.stringify(emptyUsage())));
    // Application schema catches a decimal malformed beyond the structural SQL check.
    db.exec("UPDATE request_usage SET usage_json=json_set(usage_json,'$.attempts',1,'$.cost.knownSum','1.2.3')");
    assert.throws(()=>store.listStatusRows(window),RequestStorageError);
  }finally{store.close();db.close();}
});
test("Node22 expression index is usable and schema cannot be silently replaced",()=>{
  const db=new DatabaseSync(":memory:"),store=new SqliteRequestStore(db);
  try{
    const plan=db.prepare("EXPLAIN QUERY PLAN SELECT finished_at FROM requests WHERE julianday(finished_at) BETWEEN julianday(?) AND julianday(?)").all(window.from,window.to);
    assert.ok(plan.some(row=>String(row.detail).includes("requests_finished_jd")));
    const version=db.prepare("PRAGMA user_version").get()?.user_version;assert.equal(version,0);
    db.exec("DROP TABLE request_usage; CREATE TABLE request_usage(request_id TEXT)");
    assert.throws(()=>new SqliteRequestStore(db),RequestStorageError);
  }finally{store.close();db.close();}
});
test("opening a legacy database preserves DDL, get and legacy/new usage after reopen",()=>{
  const dir=mkdtempSync(join(tmpdir(),"status-017-")),file=join(dir,"test.db");
  try{
    const old=new DatabaseSync(file);for(const sql of REQUEST_SCHEMA)old.exec(sql);old.close();
    let store=new SqliteRequestStore(file);store.saveFinal(requestFixture());store.saveFinal(requestFixture(2),emptyUsage());store.close();
    const before=new DatabaseSync(file),sql=before.prepare("SELECT sql FROM sqlite_master WHERE name='requests'").get()?.sql;before.close();
    store=new SqliteRequestStore(file);assert.deepEqual(store.get(requestFixture().request.requestId),requestFixture());
    assert.deepEqual(store.listStatusRows(window).map(r=>r.usage===null),[true,false]);store.close();
    const after=new DatabaseSync(file);assert.equal(after.prepare("SELECT sql FROM sqlite_master WHERE name='requests'").get()?.sql,sql);after.close();
  }finally{rmSync(dir,{recursive:true,force:true});}
});
