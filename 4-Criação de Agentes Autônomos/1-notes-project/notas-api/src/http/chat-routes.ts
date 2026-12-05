import type { IncomingMessage, ServerResponse } from "node:http";
import type { ChatHandler } from "../service/chat-contracts.js";
import type { RequestObservationService } from "../service/request-observation.js";
import { readJson } from "./body.js";
import { HttpError, toHttpError } from "./errors.js";
import { json } from "./task-routes.js";

function waitForAbort<T>(operation:()=>T|Promise<T>,signal:AbortSignal):Promise<T>{
  return new Promise((resolve,reject)=>{
    const abort=()=>{cleanup();reject(signal.reason);};
    const cleanup=()=>signal.removeEventListener("abort",abort);
    if(signal.aborted){abort();return;}
    signal.addEventListener("abort",abort,{once:true});
    Promise.resolve().then(()=>{signal.throwIfAborted();return operation();}).then(v=>{cleanup();if(signal.aborted)reject(signal.reason);else resolve(v);},e=>{cleanup();reject(e);});
  });
}
export async function chatRoutes(req:IncomingMessage,res:ServerResponse,chat:ChatHandler,shutdown:AbortSignal,observations:RequestObservationService):Promise<void>{
  const handle=observations.begin();
  res.setHeader("X-Request-id",handle.requestId);
  const controller=new AbortController();
  const onClose=()=>{if(!res.writableEnded)controller.abort();};
  res.once("close",onClose);
  const signal=AbortSignal.any([shutdown,controller.signal]);
  let chatInvoked=false;
  let status=200,body:unknown,headers:Record<string,string>={},code:string|undefined;
  try{
    try{
      if(req.method!=="POST")throw new HttpError(405,"METHOD_NOT_ALLOWED","Use POST para enviar uma mensagem.",{Allow:"POST"});
      if(new URL(req.url??"/chat","http://localhost").search)throw new HttpError(400,"INVALID_QUERY","Esta operação não aceita parâmetros na URL.");
      const input=await waitForAbort(()=>readJson(req,{allowRawCurlJson:true}),signal);
      if(typeof input==="object"&&input!==null&&"approvalMode" in input)handle.useV2();
      body=await waitForAbort(()=>{chatInvoked=true;return chat.respond(input,{signal,observation:handle.port,requestId:handle.requestId});},signal);
      if(typeof body==="object"&&body!==null&&"approval" in body){status=202;res.setHeader("Cache-Control","no-store");}
    }catch(error){
      req.resume();const response=toHttpError(error);status=response.status;body=response.body;headers=response.headers;code=response.body.error.code;
    }
    if(!chatInvoked)handle.port.usage.trust();
    const cancelled=signal.aborted||res.destroyed;
    try{handle.finalize({status:cancelled?null:status,cancelled,errorCode:code});}
    catch(error){const response=toHttpError(error);status=response.status;body=response.body;}
    if(cancelled||res.destroyed||res.writableEnded)return;
    for(const [name,value]of Object.entries(headers))res.setHeader(name,value);
    json(res,status,{...(body as Record<string,unknown>),requestId:handle.requestId});
  }finally{res.off("close",onClose);}
}
