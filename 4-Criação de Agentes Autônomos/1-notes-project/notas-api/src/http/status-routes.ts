import type { IncomingMessage, ServerResponse } from "node:http";
import { statusQuerySchema } from "../domain/request-status.js";
import type { RequestStatusService } from "../service/request-status.js";
import { HttpError } from "./errors.js";
import { json } from "./task-routes.js";
export function statusRoutes(req:IncomingMessage,res:ServerResponse,service:RequestStatusService,url:URL):void {
  res.setHeader("Cache-Control","no-store");
  if(req.method!=="GET")throw new HttpError(405,"METHOD_NOT_ALLOWED","Use GET para consultar o status.",{Allow:"GET"});
  const invalid=()=>new HttpError(400,"INVALID_QUERY","Use since como um inteiro de horas entre 1 e 720, sem parâmetros adicionais ou repetidos.");
  const query:Record<string,string>={};
  for(const [key,value]of url.searchParams){if(key!=="since"||Object.hasOwn(query,key))throw invalid();query[key]=value;}
  if(!statusQuerySchema.safeParse(query).success)throw invalid();
  json(res,200,service.query(query));
}
