import { cors } from "./cors.js";
import { approvalRoutes } from "./approval-routes.js";
import type { ApprovalService } from "../service/approval-service.js";
import { createServer, type Server } from "node:http";
import type { TaskService } from "../service/task-service.js";
import { toHttpError } from "./errors.js";
import { json, taskRoutes } from "./task-routes.js";
import type { ChatHandler } from "../service/chat-contracts.js";
import { chatRoutes } from "./chat-routes.js";
import { HttpError } from "./errors.js";
import type { RequestObservationService } from "../service/request-observation.js";
import { requestRoutes } from "./request-routes.js";
import { statusRoutes } from "./status-routes.js";
import type { RequestStatusService } from "../service/request-status.js";

const activeTurns = new WeakMap<Server, Set<AbortController>>();
const drained = new WeakMap<Server,Promise<void>>();
const closing = new WeakMap<Server,Promise<void>>();

export function createTaskServer(service: TaskService, chat?: ChatHandler, observations?:RequestObservationService, onDrained?:()=>void|Promise<void>, status?:RequestStatusService, options: { approvals?:ApprovalService; corsOrigins?: readonly string[] } = {}): Server {
  if(chat&&!observations)throw new Error("O servidor de chat exige observabilidade explícita.");
  const turns = new Set<AbortController>();
  const pending=new Set<Promise<void>>();
  const server = createServer({ requestTimeout: 10_000, headersTimeout: 10_000, keepAliveTimeout: 1_000 }, (req, res) => {
    // Um cliente pode desconectar enquanto a resposta de erro está sendo enviada.
    req.on("error", () => {});
    const route = (async () => {
      let url: URL;
      try { url = new URL(req.url ?? "/", "http://localhost"); }
      catch { throw new HttpError(400, "INVALID_URL", "URL inválida."); }
      if(cors(req,res,url.pathname,options.corsOrigins??[]))return;
      if(options.approvals&&url.pathname.startsWith("/approvals/")) { await approvalRoutes(req,res,options.approvals,url); }
      else if (chat && url.pathname === "/chat") {
        const controller = new AbortController();
        turns.add(controller);
        try { await chatRoutes(req, res, chat, controller.signal,observations!); }
        finally { turns.delete(controller); }
      }
      else if(status&&url.pathname==="/status")statusRoutes(req,res,status,url);
      else if(observations&&url.pathname.startsWith("/requests/"))requestRoutes(req,res,observations,url);
      else await taskRoutes(req, res, service);
    })();
    const completion=route.catch((error: unknown) => {
      req.resume();
      if (res.destroyed || res.headersSent) return;
      const response = toHttpError(error);
      for (const [name, value] of Object.entries(response.headers)) res.setHeader(name, value);
      json(res, response.status, response.body);
    });
    pending.add(completion);void completion.then(()=>pending.delete(completion),()=>pending.delete(completion));
  });
  server.once("close",()=>{
    for(const turn of turns)turn.abort();
    const finish=Promise.allSettled([...pending]).then(()=>onDrained?.());
    drained.set(server,finish);void finish.catch(()=>{});
  });
  activeTurns.set(server, turns);
  return server;
}

export function closeServer(server: Server): Promise<void> {
  const previous=closing.get(server);if(previous)return previous;
  const result=(async()=>{
    for (const turn of activeTurns.get(server) ?? []) turn.abort();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error && (error as NodeJS.ErrnoException).code!=="ERR_SERVER_NOT_RUNNING" ? reject(error) : resolve());
      server.closeAllConnections();
    });
    await drained.get(server);
  })();
  closing.set(server,result);return result;
}
