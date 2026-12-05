import type { IncomingMessage,ServerResponse } from "node:http";
import type { RequestObservationService } from "../service/request-observation.js";
import { HttpError } from "./errors.js";
import { json } from "./task-routes.js";
export function requestRoutes(req:IncomingMessage,res:ServerResponse,service:RequestObservationService,url:URL):void{
  if(req.method!=="GET")throw new HttpError(405,"METHOD_NOT_ALLOWED","Use GET para consultar uma requisição.",{Allow:"GET"});
  if(url.search)throw new HttpError(400,"INVALID_QUERY","Esta operação não aceita parâmetros na URL.");
  json(res,200,service.find(url.pathname.slice("/requests/".length)));
}
