import { ApprovalService } from "./service/approval-service.js";
import { SqliteOpsStore } from "./store/sqlite-ops-stores.js";
import { parseCorsOrigins } from "./http/cors.js";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ValidationError } from "./domain/errors.js";
import { validate } from "./domain/validate.js";
import { isEntrypoint } from "./entrypoint.js";
import { createTaskServer, closeServer } from "./http/server.js";
import { TaskService } from "./service/task-service.js";
import { InMemoryTaskStore } from "./store/in-memory-task-store.js";
import { createOpsApplication } from "./ops-application.js";
import type { ChatApplicationOptions } from "./chat-application.js";
import { ConversationStorageError } from "./domain/conversation.js";
import { MemoryStorageError } from "./domain/memory.js";
import { OpsStorageError } from "./domain/incident.js";
import { ChatConfigurationError } from "./domain/llm.js";
import type { ChatEnvironment } from "./llm/config.js";
import { resolveChatConfig } from "./llm/config.js";
import { resolveContextBudgets } from "./context/context-budget.js";
import { SqliteRequestStore } from "./store/sqlite-request-store.js";
import type { RequestStore } from "./store/request-store.js";
import { JsonLogger, type MetadataLogger } from "./obs/logger.js";
import { RequestObservationService, type ObservationOptions } from "./service/request-observation.js";
import { RequestStatusService } from "./service/request-status.js";
import { RequestStorageError } from "./domain/request-observation.js";

const portSchema = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(0).max(65535));

export function parseServerPort(args: string[]): number {
  if (args.length === 0) return 3000;
  if (args.length !== 2 || args[0] !== "--port") {
    throw new ValidationError([{ field: "args", message: "Uso: npm run dev -- [--port 3000]" }]);
  }
  return validate(portSchema, args[1]);
}

export async function readSecret(prompt: string, input = process.stdin, output = process.stdout): Promise<string> {
  if (!input.isTTY || typeof input.setRawMode !== "function") throw new ChatConfigurationError("OPENROUTER_API_KEY");
  output.write(prompt);
  input.setRawMode(true); input.resume(); input.setEncoding("utf8");
  return new Promise((resolve, reject) => {
    let value = "";
    const cleanup = () => { input.off("data", onData); input.setRawMode(false); input.pause(); output.write("\n"); };
    const onData = (chunk: string | Buffer) => {
      const text = String(chunk);
      for (const char of text) {
        if (char === "\r" || char === "\n") { cleanup(); resolve(value.trim()); return; }
        if (char === "\u0003") { cleanup(); reject(new Error("Entrada cancelada.")); return; }
        if (char === "\b" || char === "\u007f") value = value.slice(0, -1);
        else if (char >= " ") value += char;
      }
    };
    input.on("data", onData);
  });
}

export async function prepareStartupEnvironment(env: NodeJS.ProcessEnv = process.env): Promise<ChatEnvironment> {
  const contextEnvironment = {
    ...(env.CONTEXT_BUDGET_SUMMARY === undefined ? {} : { CONTEXT_BUDGET_SUMMARY: env.CONTEXT_BUDGET_SUMMARY }),
    ...(env.CONTEXT_BUDGET_HISTORY === undefined ? {} : { CONTEXT_BUDGET_HISTORY: env.CONTEXT_BUDGET_HISTORY }),
    ...(env.CONTEXT_BUDGET_MEMORIES === undefined ? {} : { CONTEXT_BUDGET_MEMORIES: env.CONTEXT_BUDGET_MEMORIES }),
  };
  resolveContextBudgets(contextEnvironment);
  if (env.CHAT_MODE === "local") return { ...contextEnvironment, CHAT_MODE: "local", ...(env.SUMMARIZATION_ENABLED === undefined ? {} : { SUMMARIZATION_ENABLED: env.SUMMARIZATION_ENABLED }) };
  const apiKey = env.OPENROUTER_API_KEY?.trim() || await readSecret("OpenRouter API Key: ");
  if (!apiKey) throw new ChatConfigurationError("OPENROUTER_API_KEY");
  const environment = { ...contextEnvironment, ...(env.SUMMARIZATION_ENABLED === undefined ? {} : { SUMMARIZATION_ENABLED: env.SUMMARIZATION_ENABLED }), CHAT_MODE: "llm", OPENROUTER_API_KEY: apiKey, OPENROUTER_MODEL: env.OPENROUTER_MODEL?.trim() || "openrouter/free",
    ...(env.OPENROUTER_MODEL_FALLBACK === undefined ? {} : { OPENROUTER_MODEL_FALLBACK: env.OPENROUTER_MODEL_FALLBACK }) };
  resolveChatConfig(environment);
  return environment;
}

export function startupErrorMessage(error: unknown): string {
  const chain: unknown[] = [];
  for (let current = error, depth = 0; current && depth < 5; depth++) {
    chain.push(current);
    current = typeof current === "object" && current !== null && "cause" in current ? current.cause : undefined;
  }
  const code = chain.find(item => typeof item === "object" && item !== null && "code" in item
    && typeof item.code === "string") as { code?: string } | undefined;
  const readonly = chain.some(item => item instanceof Error && /readonly database/i.test(item.message));
  if (code?.code === "EADDRINUSE") return "A porta 3000 já está em uso. Encerre o servidor anterior ou use: npm run dev -- --port 3001";
  if (readonly) return "O banco SQLite está somente para leitura. Verifique a pasta data e se outro processo está usando o arquivo.";
  if (error instanceof ValidationError || error instanceof OpsStorageError || error instanceof ConversationStorageError
    || error instanceof MemoryStorageError || error instanceof ChatConfigurationError || error instanceof RequestStorageError) return error.message;
  return "Não foi possível iniciar o servidor.";
}

export async function startApplication(port: number, options: Omit<ChatApplicationOptions, "path"> & { opsPath?: string; requestStore?:RequestStore; logger?:MetadataLogger; observationOptions?:ObservationOptions; corsOrigins?:string[] } = {}) {
  // Invalid CLI arguments should fail before loading graph/model adapters.
  const {createChatApplication,preflightChatApplication}=await import("./chat-application.js");
  preflightChatApplication(options);
  const contextBudgets = resolveContextBudgets(options.environment ?? process.env, options.contextBudgets);
  const service = new TaskService(new InMemoryTaskStore(), randomUUID);
  const path = options.opsPath ?? process.env.OPSPILOT_DB ?? "./data/opspilot.db";
  const corsOrigins=options.corsOrigins ?? parseCorsOrigins(process.env.OPSPILOT_CORS_ORIGINS);
  const ops = createOpsApplication({ path, approvals: true });
  const approvals=options.approvals ?? (ops.store instanceof SqliteOpsStore ? new ApprovalService(ops.store) : undefined);
  let chatApp: ReturnType<typeof createChatApplication> | undefined;
  let requestStore:RequestStore|undefined;
  let logger:MetadataLogger|undefined;
  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    try { chatApp?.close(); } finally {try{if(!options.requestStore)requestStore?.close();}finally{ops.close();if(!options.logger&&logger instanceof JsonLogger)await logger.close();}}
  };
  try {
    chatApp = createChatApplication(ops.tools, { ...options, approvals, contextBudgets, path });
    requestStore=options.requestStore??new SqliteRequestStore(path);
    logger=options.logger??new JsonLogger();
    const observations=new RequestObservationService(requestStore,logger,options.observationOptions);
    const server = createTaskServer(service, chatApp.chat,observations,close,new RequestStatusService(requestStore),{approvals,corsOrigins});
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, "127.0.0.1", () => { server.off("error", reject); resolve(); });
    });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Endereço de escuta indisponível.");
    return { server, port: address.port };
  } catch (error) { await close(); throw error; }
}

export async function main(args: string[]): Promise<void> {
  const portArg = parseServerPort(args);
  const environment = await prepareStartupEnvironment();
  const { server, port } = await startApplication(portArg, { environment });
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
    const message = startupErrorMessage(error);
    process.stderr.write(message + "\n");
    process.exitCode = error instanceof ValidationError ? 2 : 1;
  });
}
