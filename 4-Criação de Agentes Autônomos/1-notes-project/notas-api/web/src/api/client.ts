import { z } from "zod";
import { apiBaseSchema } from "../settings";
import { chat200Schema,chat202Schema,approvalResponseSchema,type Approval } from "./contracts";
import { normalizeTrace } from "./trace";
export class ApiError extends Error {
 constructor(message:string,readonly requestId?:string,readonly uncertain=false,readonly status?:number){super(message);}
}
export function endpoint(base:string,path:string):string {
 if(path.startsWith("/")||path.includes("://")||path.includes(".."))throw Error("Caminho da API inválido.");
 return new URL(path,apiBaseSchema.parse(base)).href;
}
export class ApiClient {
 constructor(readonly base:string,private readonly fetcher:typeof fetch=(...args)=>fetch(...args)){}
 private async request(path:string,init:RequestInit) {
  let response:Response;
  try {response=await this.fetcher(endpoint(this.base,path),{...init,credentials:"omit",signal:AbortSignal.any([...(init.signal?[init.signal]:[]),AbortSignal.timeout(190_000)])});}
  catch {throw new ApiError("Sem resposta da API. Verifique a URL e a conexão; rede, CORS ou conteúdo misto podem impedir o acesso. O resultado pode ser desconhecido.",undefined,true);}
  let body:unknown;
  try {body=await response.json();} catch {
   const message=response.status===404
    ? "Rota da API não encontrada (HTTP 404). Confira a URL da API na engrenagem. Em desenvolvimento, 5173 serve a interface; a API normalmente usa http://127.0.0.1:3000/."
    : response.ok ? "A API retornou JSON inválido. Confira se a URL na engrenagem aponta para o servidor da API."
    : "A API retornou HTTP "+response.status+" sem uma resposta JSON válida. Confira a URL e o servidor da API.";
   throw new ApiError(message,response.headers.get("x-request-id")??undefined,response.ok||response.status>=500,response.status);
  }
  const metadata=z.object({requestId:z.string().optional()}).safeParse(body);
  const requestId=metadata.success?metadata.data.requestId:response.headers.get("x-request-id")??undefined;
  if(!response.ok) {
   const error=z.object({error:z.object({message:z.string(),code:z.string()})}).safeParse(body);
   throw new ApiError(error.success?error.data.error.message:"A operação não foi concluída.",requestId,response.status>=500,response.status);
  }
  return {response,body,requestId};
 }
 async chat(body:unknown,signal?:AbortSignal) {
  const {response,body:raw,requestId}=await this.request("chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal});
  const parsed=response.status===200?chat200Schema.safeParse(raw):response.status===202?chat202Schema.safeParse(raw):undefined;
  if(!parsed?.success)throw new ApiError("Resposta incompatível da API. Nenhuma decisão foi habilitada.",requestId,true,response.status);
  const header=response.headers.get("x-request-id");
  if(header&&header!==parsed.data.requestId)throw new ApiError("Correlação de request inválida.",requestId,true);
  let trace;try {trace=parsed.data.trace===undefined?undefined:normalizeTrace(parsed.data.trace);}catch{throw new ApiError("Trace inválido recebido da API.",requestId,true);}
  return {body:parsed.data,trace};
 }
 async trace(id:string,signal?:AbortSignal) {
  const {body}=await this.request("requests/"+z.uuid().parse(id),{signal});
  const snapshot=z.object({request:z.object({requestId:z.literal(id),schemaVersion:z.union([z.literal(1),z.literal(2),z.literal(3)])}),trace:z.array(z.unknown())}).parse(body);
  return normalizeTrace(snapshot.trace,true);
 }
 async approval(id:string,token:string,decision?:"approve"|"deny",signal?:AbortSignal):Promise<Approval> {
  const {body}=await this.request("approvals/"+z.uuid().parse(id)+(decision?"/decision":""),{method:decision?"POST":"GET",headers:{Authorization:"Bearer "+token,...(decision?{"Content-Type":"application/json"}:{})},...(decision?{body:JSON.stringify({decision})}:{}),signal});
  const result=approvalResponseSchema.parse(body).approval;if(result.id!==id)throw new ApiError("Proposta incompatível.",undefined,true);
  return result;
 }
}
