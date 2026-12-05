import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { startApplication } from "../index.js";
import { closeServer } from "./server.js";
import { emptyMemory } from "../memory/testing.js";
import { ApprovalService } from "../service/approval-service.js";
import { SqliteOpsStore } from "../store/sqlite-ops-stores.js";
import { logEntrySchema } from "../obs/logger.js";
import type { SupervisorModel } from "../team/supervisor-model.js";
import type { ModelReply } from "../llm/model-client.js";

async function setup(t: TestContext, role: "executor" | "analista" | "planejador" = "executor", failing = false, approvals?: ApprovalService) {
  let calls = 0;
  const logs: unknown[] = [];
  const supervisorModel: SupervisorModel = { async decide() { return { decision: { next: calls ? "done" : role, brief: calls ? "Consulta concluída." : "Execute somente o papel permitido." }, promptTokens: 2 }; } };
  const app = await startApplication(0, { approvals, opsPath: ":memory:", memoryStore: emptyMemory,
    environment: { CHAT_MODE: "llm", OPENROUTER_API_KEY: "test", OPENROUTER_MODEL: "test" },
    supervisorModel, routeModel: { async decide(): Promise<never> { throw Error("Não usar roteador."); } },
    modelClient: { async complete() {
      calls++;
      if (failing) throw Error("Erro privado do provedor");
      if (role !== "executor" || calls > 1) return { kind: "final", content: "Sem escrita." };
      return { kind: "tools", message: { role: "assistant", content: null, tool_calls: [{
        id: "incident", type: "function", function: { name: "open_incident", arguments: JSON.stringify({ title: "Falha", service_id: "checkout", severity: "medium" }) },
      }] } } satisfies ModelReply;
    } },
    summaryOptions: { enabled: false }, learningOptions: { enabled: false },
    logger: { tryWrite(entry) { logs.push(logEntrySchema.parse(entry)); return true; } },
  });
  t.after(() => closeServer(app.server));
  const base = "http://127.0.0.1:" + app.port;
  const chat = (message: string) => fetch(base + "/chat", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, userId: "team-http", strategy: "team", approvalMode: "required" }) });
  return { base, chat, logs };
}
test("team HTTP: proposta 202, snapshot v3, aprovação idempotente e status", async t => {
  const { base, chat, logs } = await setup(t);
  const response = await chat("abra um incidente medium do checkout"), body = await response.json();
  assert.equal(response.status, 202, JSON.stringify(body)); assert.equal(body.approval.execution.status, "not_started");
  assert.equal(body.trace.filter((e: any) => e.type === "handoff").length, 1);
  const saved = await (await fetch(base + "/requests/" + body.requestId)).json();
  assert.equal(saved.request.schemaVersion, 3); assert.equal(saved.request.httpStatus, 202);
  assert.equal(saved.request.metrics.route, "team");
  assert.ok(saved.trace.some((e: any) => e.type === "handoff"));
  assert.ok(!JSON.stringify(saved).includes(body.approvalToken));
  const decide = (decision: string) => fetch(base + "/approvals/" + body.approval.id + "/decision", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + body.approvalToken }, body: JSON.stringify({ decision }),
  });
  const approved = await (await decide("approve")).json();
  assert.equal(approved.approval.execution.status, "succeeded");
  assert.deepEqual(await (await decide("approve")).json(), approved);
  const status = await (await fetch(base + "/status")).json();
  assert.equal(status.byRoute.find((g: any) => g.route === "team").stats.total, 1);
  assert.ok(logs.some((e: any) => e.event === "trace_event" && e.type === "handoff"));
  assert.ok(!JSON.stringify(logs).includes("Execute somente"));
});
test("team HTTP: negar mantém o incidente sem escrita", async t => {
  const { base, chat } = await setup(t);
  const body = await (await chat("abra um incidente medium do checkout")).json();
  const response = await fetch(base + "/approvals/" + body.approval.id + "/decision", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + body.approvalToken },
    body: JSON.stringify({ decision: "deny" }),
  });
  const result = await response.json();
  assert.equal(response.status, 200); assert.equal(result.approval.execution.status, "not_started");
  assert.equal(result.approval.state, "denied"); assert.equal(result.approval.execution.result, null);
});
test("team HTTP: falha após Handoff preserva snapshot e não expõe falha privada", async t => {
  const { base, chat } = await setup(t, "analista", true);
  const response = await chat("Analise os serviços"), body = await response.json();
  assert.equal(response.status, 502, JSON.stringify(body));
  assert.doesNotMatch(JSON.stringify(body), /Erro privado/);
  const saved = await (await fetch(base + "/requests/" + body.requestId)).json();
  assert.equal(saved.request.schemaVersion, 3); assert.equal(saved.request.outcome, "failed");
  assert.equal(saved.trace.filter((e: any) => e.type === "handoff").length, 1);
});

test("team HTTP: proposta expirada não executa a operação", async t => {
  const store = new SqliteOpsStore(":memory:", true);
  t.after(() => store.close());
  let now = "2026-11-08T12:00:00.000Z";
  const approvals = new ApprovalService(store, () => now);
  const { base, chat } = await setup(t, "executor", false, approvals);
  const response = await chat("abra um incidente medium do checkout"), body = await response.json();
  assert.equal(response.status, 202, JSON.stringify(body));
  now = "2026-11-08T12:15:00.000Z";
  const result = await fetch(base + "/approvals/" + body.approval.id + "/decision", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + body.approvalToken },
    body: JSON.stringify({ decision: "approve" }),
  });
  assert.equal(result.status, 410);
  assert.equal(store.listIncidents("all").length, 0);
});
