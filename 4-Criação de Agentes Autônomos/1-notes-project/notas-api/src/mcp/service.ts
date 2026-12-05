import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createOpsApplication, type OpsApplicationOptions } from "../ops-application.js";
import { IncidentNotFoundError, OpsStorageError } from "../domain/incident.js";
import { ServiceNotFoundError } from "../domain/ops.js";
import { ValidationError } from "../domain/errors.js";

/** Owns its store; importing this module never connects a transport. */
export function createOpsMcpService(options: OpsApplicationOptions = {}) {
  const app = createOpsApplication(options);
  const server = new McpServer({ name: "opspilot", version: "1.0.0" });
  let closing: Promise<void> | undefined;
  let storeClosed = false;
  const closeStore = () => {
    if (!storeClosed) { storeClosed = true; app.close(); }
  };
  const close = (): Promise<void> => {
    closing ??= Promise.resolve().then(async () => {
      try { await server.close(); } finally { closeStore(); }
    });
    return closing;
  };
  server.server.onclose = closeStore;
  try {
    for (const name of ["list_alerts", "open_incident", "resolve_incident"] as const) {
      const tool = app.tools[name];
      server.registerTool(name, { description: tool.description, inputSchema: tool.inputSchema },
        async (input: unknown) => {
          try {
            return { content: [{ type: "text" as const, text: JSON.stringify(await tool.execute(input)) }] };
          } catch (error) {
            const known = error instanceof ValidationError || error instanceof IncidentNotFoundError ||
              error instanceof ServiceNotFoundError || error instanceof OpsStorageError;
            const payload = known
              ? { code: error.code, message: error.message,
                ...(error instanceof ValidationError ? { details: error.details } : {}) }
              : { code: "INTERNAL_ERROR", message: "Não foi possível executar a operação." };
            return { isError: true, content: [{ type: "text" as const, text: JSON.stringify({ error: payload }) }] };
          }
        });
    }
  } catch (error) { closeStore(); throw error; }
  return { server, close };
}
