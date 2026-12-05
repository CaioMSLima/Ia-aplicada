import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runOpsCommand } from "../ops-cli.js";
import { InMemoryOpsStore } from "../store/in-memory-ops-store.js";
import { ValidationError } from "../domain/errors.js";
import { withoutSqliteWarning } from "./process-diagnostics.js";

test("CLI de operações usa OPSPILOT_DB e preserva incidente entre processos", t => {
  const directory = mkdtempSync(join(tmpdir(), "ops-cli-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const command = (name: string, input = {}) => spawnSync(process.execPath,
    ["--import", "tsx", fileURLToPath(new URL("../ops-cli.ts", import.meta.url)), name, JSON.stringify(input)],
    { encoding: "utf8", env: { ...process.env, OPSPILOT_DB: join(directory, "data", "ops.db") } });
  const created = command("open_incident", { title: "Falha", service_id: "checkout", severity: "high" });
  assert.equal(created.status, 0, created.stderr);
  const incident = JSON.parse(created.stdout) as { id: string };
  const listed = command("list_incidents");
  assert.equal(listed.status, 0, listed.stderr);
  assert.equal(JSON.parse(listed.stdout).length, 1);
  const resolved = command("resolve_incident", { id: incident.id, summary: "Corrigido" });
  assert.equal(resolved.status, 0, resolved.stderr);
  const final = command("list_incidents", { status: "resolved" });
  assert.equal(final.status, 0, final.stderr);
  assert.equal(JSON.parse(final.stdout)[0].summary, "Corrigido");
  const invalid = command("list_incidents", { status: "bad" });
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout, "");
  assert.equal(JSON.parse(withoutSqliteWarning(invalid.stderr)).code, "VALIDATION_ERROR");
  const missing = command("consultar_runbook", { service: "unknown" });
  assert.equal(missing.status, 1);
  assert.equal(JSON.parse(withoutSqliteWarning(missing.stderr)).code, "SERVICE_NOT_FOUND");
});

test("CLI aguarda o status antes de fechar a store e retorna string, não Promise serializada", async () => {
  class TrackedStore extends InMemoryOpsStore {
    closed = false;
    override close() { this.closed = true; super.close(); }
  }
  const store = new TrackedStore();
  let finish!: (response: Response) => void;
  let started = false;
  const result = runOpsCommand(["check_provider_status"], { store, fetch: async () => {
    started = true;
    return new Promise<Response>(resolve => { finish = resolve; });
  } });
  assert.equal(started, true);
  assert.equal(store.closed, false);
  assert.equal(store.listServices().length, 5);
  finish(Response.json({ status: { indicator: "minor", description: "Degraded" } }));
  assert.equal(await result, "github está minor - Degraded");
  assert.equal(store.closed, true);
});

test("CLI de status mantém erro do provedor como resultado normal e fecha a aplicação", async () => {
  let closed = false;
  let count = 0;
  class TrackedStore extends InMemoryOpsStore {
    override close() { closed = true; super.close(); }
  }
  const result = await runOpsCommand(["check_provider_status"], { store: new TrackedStore(), fetch: async () => {
    count++;
    return new Response("sem expor corpo", { status: 503 });
  } });
  assert.match(String(result), /HTTP 503; 3 tentativas/);
  assert.equal(count, 3);
  assert.equal(closed, true);
  await assert.rejects(runOpsCommand(["check_provider_status", "not-json"]), ValidationError);
  await assert.rejects(runOpsCommand(["not-a-tool"]), ValidationError);
});

test("processo CLI retorna observação textual com código zero para provider inválido, sem rede", () => {
  const result = spawnSync(process.execPath,
    ["--import", "tsx", fileURLToPath(new URL("../ops-cli.ts", import.meta.url)), "check_provider_status", '{"provider":"invalid"}'],
    { encoding: "utf8", env: { ...process.env, OPSPILOT_DB: ":memory:" } });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(withoutSqliteWarning(result.stderr), "");
  assert.match(JSON.parse(result.stdout) as string, /entrada inválida/);
});
