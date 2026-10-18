import { z, type ZodType } from "zod";
import { taskSchema, type Task, type TaskFilter } from "../domain/task.js";

const errorSchema = z.strictObject({ error: z.strictObject({
  code: z.string().min(1), message: z.string().min(1),
  details: z.array(z.strictObject({ field: z.string(), message: z.string() })).optional(),
}) });

export class TaskClientError extends Error {
  constructor(readonly code: string, message: string) { super(message); this.name = "TaskClientError"; }
}

export class TaskClient {
  constructor(private readonly baseUrl: string, private readonly timeoutMs = 5000) {}

  private async exchange(path: string, method: string, expected: number, body?: unknown): Promise<unknown> {
    let response: Response;
    let text: string;
    try {
      response = await fetch(this.baseUrl + path, {
        method, redirect: "error", signal: AbortSignal.timeout(this.timeoutMs),
        headers: body === undefined ? {} : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      text = await response.text();
    } catch {
      throw new TaskClientError("COMMUNICATION_ERROR", "Não foi possível comunicar com o servidor. Verifique se ele está em execução.");
    }
    if (response.status === 204 && expected === 204) return undefined;
    if (!/^application\/json(?:;|$)/i.test(response.headers.get("content-type") ?? "")) this.invalidResponse();
    let data: unknown;
    try { data = JSON.parse(text); } catch { this.invalidResponse(); }
    if (!response.ok) {
      const parsed = errorSchema.safeParse(data);
      if (!parsed.success) this.invalidResponse();
      throw new TaskClientError(parsed.data.error.code, parsed.data.error.message);
    }
    if (response.status !== expected) this.invalidResponse();
    return data;
  }

  private invalidResponse(): never {
    throw new TaskClientError("INVALID_RESPONSE", "O servidor retornou uma resposta inválida.");
  }

  private parse<T>(schema: ZodType<T>, data: unknown): T {
    const result = schema.safeParse(data);
    if (!result.success) this.invalidResponse();
    return result.data;
  }

  async create(title: string): Promise<Task> {
    return this.parse(taskSchema, await this.exchange("/tasks", "POST", 201, { title }));
  }
  async list(filter: TaskFilter): Promise<Task[]> {
    return this.parse(z.array(taskSchema), await this.exchange(`/tasks?filter=${encodeURIComponent(filter)}`, "GET", 200));
  }
  async complete(id: string): Promise<Task> {
    return this.parse(taskSchema, await this.exchange(`/tasks/${encodeURIComponent(id)}/complete`, "PATCH", 200));
  }
  async remove(id: string): Promise<void> {
    await this.exchange(`/tasks/${encodeURIComponent(id)}`, "DELETE", 204);
  }
}
