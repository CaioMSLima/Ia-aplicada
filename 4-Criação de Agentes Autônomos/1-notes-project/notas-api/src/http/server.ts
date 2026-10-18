import { createServer, type Server } from "node:http";
import type { TaskService } from "../service/task-service.js";
import { toHttpError } from "./errors.js";
import { json, taskRoutes } from "./task-routes.js";

export function createTaskServer(service: TaskService): Server {
  return createServer({ requestTimeout: 10_000, headersTimeout: 10_000, keepAliveTimeout: 1_000 }, (req, res) => {
    // Um cliente pode desconectar enquanto a resposta de erro está sendo enviada.
    req.on("error", () => {});
    void taskRoutes(req, res, service).catch((error: unknown) => {
      req.resume();
      if (res.destroyed || res.headersSent) return;
      const response = toHttpError(error);
      for (const [name, value] of Object.entries(response.headers)) res.setHeader(name, value);
      json(res, response.status, response.body);
    });
  });
}

export function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
    server.closeAllConnections();
  });
}
