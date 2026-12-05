import { performance } from "node:perf_hooks";
import { isEntrypoint } from "./entrypoint.js";
import { createOpsApplication } from "./ops-application.js";
import { InMemoryOpsStore } from "./store/in-memory-ops-store.js";

export function runOpsBenchmark() {
  let id = 0;
  const app = createOpsApplication({ store: new InMemoryOpsStore(
    () => `bench-${++id}`, () => "2026-01-01T12:00:00.000Z",
  ) });
  const start = performance.now();
  try {
    const firing = app.tools.list_alerts.execute();
    const incident = app.tools.open_incident.execute({ title: "Checkout fora do ar", service_id: "checkout", severity: "high" });
    const runbook = app.tools.consultar_runbook.execute({ service: "checkout" });
    app.tools.resolve_incident.execute({ id: incident.id, summary: "Recuperação confirmada" });
    return { elapsedMs: performance.now() - start, firing: firing.length, runbook: runbook?.service_id,
      incidents: app.tools.list_incidents.execute({ status: "all" }) };
  } finally { app.close(); }
}

if (isEntrypoint(import.meta.url)) console.log(JSON.stringify(runOpsBenchmark()));
