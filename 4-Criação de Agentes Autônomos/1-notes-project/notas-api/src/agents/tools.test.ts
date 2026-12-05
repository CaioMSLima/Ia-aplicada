import test from "node:test";
import assert from "node:assert/strict";
import { createOpsApplication } from "../ops-application.js";
import { InMemoryOpsStore } from "../store/in-memory-ops-store.js";
import { ServiceNotFoundError } from "../domain/ops.js";
import { ValidationError } from "../domain/errors.js";
import { runOpsBenchmark } from "../ops-bench.js";

for (const backend of ["sqlite", "mock"] as const) {
  test(`tools sobre ${backend}: consultas, validação e ciclo de incidente`, t => {
    const app = backend === "sqlite" ? createOpsApplication({ path: ":memory:" })
      : createOpsApplication({ store: new InMemoryOpsStore() });
    t.after(() => app.close());
    const tools = app.tools;
    assert.equal(tools.list_services.execute().length, 5);
    assert.equal(tools.list_alerts.execute().length, 3);
    assert.equal(tools.list_alerts.execute({ status: "resolved" }).length, 3);
    assert.equal(tools.list_alerts.execute({ status: "all" }).length, 6);
    assert.deepEqual(tools.list_incidents.execute(), []);
    assert.equal(tools.consultar_runbook.execute({ service: "checkout" })?.service_id, "checkout");
    assert.equal(tools.consultar_runbook.execute({ service: "catalog" }), null);
    assert.throws(() => tools.consultar_runbook.execute({ service: "unknown" }), ServiceNotFoundError);
    for (const input of [{ status: "mitigated" }, { status: "" }, { extra: true }, null]) {
      assert.throws(() => tools.list_incidents.execute(input), ValidationError);
    }
    assert.throws(() => tools.open_incident.execute({ title: "Falha", service_id: "unknown", severity: "high" }), ServiceNotFoundError);
    assert.throws(() => tools.open_incident.execute({ title: "Falha", service_id: "checkout", severity: "sev4" }), ValidationError);
    const incident = tools.open_incident.execute({ title: "Falha", service_id: "checkout", severity: "high" });
    assert.equal(tools.list_incidents.execute().length, 1);
    const resolved = tools.resolve_incident.execute({ id: incident.id, summary: "Recuperado" });
    assert.equal(resolved.summary, "Recuperado");
    assert.deepEqual(tools.resolve_incident.execute({ id: incident.id }), resolved);
    assert.deepEqual(tools.list_incidents.execute(), []);
    assert.equal(tools.list_incidents.execute({ status: "resolved" }).length, 1);
    assert.equal(tools.list_incidents.execute({ status: "all" }).length, 1);
    for (const tool of Object.values(tools)) {
      assert.ok(tool.description.length > 80);
      for (const field of Object.values(tool.inputSchema.shape)) assert.ok(field.description);
    }
  });
}

test("benchmark reproduz cenário no mock sem estado compartilhado", () => {
  const first = runOpsBenchmark();
  const second = runOpsBenchmark();
  assert.deepEqual(first.incidents, second.incidents);
  assert.equal(first.firing, 3);
  assert.equal(first.runbook, "checkout");
  assert.equal(first.incidents[0]?.status, "resolved");
});

test("tool de status usa fetch injetado e falhas não alteram operações locais", async t => {
  let calls = 0;
  let failure = false;
  const app = createOpsApplication({ path: ":memory:", fetch: async url => {
    calls++;
    assert.ok(url === "https://www.githubstatus.com/api/v2/status.json" || url === "https://www.cloudflarestatus.com/api/v2/status.json");
    if (failure) throw new TypeError("rede indisponível");
    return Response.json({ status: { indicator: "none", description: "Operational" } });
  } });
  t.after(() => app.close());
  const before = { services: app.store.listServices(), alerts: app.store.listAlerts("all"),
    incidents: app.store.listIncidents("all"), runbook: app.store.getRunbook("checkout") };
  assert.equal(calls, 0);
  const tool = app.tools.check_provider_status;
  assert.ok(tool.description.includes("é nosso ou do provedor"));
  assert.ok(tool.inputSchema.shape.provider.description?.includes("cloudflare"));
  assert.equal(await tool.execute(), "github está none - Operational");
  assert.equal(await tool.execute({ provider: "cloudflare" }), "cloudflare está none - Operational");
  assert.match(await tool.execute({ provider: "invalid" }), /entrada inválida/);
  assert.equal(calls, 2);
  failure = true;
  assert.match(await tool.execute(), /falha de rede; 3 tentativas/);
  assert.equal(calls, 5);
  assert.deepEqual({ services: app.store.listServices(), alerts: app.store.listAlerts("all"),
    incidents: app.store.listIncidents("all"), runbook: app.store.getRunbook("checkout") }, before);
  app.tools.list_services.execute();
  app.tools.list_alerts.execute();
  app.tools.list_incidents.execute();
  assert.equal(calls, 5); // Tools locais não consultam a rede.
});
