import type { IncomingMessage, ServerResponse } from "node:http";
import type { ApprovalService } from "../service/approval-service.js";
import { HttpError } from "./errors.js";
import { readJson } from "./body.js";
import { json } from "./task-routes.js";

export async function approvalRoutes(req:IncomingMessage,res:ServerResponse,service:ApprovalService,url:URL):Promise<void>{
  res.setHeader("Cache-Control","no-store");
  if(url.search)throw new HttpError(400,"INVALID_QUERY","Esta operação não aceita parâmetros na URL.");
  const match=url.pathname.match(/^\/approvals\/([^/]+)(\/decision)?$/);
  if(!match)throw new HttpError(404,"NOT_FOUND","Rota não encontrada.");
  const method=match[2]?"POST":"GET";
  if(req.method!==method)throw new HttpError(405,"METHOD_NOT_ALLOWED","Método não permitido.",{Allow:method});
  const token=req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
  if(!token)throw new HttpError(401,"APPROVAL_TOKEN_REQUIRED","Informe a autorização da proposta.");
  const body=method==="GET"?service.find(match[1],token):service.decide(match[1],token,await readJson(req));
  json(res,200,body);
}
