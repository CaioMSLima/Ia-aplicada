import { StorageError, TaskNotFoundError, ValidationError } from "./domain/errors.js";
import { isEntrypoint } from "./entrypoint.js";
import { parseArguments } from "./cli/arguments.js";
import { randomUUID } from "node:crypto";
import { TaskService } from "./service/task-service.js";
import { JsonTaskStore } from "./store/json-task-store.js";

export async function runCli(args: string[]): Promise<number> {
  try {
    const input = parseArguments(args);
    const service = new TaskService(new JsonTaskStore(input.dataFile), randomUUID);
    let result: unknown;
    switch (input.command) {
      case "create": result = await service.create({ title: input.title }); break;
      case "list": result = await service.list({ filter: input.filter }); break;
      case "complete": result = await service.complete(input.id); break;
      case "remove": await service.remove(input.id); result = { id: input.id, removed: true }; break;
    }
    process.stdout.write(JSON.stringify(result) + "\n");
    return 0;
  } catch (error) {
    const detail = error instanceof ValidationError
      ? { code: error.code, message: error.message, details: error.details }
      : error instanceof StorageError || error instanceof TaskNotFoundError
        ? { code: error.code, message: error.message }
        : { code: "INTERNAL_ERROR", message: "Erro interno da CLI." };
    process.stderr.write(JSON.stringify({ error: detail }) + "\n");
    return error instanceof ValidationError ? 2 : 1;
  }
}

if (isEntrypoint(import.meta.url)) {
  void runCli(process.argv.slice(2)).then((code) => { process.exitCode = code; });
}
