import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { LEGACY_REQUEST_SCHEMA, LEGACY_USAGE_SCHEMA } from "./request-legacy-schema.js";
import { SqliteRequestStore } from "./sqlite-request-store.js";
import { requestFixture, statusAt } from "./request-status-fixtures.js";
import { requestSnapshotSchema, projectTrace, RequestStorageError } from "../domain/request-observation.js";
import { ROUTE_REASONS } from "../domain/chat-routing.js";
import { emptyUsage } from "../domain/request-usage.js";

function teamFixture() {
  const data = requestFixture(3);
  data.request.schemaVersion = 3;
  data.request.metrics.route = "team"; data.request.metrics.routeReason = ROUTE_REASONS.team;
  data.trace = [projectTrace({ type: "handoff", node: "supervisor", from: "supervisor", to: "analista", brief: "Consultar evidências." }, 1, statusAt, "sanitized_trace")];
  data.request.traceCount = 1;
  return requestSnapshotSchema.parse(data);
}
test("banco histórico mantém DDL/dados v1/v2 ao receber snapshots team v3", () => {
  const db = new DatabaseSync(":memory:");
  const version = (sql: string) => sql.replace(/\b(requests|trace_events|request_usage)\b/g, name => name + "_v2")
    .replace("schema_version=1", "schema_version=2").replace("http_status=200", "http_status IN (200,202)");
  for (const sql of [...LEGACY_REQUEST_SCHEMA, LEGACY_USAGE_SCHEMA, ...LEGACY_REQUEST_SCHEMA.map(version), version(LEGACY_USAGE_SCHEMA)]) db.exec(sql);
  const before = db.prepare("SELECT name,sql FROM sqlite_master WHERE type='table' ORDER BY name").all();
  let store = new SqliteRequestStore(db);
  try {
    const one = requestFixture(1), two = requestFixture(2);
    two.request.schemaVersion = 2;
    store.saveFinal(one); store.saveFinal(two);
    store.saveFinal(teamFixture(), emptyUsage());
    store.close(); store = new SqliteRequestStore(db);
    assert.deepEqual(store.get(one.request.requestId), one);
    assert.deepEqual(store.get(two.request.requestId), two);
    assert.deepEqual(store.get(teamFixture().request.requestId), teamFixture());
    for (const row of before) assert.equal(db.prepare("SELECT sql FROM sqlite_master WHERE name=?").get(String(row.name))!.sql, row.sql);
    const rows = store.listStatusRows({ from: "2026-11-04T00:00:00.000Z", to: "2026-11-05T00:00:00.000Z" });
    assert.equal(rows.length, 3); assert.equal(rows.filter(row => row.route === "team").length, 1);
    const duplicate = { ...teamFixture(), request: { ...teamFixture().request, requestId: one.request.requestId } };
    assert.throws(() => store.saveFinal(duplicate), RequestStorageError);
  } finally { store.close(); db.close(); }
});
test("v3 valida CHECKs e rollback atômico de request/trace/usage", () => {
  const db = new DatabaseSync(":memory:"), store = new SqliteRequestStore(db);
  try {
    db.exec("CREATE TRIGGER fail_team BEFORE INSERT ON trace_events_v3 BEGIN SELECT RAISE(ABORT,'test'); END");
    assert.throws(() => store.saveFinal(teamFixture(), emptyUsage()), RequestStorageError);
    assert.equal(store.get(teamFixture().request.requestId), null);
    assert.equal(db.prepare("SELECT count(*) total FROM request_usage_v3").get()!.total, 0);
    db.exec("DROP TRIGGER fail_team"); store.saveFinal(teamFixture(), emptyUsage());
    for (const sql of ["UPDATE trace_events_v3 SET node='executor' WHERE type='handoff'",
      "UPDATE trace_events_v3 SET payload_json=json_set(payload_json,'$.to','admin')",
      "UPDATE requests_v3 SET metrics_json=json_set(metrics_json,'$.route','bad')"]) assert.throws(() => db.exec(sql));
  } finally { store.close(); db.close(); }
});
test("snapshots antigos rejeitam team e Handoff; ocultação conserva metadados", () => {
  const snapshot = teamFixture();
  assert.equal(requestSnapshotSchema.safeParse({ ...snapshot, request: { ...snapshot.request, schemaVersion: 2 } }).success, false);
  const event = { type: "handoff" as const, node: "supervisor" as const, from: "supervisor" as const, to: "analista" as const, brief: "Diagnóstico" };
  const hidden = projectTrace(event, 1, statusAt, "metadata_only");
  assert.equal(hidden.redacted, true); assert.equal(hidden.redactionReason, "policy");
  if (hidden.type === "handoff") assert.equal(hidden.payload.brief, null);
  const secret = projectTrace({ ...event, brief: "sk-" + "a".repeat(40) }, 1, statusAt, "sanitized_trace");
  assert.equal(secret.redactionReason, "secret_pattern");
  assert.ok(!JSON.stringify(secret).includes("a".repeat(40)));
});

test("IDs duplicados entre famílias são erro de integridade em GET e status", () => {
  const db = new DatabaseSync(":memory:"), store = new SqliteRequestStore(db);
  try {
    const fixture = requestFixture(17); store.saveFinal(fixture);
    const row = db.prepare("SELECT * FROM requests WHERE request_id=?").get(fixture.request.requestId)!;
    const columns = Object.keys(row);
    db.prepare("INSERT INTO requests_v2 (" + columns.join(",") + ") VALUES (" + columns.map(() => "?").join(",") + ")")
      .run(...columns.map(name => name === "schema_version" ? 2 : row[name]));
    assert.throws(() => store.get(fixture.request.requestId), RequestStorageError);
    assert.throws(() => store.listStatusRows({ from: "2026-11-04T00:00:00.000Z", to: "2026-11-05T00:00:00.000Z" }), RequestStorageError);
  } finally { store.close(); db.close(); }
});
