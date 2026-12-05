// Demonstração sem rede: o status abaixo é simulado, não o estado real do provedor.
import { createOpsApplication } from "../../src/ops-application.js";

const app = createOpsApplication({
  path: ":memory:",
  fetch: async () => Response.json({
    status: { indicator: "none", description: "All Systems Operational (simulado)" },
  }),
});

try {
  console.log(await app.tools.check_provider_status.execute({ provider: "cloudflare" }));
} finally {
  app.close();
}
