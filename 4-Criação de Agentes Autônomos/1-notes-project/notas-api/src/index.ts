import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ValidationError } from "./domain/errors.js";
import { validate } from "./domain/validate.js";
import { isEntrypoint } from "./entrypoint.js";
import { createTaskServer, closeServer } from "./http/server.js";
import { TaskService } from "./service/task-service.js";
import { InMemoryTaskStore } from "./store/in-memory-task-store.js";

const portSchema = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(0).max(65535));

export function parseServerPort(args: string[]): number {
  if (args.length === 0) return 3000;
  if (args.length !== 2 || args[0] !== "--port") {
    throw new ValidationError([{ field: "args", message: "Uso: npm run dev -- [--port 3000]" }]);
  }
  return validate(portSchema, args[1]);
}

export async function startApplication(port: number) {
  const service = new TaskService(new InMemoryTaskStore(), randomUUID);
  const server = createTaskServer(service);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => { server.off("error", reject); resolve(); });
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Endereço de escuta indisponível.");
  return { server, port: address.port };
}

export async function main(args: string[]): Promise<void> {
  const { server, port } = await startApplication(parseServerPort(args));
  let stopping = false;
  const shutdown = () => {
    if (stopping) return;
    stopping = true;
    void closeServer(server).catch(() => { process.exitCode = 1; }).finally(() => {
      process.off("SIGINT", shutdown);
      process.off("SIGTERM", shutdown);
      process.off("message", onMessage);
      process.off("disconnect", shutdown);
      if (process.connected) process.disconnect();
    });
  };
  const onMessage = (message: unknown) => { if (message === "shutdown") shutdown(); };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
  // IPC permite encerramento cooperativo também no Windows, sem depender de sinais POSIX.
  if (process.send) {
    process.on("message", onMessage);
    process.once("disconnect", shutdown);
    process.send({ event: "ready", port });
  }
  process.stdout.write(`Notas API em http://127.0.0.1:${port}\n`);
}

if (isEntrypoint(import.meta.url)) {
  void main(process.argv.slice(2)).catch((error: unknown) => {
    const message = error instanceof ValidationError ? error.message : "Não foi possível iniciar o servidor. Verifique a porta.";
    process.stderr.write(message + "\n");
    process.exitCode = error instanceof ValidationError ? 2 : 1;
  });
}
