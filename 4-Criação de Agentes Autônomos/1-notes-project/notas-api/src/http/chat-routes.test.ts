import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startApplication } from "../index.js";
import { closeServer } from "./server.js";
import { SqliteOpsStore } from "../store/sqlite-ops-stores.js";
import { MAX_BODY_BYTES } from "./body.js";

test("POST /chat executa a frase original, responde answer e persiste medium em SQLite", async t => {
  const directory = mkdtempSync(join(tmpdir(), "ops-chat-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const path = join(directory, "ops.db");
  const app = await startApplication(0, { opsPath: path });
  let stopped = false;
  t.after(async () => { if (!stopped) await closeServer(app.server); });
  const send = (message: string, contentType = "application/json") => fetch(`http://127.0.0.1:${app.port}/chat`, {
    method: "POST", headers: { "Content-Type": contentType }, body: JSON.stringify({ userId: "test-user", message }), signal: AbortSignal.timeout(5000),
  });
  const res = await send("o p99 do checkout passou de 2 segundos, abra um incidente medium");
  assert.equal(res.status, 200);
  const reply = await res.json();
  assert.match(reply.answer, /Incidente aberto com sucesso/);
  assert.match(reply.answer, /checkout/);
  assert.match(reply.answer, /medium/);
  assert.equal(reply.action, "open_incident");
  assert.equal(reply.mode, "local");
  assert.equal(reply.data.severity, "medium");
  assert.equal(reply.data.service_id, "checkout");
  // curl -d sem Content-Type explícito envia application/x-www-form-urlencoded.
  assert.equal((await send("liste alertas", "application/x-www-form-urlencoded")).status, 200);
  assert.equal((await (await send("consulte o runbook do checkout")).json()).action, "consultar_runbook");
  const resolved = await (await send(`resolva o incidente ${reply.data.id} resumo: Recuperação confirmada`)).json();
  assert.equal(resolved.data.status, "resolved");
  assert.equal(resolved.data.summary, "Recuperação confirmada");
  await closeServer(app.server);
  stopped = true;
  const reopened = new SqliteOpsStore(path);
  try {
    assert.equal(reopened.listIncidents("resolved")[0]?.id, reply.data.id);
    assert.equal(reopened.listIncidents("resolved")[0]?.summary, "Recuperação confirmada");
  } finally { reopened.close(); }
});

test("chat pede esclarecimento sem gravar para ordens incompletas, negadas ou ambíguas", async t => {
  const app = await startApplication(0, { opsPath: ":memory:" });
  t.after(() => closeServer(app.server));
  const url = `http://127.0.0.1:${app.port}/chat`;
  const post = (message: string) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "test-user", message }) });
  for (const message of ["abra um incidente", "abra um incidente sev4 do checkout", "não abra um incidente medium do checkout",
    "se piorar, abra um incidente medium do checkout", "abra um incidente medium do checkout e payments",
    "abra um incidente high ou medium do checkout", "liste incidentes e abra um incidente medium do checkout", "qual é o clima?"]) {
    const response = await post(message);
    assert.equal(response.status, 200, message);
    assert.equal((await response.json()).action, null, message);
  }
  const list = await (await post("liste todos os incidentes")).json();
  assert.deepEqual(list.data, []);
});

test("chat valida JSON, tamanho, método e conteúdo sem alterar contratos de tarefas", async t => {
  const app = await startApplication(0, { opsPath: ":memory:" });
  t.after(() => closeServer(app.server));
  const base = `http://127.0.0.1:${app.port}`;
  const send = (path: string, init?: RequestInit) => fetch(base + path, { ...init, signal: AbortSignal.timeout(5000) });
  for (const body of ["{", "{}", "null", '{"message":""}', '{"message":1}', '{"message":"liste alertas","extra":true}', JSON.stringify({ userId: "test-user", message: "a".repeat(2001) })]) {
    const res = await send("/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body });
    assert.equal(res.status, 400, body);
  }
  assert.equal((await send("/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: "x".repeat(MAX_BODY_BYTES + 1) })).status, 413);
  assert.equal((await send("/chat", { method: "POST", headers: { "Content-Type": "text/plain" }, body: "{}" })).status, 415);
  const method = await send("/chat");
  assert.equal(method.status, 405);
  assert.equal(method.headers.get("allow"), "POST");
  assert.equal((await send("/chat?extra=1", { method: "POST" })).status, 400);
  const missing = await send("/chat", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId: "test-user", message: "resolva o incidente 123e4567-e89b-42d3-a456-426614174000" }) });
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).error.code, "INCIDENT_NOT_FOUND");
  assert.equal((await send("/tasks", { method: "POST", body: '{"title":"Teste"}' })).status, 415);
  assert.deepEqual(await (await send("/tasks")).json(), []);
});
