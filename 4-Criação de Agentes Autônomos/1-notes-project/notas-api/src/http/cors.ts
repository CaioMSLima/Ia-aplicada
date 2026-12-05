import { z } from "zod";
import type { IncomingMessage, ServerResponse } from "node:http";
import { HttpError } from "./errors.js";
const originsSchema=z.array(z.string().refine(value=>{
  try { const u=new URL(value); return ["http:","https:"].includes(u.protocol) && value===u.origin && !u.username && !u.password; } catch { return false; }
}));
export function parseCorsOrigins(raw: string | undefined): string[] {
  try { return [...new Set(originsSchema.parse(raw===undefined?[]:JSON.parse(raw)))]; }
  catch { throw new Error("Configuração inválida: OPSPILOT_CORS_ORIGINS."); }
}
function methods(path: string): string[] | undefined {
  if(path==="/chat")return ["POST"];
  if(path==="/status"||/^\/requests\/[^/]+$/.test(path)||/^\/approvals\/[^/]+$/.test(path))return ["GET"];
  if(/^\/approvals\/[^/]+\/decision$/.test(path))return ["POST"];
  return undefined;
}
/** Returns true only after completing a preflight, before any business side effect. */
export function cors(req: IncomingMessage,res: ServerResponse,path: string,allowed: readonly string[]): boolean {
  const origin=req.headers.origin;
  const vary=String(res.getHeader("Vary")??"").split(",").map(x=>x.trim()).filter(Boolean);
  if(!vary.some(x=>x.toLowerCase()==="origin"))vary.push("Origin");
  res.setHeader("Vary",vary.join(", "));
  if(origin) {
    if(origin !== "http://"+req.headers.host && !allowed.includes(origin))throw new HttpError(403,"CORS_ORIGIN_DENIED","Origem não permitida.");
    res.setHeader("Access-Control-Allow-Origin",origin);
    res.setHeader("Access-Control-Expose-Headers","X-Request-id");
  }
  if(req.method!=="OPTIONS")return false;
  const permitted=methods(path);
  if(!permitted)throw new HttpError(404,"NOT_FOUND","Rota não encontrada.");
  if(!origin)throw new HttpError(403,"CORS_ORIGIN_DENIED","Origem não permitida.");
  const requested=req.headers["access-control-request-method"];
  if(typeof requested!=="string"||!permitted.includes(requested))throw new HttpError(405,"METHOD_NOT_ALLOWED","Método não permitido.",{Allow:permitted.join(", ")});
  const headers=String(req.headers["access-control-request-headers"]??"").toLowerCase().split(",").map(x=>x.trim()).filter(Boolean);
  if(headers.some(h=>!["content-type","authorization"].includes(h)))throw new HttpError(403,"CORS_HEADERS_DENIED","Cabeçalhos não permitidos.");
  res.setHeader("Access-Control-Allow-Methods",[...permitted,"OPTIONS"].join(", "));
  res.setHeader("Access-Control-Allow-Headers","Content-Type, Authorization");
  res.writeHead(204);res.end();return true;
}
