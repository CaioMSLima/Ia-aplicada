import type { IncomingMessage, ServerResponse } from "node:http";
import { ValidationError } from "../domain/errors.js";
import { createTaskInputSchema, listTasksInputSchema, taskIdInputSchema } from "../domain/task.js";
import { validate } from "../domain/validate.js";
import type { TaskService } from "../service/task-service.js";
import { readJson } from "./body.js";
import { HttpError } from "./errors.js";

export function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function query(url: URL, allowFilter: boolean): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of url.searchParams) {
    if (!allowFilter || key !== "filter" || Object.hasOwn(result, key)) {
      throw new ValidationError([{ field: key, message: "Parâmetro desconhecido ou repetido." }]);
    }
    result[key] = value;
  }
  return result;
}

export async function taskRoutes(req: IncomingMessage, res: ServerResponse, service: TaskService): Promise<void> {
  let url: URL;
  try { url = new URL(req.url ?? "/", "http://localhost"); }
  catch { throw new HttpError(400, "INVALID_URL", "URL inválida."); }
  const collection = url.pathname === "/tasks";
  const completion = /^\/tasks\/([^/]+)\/complete$/.exec(url.pathname);
  const item = /^\/tasks\/([^/]+)$/.exec(url.pathname);
  const allowed = collection ? ["GET", "POST"] : completion ? ["PATCH"] : item ? ["DELETE"] : [];
  if (!allowed.length) throw new HttpError(404, "ROUTE_NOT_FOUND", "Rota não encontrada.");
  if (!allowed.includes(req.method ?? "")) {
    throw new HttpError(405, "METHOD_NOT_ALLOWED", "Método não permitido.", { Allow: allowed.join(", ") });
  }
  const params = query(url, collection && req.method === "GET");
  if (collection && req.method === "POST") {
    const input = validate(createTaskInputSchema, await readJson(req));
    json(res, 201, (await service.create(input)));
    return;
  }
  if (req.headers["transfer-encoding"] || Number(req.headers["content-length"] ?? 0) > 0) {
    throw new HttpError(400, "UNEXPECTED_BODY", "Esta operação não aceita corpo.");
  }
  if (collection) {
    json(res, 200, (await service.list(validate(listTasksInputSchema, params))));
    return;
  }
  let id: string;
  try { id = decodeURIComponent((completion ?? item)![1]!); }
  catch { throw new HttpError(400, "INVALID_ID", "Identificador inválido."); }
  validate(taskIdInputSchema, { id });
  if (completion) json(res, 200, (await service.complete(id)));
  else { (await service.remove(id)); res.writeHead(204); res.end(); }
}
