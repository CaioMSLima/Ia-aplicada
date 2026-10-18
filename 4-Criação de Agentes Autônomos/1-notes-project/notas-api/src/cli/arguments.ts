import { z } from "zod";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ValidationError } from "../domain/errors.js";
import { createTaskInputSchema, listTasksInputSchema, taskIdInputSchema, type TaskFilter } from "../domain/task.js";
import { validate } from "../domain/validate.js";

export const defaultDataFile = fileURLToPath(new URL("../../data/cli-tasks.json", import.meta.url));
const dataFileSchema = z.string().refine(value => value.trim().length > 0 && !value.includes("\0"), "Informe um caminho de arquivo válido.");

export type CliCommand = { dataFile: string } & (
  { command: "create"; title: string } |
  { command: "list"; filter: TaskFilter } |
  { command: "complete" | "remove"; id: string }
);

function invalid(field: string, message: string): never {
  throw new ValidationError([{ field, message }]);
}

export function parseArguments(args: string[]): CliCommand {
  const options = new Map<string, string>();
  const positionals: string[] = [];
  for (let index = 0; index < args.length; index++) {
    const token = args[index]!;
    if (!token.startsWith("-")) { positionals.push(token); continue; }
    if (token === "--base-url") invalid(token, "A CLI agora é local. Use --data-file para selecionar um arquivo JSON.");
    if (!["--title", "--filter", "--data-file"].includes(token)) invalid(token, "Opção desconhecida.");
    if (options.has(token)) invalid(token, "Opção repetida.");
    const value = args[++index];
    if (value === undefined || value.startsWith("--")) invalid(token, "Informe o valor da opção.");
    options.set(token, value);
  }
  const command = positionals[0];
  if (!["create", "list", "complete", "remove"].includes(command ?? "")) {
    invalid("command", "Use create, list, complete ou remove.");
  }
  const allowed = new Set(["--data-file", ...(command === "create" ? ["--title"] : command === "list" ? ["--filter"] : [])]);
  for (const option of options.keys()) if (!allowed.has(option)) invalid(option, "Opção não aceita por este comando.");
  const expected = command === "complete" || command === "remove" ? 2 : 1;
  if (positionals.length !== expected) invalid("args", "Quantidade de argumentos inválida.");
  const dataFile = resolve(validate(dataFileSchema, options.get("--data-file") ?? defaultDataFile));
  if (command === "create") {
    const { title } = validate(createTaskInputSchema, { title: options.get("--title") });
    return { command, dataFile, title };
  }
  if (command === "list") {
    const { filter } = validate(listTasksInputSchema, { filter: options.get("--filter") });
    return { command, dataFile, filter };
  }
  const { id } = validate(taskIdInputSchema, { id: positionals[1] });
  return { command: command as "complete" | "remove", dataFile, id };
}
