import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteMemoryStore } from "./memory-store.js";
import { unitVector } from "./memory/testing.js";
import { MemoryStorageError, EmbeddingUnavailableError, type Embedder } from "./domain/memory.js";
import { ValidationError } from "./domain/errors.js";
import { SqliteConversationStore } from "./store/sqlite-conversation-store.js";
function vector(score: number) { const v = unitVector(); v[0] = score; v[1] = Math.sqrt(1-score*score); return v; }
test("remember dedup, isolamento, recall ordenado e forget sem embed", async t => {
  let calls = 0;
  const embedder: Embedder = { fingerprint: "fake-v1", async embed(text) { calls++; return text === "query" ? unitVector() : vector(Number(text)); } };
  const db = new DatabaseSync(":memory:"), store = new SqliteMemoryStore(db, embedder);
  t.after(() => { store.close(); db.close(); });
  assert.deepEqual(await store.recall("u", "query"), []); assert.equal(calls, 0);
  const first = await store.remember("u", "0.8");
  const before = db.prepare("SELECT * FROM memories").get();
  assert.deepEqual(await store.remember("u", "0.80001"), { id: first.id, stored: false });
  assert.deepEqual(db.prepare("SELECT * FROM memories").get(), before);
  const other = await store.remember("other", "0.8"); assert.notEqual(other.id, first.id);
  assert.equal((await store.recall("u", "query"))[0].id, first.id);
  const n = calls; assert.equal(await store.forget("other", first.id), false);
  assert.equal(await store.forget("u", first.id), true); assert.equal(await store.forget("u", first.id), false);
  assert.equal(calls, n); assert.deepEqual(await store.recall("u", "query"), []);
});
test("Store filtra recall e top3, não modifica linhas e valida entradas/vetores", async t => {
  const db = new DatabaseSync(":memory:");
  let next = unitVector();
  const store = new SqliteMemoryStore(db, { fingerprint: "fake", async embed() { return next; } });
  t.after(() => { store.close(); db.close(); });
  // Orthogonal stored facts avoid dedup; query has controlled scores.
  for (let i = 0; i < 5; i++) { next = unitVector(i); await store.remember("u", "fact"+i); }
  next = new Float32Array(384); [0.5,0.4,0.35,0.2,0.1].forEach((v,i) => next[i]=v);
  next[5] = Math.sqrt(1-next.reduce((sum,x)=>sum+x*x,0));
  const before = db.prepare("SELECT * FROM memories ORDER BY id").all();
  const rows = await store.recall("u", "query"); assert.deepEqual(rows.map(r=>r.fact), ["fact0","fact1","fact2"]);
  assert.deepEqual(db.prepare("SELECT * FROM memories ORDER BY id").all(), before);
  await assert.rejects(store.remember("", "fact"), ValidationError);
  await assert.rejects(store.recall("u", "\0"), ValidationError);
  await assert.rejects(store.forget("u", "bad"), ValidationError);
  next = new Float32Array(384); await assert.rejects(store.remember("u", "bad vector"), EmbeddingUnavailableError);
  db.exec("UPDATE memories SET embedding = zeroblob(1536)");
  next = unitVector(); await assert.rejects(store.recall("u", "query"), MemoryStorageError);
});
test("persistência, concorrência entre conexões, metadados e coexistência", async () => {
  const directory = mkdtempSync(join(tmpdir(), "semantic-memory-")), path = join(directory,"test.db");
  const embedder: Embedder = { fingerprint: "stable", async embed() { await Promise.resolve(); return unitVector(); } };
  let a: SqliteMemoryStore | undefined, b: SqliteMemoryStore | undefined;
  try {
    const conversations = new SqliteConversationStore(path); const id = conversations.create().id; conversations.close();
    a = new SqliteMemoryStore(path, embedder); b = new SqliteMemoryStore(path, embedder);
    const results = await Promise.all([a.remember("u","first"), b.remember("u","second")]);
    assert.equal(results.filter(r=>r.stored).length, 1); assert.equal(results[0].id,results[1].id);
    a.close(); a = new SqliteMemoryStore(path, embedder);
    assert.equal((await a.recall("u","query")).length,1);
    const c = new SqliteConversationStore(path); assert.deepEqual(c.lastMessages(id,12),[]); c.close();
    assert.throws(()=>new SqliteMemoryStore(path,{ ...embedder,fingerprint:"different" }),MemoryStorageError);
    a.close(); await assert.rejects(a.recall("u","query"),MemoryStorageError);
  } finally { a?.close(); b?.close(); rmSync(directory,{recursive:true,force:true}); }
});
test("cancelamento/fechamento durante embed não inserem resultado tardio", async () => {
  const db = new DatabaseSync(":memory:");
  let resolve!: (v: Float32Array)=>void;
  const store = new SqliteMemoryStore(db,{fingerprint:"deferred",embed:()=>new Promise(r=>{resolve=r;})});
  const abort = new AbortController();
  const pending = store.remember("u","fact",{signal:abort.signal});
  abort.abort(new Error("stop")); await assert.rejects(pending,/stop/); resolve(unitVector());
  await Promise.resolve(); assert.equal(db.prepare("SELECT count(*) n FROM memories").get()?.n,0);
  const closed = store.remember("u","fact"); store.close(); resolve(unitVector());
  await assert.rejects(closed, MemoryStorageError);
  assert.equal(db.prepare("SELECT count(*) n FROM memories").get()?.n,0); db.close();
});

test("transação faz rollback e metadata ausente não migra memórias antigas", async () => {
  const db = new DatabaseSync(":memory:");
  const fake: Embedder = {fingerprint:"fake", async embed(){return unitVector();}};
  const store = new SqliteMemoryStore(db,fake);
  db.exec("CREATE TRIGGER fail_memory BEFORE INSERT ON memories BEGIN SELECT RAISE(ABORT, 'SQL private'); END");
  await assert.rejects(store.remember("u","fact"),MemoryStorageError);
  assert.equal(db.prepare("SELECT count(*) n FROM memories").get()?.n,0);
  db.exec("DROP TRIGGER fail_memory");
  const saved = await store.remember("u","fact");
  db.exec("DELETE FROM memory_metadata"); store.close();
  assert.throws(()=>new SqliteMemoryStore(db,fake),MemoryStorageError);
  assert.equal(db.prepare("SELECT id FROM memories").get()?.id,saved.id);
  assert.equal(db.prepare("SELECT count(*) n FROM memory_metadata").get()?.n,0);
  db.close();
});
test("falha de inferência é sanitizada e não grava dados",async()=>{
 const db=new DatabaseSync(":memory:");
 const store=new SqliteMemoryStore(db,{fingerprint:"failure",async embed(){throw new Error("secret");}});
 await assert.rejects(store.remember("u","fact"),error=>error instanceof EmbeddingUnavailableError&&!error.message.includes("secret"));
 assert.equal(db.prepare("SELECT count(*) n FROM memories").get()?.n,0);
 store.close();db.close();
});
