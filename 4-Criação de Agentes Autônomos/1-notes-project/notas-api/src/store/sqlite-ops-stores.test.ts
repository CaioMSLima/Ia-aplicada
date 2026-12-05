import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { encodeSeverity } from "./severity-codec.js";
import { DatabaseSync } from "node:sqlite";
import { SqliteOpsStore } from "./sqlite-ops-stores.js";
import { IncidentNotFoundError } from "../domain/incident.js";
import { ValidationError } from "../domain/errors.js";

test("incidentes em memória: abrir, filtrar, resolver e preservar primeira resolução", t => {
  const store = new SqliteOpsStore(":memory:");
  t.after(() => store.close());
  const first = store.openIncident({ title: " Checkout indisponível ", service_id: "checkout", severity: "high" });
  store.openIncident({ title: "Pagamento lento", service_id: "payments", severity: "medium" });
  assert.equal(first.title, "Checkout indisponível");
  assert.equal(first.resolved_at, null);
  assert.equal(first.summary, null);
  assert.equal(store.listIncidents().length, 2);
  assert.equal(store.listIncidents("resolved").length, 0);
  const resolved = store.resolveIncident(first.id, "Rollback aplicado");
  assert.equal(resolved.status, "resolved");
  assert.ok(resolved.resolved_at);
  assert.equal(resolved.summary, "Rollback aplicado");
  assert.deepEqual(store.resolveIncident(first.id, "Outro resumo"), resolved);
  assert.equal(store.listIncidents().length, 1);
  assert.equal(store.listIncidents("resolved").length, 1);
  assert.equal(store.listIncidents("all").length, 2);
  assert.throws(() => store.resolveIncident("ausente"), IncidentNotFoundError);
});

test("validação e parâmetros preservam o banco e textos que contêm SQL", t => {
  const store = new SqliteOpsStore(":memory:");
  t.after(() => store.close());
  assert.throws(() => store.listIncidents("invalid" as never), ValidationError);
  assert.throws(() => store.openIncident({ title: "", service_id: "checkout", severity: "high" }), ValidationError);
  const title = "'; DROP TABLE incidents; --";
  store.openIncident({ title, service_id: "checkout", severity: "low" });
  const list = store.listIncidents();
  assert.equal(list[0]?.title, title);
  list[0]!.title = "alterado";
  assert.equal(store.listIncidents()[0]?.title, title);
});

test("instâncias :memory: são isoladas e fechamento pode ser repetido", () => {
  const first = new SqliteOpsStore(":memory:");
  const second = new SqliteOpsStore(":memory:");
  try {
    first.openIncident({ title: "Falha", service_id: "auth", severity: "high" });
    assert.deepEqual(second.listIncidents("all"), []);
  } finally { first.close(); second.close(); first.close(); }
});

test("banco em arquivo persiste e CHECKs rejeitam valores inválidos diretamente", t => {
  const directory = mkdtempSync(join(tmpdir(), "ops-store-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const path = join(directory, "nested", "ops.db");
  let store = new SqliteOpsStore(path);
  let id: string;
  try {
    id = store.openIncident({ title: "Falha", service_id: "auth", severity: "low" }).id;
    store.resolveIncident(id, "Corrigido");
  } finally { store.close(); }
  store = new SqliteOpsStore(path);
  try { assert.equal(store.listIncidents("resolved")[0]?.summary, "Corrigido"); }
  finally { store.close(); }
  const db = new DatabaseSync(path);
  try {
    const insert = db.prepare("INSERT INTO incidents (id, title, service_id, severity, status) VALUES (?, ?, ?, ?, ?)");
    assert.throws(() => insert.run("bad-sev", "Falha", "auth", "sev4", "open"), /CHECK/);
    assert.throws(() => insert.run("bad-status", "Falha", "auth", encodeSeverity("high"), "closed"), /CHECK/);
    insert.run("mitigated", "Falha", "auth", encodeSeverity("high"), "mitigated");
  } finally { db.close(); }
  store = new SqliteOpsStore(path);
  try {
    assert.equal(store.listIncidents("all").length, 2);
    assert.equal(store.listIncidents("open").length, 0);
    assert.equal(store.resolveIncident("mitigated").status, "resolved");
  } finally { store.close(); }
});
