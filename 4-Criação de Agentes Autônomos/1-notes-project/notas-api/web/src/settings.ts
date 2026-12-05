import { z } from "zod";
export const apiBaseSchema=z.string().trim().transform((raw,ctx)=>{
  try {
    const url=new URL(raw);
    if(!["http:","https:"].includes(url.protocol)||url.username||url.password||url.search||url.hash)throw Error();
    url.pathname=url.pathname.replace(/\/+$/,"")+"/";
    return url.href;
  } catch {ctx.addIssue({code:"custom",message:"Use uma URL HTTP(S) absoluta, sem credenciais, parâmetros ou fragmento."});return z.NEVER;}
});
export const settingsSchema=z.object({version:z.literal(1),apiBase:apiBaseSchema,theme:z.enum(["system","light","dark"])});
export type Settings=z.infer<typeof settingsSchema>;
export interface StoragePort { getItem(key:string):string|null; setItem(key:string,value:string):void }
export function readSettings(storage:StoragePort,origin:string):{settings:Settings;warning?:string} {
  const defaults:Settings={version:1,apiBase:apiBaseSchema.parse(origin),theme:"system"};
  try {const raw=storage.getItem("opspilot.settings.v1");if(!raw)return {settings:defaults};const r=settingsSchema.safeParse(JSON.parse(raw));if(!r.success)throw Error();return {settings:r.data};}
  catch {return {settings:defaults,warning:"Preferências indisponíveis. As alterações funcionarão apenas nesta sessão."};}
}
export function saveSettings(storage:StoragePort,settings:Settings):string|undefined {
  try {storage.setItem("opspilot.settings.v1",JSON.stringify(settingsSchema.parse(settings)));return undefined;}
  catch {return "Não foi possível salvar no navegador. Configuração aplicada apenas nesta sessão.";}
}
const fallbackUsers=new Map<string,string>();
export function userForApi(storage:StoragePort,base:string):string {
  const key="opspilot.user.v1:"+base;
  try {const existing=storage.getItem(key);if(existing&&z.uuid().safeParse(existing).success)return existing;
    const id=fallbackUsers.get(base)??crypto.randomUUID();storage.setItem(key,id);fallbackUsers.set(base,id);return id;
  } catch {let id=fallbackUsers.get(base);if(!id){id=crypto.randomUUID();fallbackUsers.set(base,id);}return id;}
}
