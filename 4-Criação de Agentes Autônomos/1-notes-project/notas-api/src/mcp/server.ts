import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { isEntrypoint } from "../entrypoint.js";
import { createOpsMcpService } from "./service.js";

export async function startOpsMcpServer() {
  const service = createOpsMcpService();
  const cleanup = () => {
    process.stdin.off("end", shutdown);
    process.off("SIGINT", shutdown);
    process.off("SIGTERM", shutdown);
  };
  const shutdown = () => { void service.close().catch(() => {
    process.stderr.write("OpsPilot MCP: falha ao encerrar.\n");
    process.exitCode = 1;
  }).finally(() => { cleanup(); process.stdin.pause(); }); };
  const previousClose = service.server.server.onclose;
  service.server.server.onclose = () => { try { previousClose?.(); } finally { cleanup(); } };
  process.stdin.once("end", shutdown);
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
  try {
    await service.server.connect(new StdioServerTransport());
    return service;
  } catch (error) {
    cleanup();
    await service.close();
    throw error;
  }
}

if (isEntrypoint(import.meta.url)) {
  startOpsMcpServer().catch(() => {
    process.stderr.write("OpsPilot MCP: não foi possível iniciar o servidor. Confira OPSPILOT_DB.\n");
    process.exitCode = 1;
  });
}
