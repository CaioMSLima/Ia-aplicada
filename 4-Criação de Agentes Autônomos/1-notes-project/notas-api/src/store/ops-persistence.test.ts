import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { SqliteOpsStore } from "./sqlite-ops-stores.js";
import { InMemoryOpsStore } from "./in-memory-ops-store.js";
import { mercadinhoSeed } from "../domain/mercadinho.js";
import { OpsStorageError } from "../domain/incident.js";
import { ValidationError } from "../domain/errors.js";
import { encodeSeverity } from "./severity-codec.js";
import { OPS_SCHEMA } from "./ops-schema.js";

test("CHECKs de todos os campos fechados são aplicados pelo SQLite :memory:", () => {
  const db = new DatabaseSync(":memory:");
  try {
    for (const statement of OPS_SCHEMA) db.prepare(statement).run();
    const service = db.prepare("INSERT INTO service (id, name, tier, status) VALUES (?, ?, ?, ?)");
    assert.throws(() => service.run("bad-tier", "Serviço", "tier4", "healthy"), /CHECK/);
    assert.throws(() => service.run("bad-status", "Serviço", "tier1", "invalid"), /CHECK/);
    service.run("checkout", "Checkout", "tier1", "healthy");
    const alert = db.prepare("INSERT INTO alerts (id, service_id, title, severity, status, created_at) VALUES (?, 'checkout', 'Falha', ?, ?, '2026-01-01')");
    assert.throws(() => alert.run("bad-alert-sev", "sev4", "firing"), /CHECK/);
    assert.throws(() => alert.run("bad-alert-status", encodeSeverity("high"), "open"), /CHECK/);
    alert.run("valid", encodeSeverity("low"), "resolved");
    const incident = db.prepare("INSERT INTO incidents (id, title, service_id, severity, status) VALUES (?, 'Falha', 'checkout', ?, ?)");
    assert.throws(() => incident.run("bad-incident-sev", "sev4", "open"), /CHECK/);
    assert.throws(() => incident.run("bad-incident-status", encodeSeverity("high"), "closed"), /CHECK/);
    incident.run("valid", encodeSeverity("medium"), "mitigated");
    assert.equal(db.prepare("SELECT resolved_at, summary FROM incidents WHERE id = 'valid'").get()?.summary, null);
  } finally { db.close(); }
});

for (const backend of ["sqlite", "mock"] as const) {
  test(`seed ${backend}: contagens, cópias defensivas, idempotência e rollback`, t => {
    const store = backend === "sqlite" ? new SqliteOpsStore(":memory:") : new InMemoryOpsStore();
    t.after(() => store.close());
    assert.equal(store.listServices().length, 5);
    assert.equal(store.listAlerts("all").length, 6);
    assert.equal(store.listAlerts().length, 3);
    assert.equal(store.listAlerts("resolved").length, 3);
    for (const service of ["checkout", "payments", "auth"]) assert.equal(store.getRunbook(service)?.service_id, service);
    const services = store.listServices();
    services[0]!.name = "Não deve gravar";
    const alerts = store.listAlerts();
    alerts[0]!.title = "Não deve gravar";
    assert.notEqual(store.listServices()[0]!.name, services[0]!.name);
    assert.notEqual(store.listAlerts()[0]!.title, alerts[0]!.title);
    const incident = store.openIncident({ title: "Falha", service_id: "checkout", severity: "high" });
    store.resolveIncident(incident.id, "Feito");
    const changed = mercadinhoSeed();
    changed.services[0]!.name = "Não sobrescrever";
    changed.alerts[0]!.status = "resolved";
    changed.runbooks[0]!.content = "Não sobrescrever";
    store.seed(changed);
    store.seed();
    assert.equal(store.listServices().length, 5);
    assert.equal(store.listAlerts("all").length, 6);
    assert.equal(store.listAlerts().length, 3);
    assert.equal(store.listIncidents("resolved")[0]?.summary, "Feito");
    assert.notEqual(store.getRunbook("checkout")?.content, "Não sobrescrever");
    const invalid = { services: [{ id: "new", name: "Novo", tier: "tier1" as const, status: "healthy" as const }],
      alerts: [{ ...mercadinhoSeed().alerts[0]!, id: "bad-alert", service_id: "missing" }], runbooks: [] };
    assert.throws(() => store.seed(invalid), OpsStorageError);
    assert.equal(store.listServices().length, 5);
    assert.equal(store.listAlerts("all").length, 6);
    store.seed(); // Conexão/estado continua utilizável após falha.
    assert.throws(() => store.seed({ ...mercadinhoSeed(), services: [{ ...services[0]!, tier: "tier4" as never }] }), ValidationError);
  });
}

test("quatro tabelas, CHECKs SQL diretos e reabertura preservando alterações", t => {
  const directory = mkdtempSync(join(tmpdir(), "ops-schema-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const path = join(directory, "ops.db");
  const store = new SqliteOpsStore(path);
  store.close();
  const db = new DatabaseSync(path);
  try {
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all();
    assert.deepEqual(tables.map(row => row.name), ["alerts", "incidents", "runbook", "service"]);
    const service = db.prepare("UPDATE service SET tier = ?, status = ? WHERE id = 'checkout'");
    assert.throws(() => service.run("tier4", "healthy"), /CHECK/);
    assert.throws(() => service.run("tier1", "invalid"), /CHECK/);
    const alert = db.prepare("UPDATE alerts SET severity = ?, status = ? WHERE id = 'checkout-errors'");
    assert.throws(() => alert.run("sev4", "firing"), /CHECK/);
    assert.throws(() => alert.run("high", "open"), /CHECK/);
    db.prepare("UPDATE service SET name = ?, status = 'healthy' WHERE id = 'checkout'").run("Nome editado");
    db.prepare("UPDATE alerts SET status = 'resolved' WHERE id = 'checkout-errors'").run();
    db.prepare("UPDATE runbook SET content = ? WHERE service_id = 'checkout'").run("Runbook editado");
  } finally { db.close(); }
  const reopened = new SqliteOpsStore(path);
  try {
    assert.equal(reopened.listServices().find(row => row.id === "checkout")?.name, "Nome editado");
    assert.equal(reopened.listAlerts().length, 2);
    assert.equal(reopened.getRunbook("checkout")?.content, "Runbook editado");
  } finally { reopened.close(); }
});

test("configuração rejeita vazio, arquivo inválido e diretório sem fallback", t => {
  const directory = mkdtempSync(join(tmpdir(), "ops-failure-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  assert.throws(() => new SqliteOpsStore(""), ValidationError);
  assert.throws(() => new SqliteOpsStore(directory), OpsStorageError);
  const path = join(directory, "invalid.db");
  writeFileSync(path, "dados inválidos");
  assert.throws(() => new SqliteOpsStore(path), OpsStorageError);
});
