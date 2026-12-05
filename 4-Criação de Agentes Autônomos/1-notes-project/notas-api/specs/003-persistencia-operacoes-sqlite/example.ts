// Demonstração isolada do contrato de incidentes enviado pelo usuário.
import { createOpsApplication } from "../../src/ops-application.js";

const app = createOpsApplication({ path: ":memory:" });
try {
  console.log(app.tools.list_services.execute());
  console.log(app.tools.list_alerts.execute());
  console.log(app.tools.consultar_runbook.execute({ service: "checkout" }));
  const incident = app.tools.open_incident.execute({
    title: "Checkout indisponível",
    service_id: "checkout",
    severity: "sev1",
  });
  app.tools.resolve_incident.execute({ id: incident.id, summary: "Rollback aplicado" });
  console.log(app.tools.list_incidents.execute({ status: "resolved" }));
} finally {
  app.close();
}
