import { createOpsApplication, type OpsApplicationOptions } from "./ops-application.js";
import { isEntrypoint } from "./entrypoint.js";
import { ValidationError } from "./domain/errors.js";
import { IncidentNotFoundError, OpsStorageError } from "./domain/incident.js";
import { ServiceNotFoundError } from "./domain/ops.js";

export async function runOpsCommand(args: string[], options: OpsApplicationOptions = {}): Promise<unknown> {
  const [name, json = "{}"] = args;
  // Validar comando e JSON antes de abrir/criar o banco.
  const names = ["list_services", "list_alerts", "list_incidents", "consultar_runbook", "open_incident", "resolve_incident", "check_provider_status"];
  if (!name || !names.includes(name) || args.length > 2) {
    throw new ValidationError([{ field: "command", message: "Informe uma tool e, opcionalmente, seu objeto JSON." }]);
  }
  let input: unknown;
  try { input = JSON.parse(json); }
  catch { throw new ValidationError([{ field: "input", message: "JSON inválido." }]); }
  const app = createOpsApplication(options);
  try { return await app.tools[name as keyof typeof app.tools].execute(input); }
  finally { app.close(); }
}

if (isEntrypoint(import.meta.url)) {
  try { process.stdout.write(JSON.stringify(await runOpsCommand(process.argv.slice(2))) + "\n"); }
  catch (error) {
    const known = error instanceof ValidationError || error instanceof IncidentNotFoundError
      || error instanceof ServiceNotFoundError || error instanceof OpsStorageError;
    process.stderr.write(JSON.stringify({ code: known ? error.code : "INTERNAL_ERROR",
      message: known ? error.message : "Não foi possível executar a operação." }) + "\n");
    process.exitCode = error instanceof ValidationError ? 2 : 1;
  }
}
