import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SqliteOpsStore } from "../store/sqlite-ops-stores.js";
import { SqliteConversationStore } from "../store/sqlite-conversation-store.js";
import { startApplication } from "../index.js";
import { closeServer } from "../http/server.js";

test("conversas e operações coexistem, reabrem e mantêm esquema idempotente", async t => {
  const directory = mkdtempSync(join(tmpdir(), "conversation-persistence-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const path = join(directory, "ops.db");
  const ops = new SqliteOpsStore(path);
  let incidentId: string;
  try { incidentId = ops.openIncident({ title: "teste", service_id: "checkout", severity: "medium" }).id; }
  finally { ops.close(); }
  const first = new SqliteConversationStore(path);
  let id: string;
  try {
    id = first.create().id;
    first.append(id, [{ role: "user", content: "antes" }, { role: "assistant", content: "resposta anterior" }]);
  } finally { first.close(); }
  const reinitialized = new SqliteConversationStore(path);
  try { assert.equal(reinitialized.lastMessages(id, 100).length, 2); }
  finally { reinitialized.close(); }
  const app = await startApplication(0, { opsPath: path, strategy: {
    run(input) {
      assert.deepEqual(input.history.map(row => row.content), ["antes", "resposta anterior"]);
      return { answer: "depois", action: null, data: null, mode: "local" };
    },
  } });
  try {
    const response = await fetch("http://127.0.0.1:" + app.port + "/chat", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: "test-user", message: "retomar", conversationId: id }),
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.conversationId, id);
    assert.equal(body.metrics.historyMessages, 2);
  } finally { await closeServer(app.server); }
  const final = new SqliteConversationStore(path);
  const finalOps = new SqliteOpsStore(path);
  try {
    assert.deepEqual(final.lastMessages(id, 100).map(row => row.content), ["antes", "resposta anterior", "retomar", "depois"]);
    assert.equal(finalOps.listIncidents("all").length, 1);
    assert.equal(finalOps.listIncidents("all")[0].id, incidentId);
  } finally { final.close(); finalOps.close(); }
});
