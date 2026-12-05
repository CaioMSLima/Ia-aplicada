import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { SqliteMemoryStore } from "../memory-store.js";
import { unitVector } from "../memory/testing.js";
import type { ModelClient, ModelRequest, StructuredModelRequest } from "../llm/model-client.js";
import { LearningReflector } from "./learning-reflector.js";
import { LearningSupervisor } from "./learning-supervisor.js";

function client(handler: (request: StructuredModelRequest) => unknown): ModelClient {
  return { async complete(_request: ModelRequest) { throw new Error("não chamar complete"); },
    async completeStructured(request) { return handler(request); } };
}

test("mensagem natural aprende em segundo plano e drain torna o fato disponível", async t => {
  const db = new DatabaseSync(":memory:");
  const store = new SqliteMemoryStore(db, { fingerprint: "learning", async embed() { return unitVector(); } });
  t.after(() => { store.close(); db.close(); });
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const reflector = new LearningReflector(client(async request => {
    assert.equal(request.name, "learning_result"); await gate;
    return { hasLearning: true, fact: "Prefere alertas críticos primeiro" };
  }));
  const supervisor = new LearningSupervisor(reflector, store);
  assert.equal(supervisor.schedule({ userId: "caio", message: "Prefiro os alertas críticos primeiro" }), true);
  assert.deepEqual(store.list("caio"), []);
  release(); await supervisor.drain();
  assert.equal(store.list("caio")[0]?.fact, "Prefere alertas críticos primeiro");
  await supervisor.close();
});

test("a 11ª candidata resume relacionadas e apaga as fontes somente após salvar", async t => {
  const db = new DatabaseSync(":memory:"); let axis = 0;
  const store = new SqliteMemoryStore(db, { fingerprint: "limit", async embed() { return unitVector(axis++ % 384); } });
  t.after(() => { store.close(); db.close(); });
  for (let i = 0; i < 10; i++) await store.remember("u", `preferência ${i}`);
  const before = store.list("u");
  const reflector = new LearningReflector(client(request => request.name === "learning_result"
    ? { hasLearning: true, fact: "Prefere alertas urgentes no topo" }
    : { canMerge: true, sourceIds: [before[0]!.id, before[1]!.id], summary: "Prefere alertas críticos e urgentes primeiro" }));
  const supervisor = new LearningSupervisor(reflector, store);
  supervisor.schedule({ userId: "u", message: "Também prefiro alertas urgentes no topo" });
  await supervisor.drain();
  const after = store.list("u");
  assert.equal(after.length, 9);
  assert.equal(after.some(item => item.id === before[0]!.id || item.id === before[1]!.id), false);
  assert.equal(after.some(item => item.fact === "Prefere alertas críticos e urgentes primeiro"), true);
  await supervisor.close();
});

test("segredo e pedido de esquecimento não chamam o modelo nem gravam", async t => {
  const db = new DatabaseSync(":memory:");
  const store = new SqliteMemoryStore(db, { fingerprint: "safe", async embed() { return unitVector(); } });
  t.after(() => { store.close(); db.close(); });
  let calls = 0;
  const supervisor = new LearningSupervisor(new LearningReflector(client(() => { calls++; return { hasLearning: false, fact: null }; })), store);
  supervisor.schedule({ userId: "u", message: "minha senha: abcdefghijkl" });
  supervisor.schedule({ userId: "u", message: "esqueça minha preferência" });
  await supervisor.drain();
  assert.equal(calls, 0); assert.deepEqual(store.list("u"), []);
  await supervisor.close();
});
