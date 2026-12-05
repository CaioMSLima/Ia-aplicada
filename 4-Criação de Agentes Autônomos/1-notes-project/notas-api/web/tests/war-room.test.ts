import test from "node:test";
import assert from "node:assert/strict";
import { readSettings,saveSettings,apiBaseSchema,userForApi } from "../src/settings.ts";
import { ApiClient,ApiError,endpoint } from "../src/api/client.ts";
import { roomReducer,initialRoom } from "../src/state/war-room.ts";
import { normalizeTrace } from "../src/api/trace.ts";
import { messageSchema } from "../src/api/contracts.ts";
test("URLs preserve API prefix independently of frontend base and reject unsafe forms",()=>{
 assert.equal(endpoint("https://api.test/gateway","chat"),"https://api.test/gateway/chat");
 for(const url of ["javascript:alert(1)","/relative","https://user:password@api.test","https://api.test/?a=1","https://api.test/#trace"])assert.equal(apiBaseSchema.safeParse(url).success,false);
 assert.throws(()=>endpoint("https://api.test/","https://evil.test"));assert.throws(()=>endpoint("https://api.test/","/chat"));
});
test("preferences survive failures and never persist conversation/capability",()=>{
 const memory=new Map<string,string>();const storage={getItem:(k:string)=>memory.get(k)??null,setItem:(k:string,v:string)=>{memory.set(k,v);}};
 const settings={version:1 as const,apiBase:"https://api.test/",theme:"dark" as const};
 assert.equal(saveSettings(storage,settings),undefined);assert.deepEqual(readSettings(storage,"http://localhost").settings,settings);
 assert.equal(userForApi(storage,settings.apiBase),userForApi(storage,settings.apiBase));assert.notEqual(userForApi(storage,"https://other.test/"),userForApi(storage,settings.apiBase));
 const failed={getItem(){throw Error();},setItem(){throw Error();}};
 assert.ok(readSettings(failed,"http://localhost").warning);assert.ok(saveSettings(failed,settings));assert.equal(userForApi(failed,"https://a.test/"),userForApi(failed,"https://a.test/"));
 assert.ok(!JSON.stringify([...memory.entries()]).includes("approvalToken"));
});
test("generation discards stale responses and prevents two sends",()=>{
 const turn={id:"one",message:"oi",apiBase:"https://api.test/",state:"sending" as const};
 const sent=roomReducer(initialRoom,{type:"send",generation:0,turn});
 assert.equal(roomReducer(sent,{type:"send",generation:0,turn:{...turn,id:"two"}}).turns.length,1);
 const reset=roomReducer(sent,{type:"reset"});
 assert.deepEqual(roomReducer(reset,{type:"update",generation:0,id:"one",patch:{answer:"late"},conversationId:"old"}),reset);
});
test("message boundaries are validated before requests",()=>{
 for(const text of [""," ","x".repeat(2001),"x\0y"])assert.equal(messageSchema.safeParse(text).success,false);
 assert.equal(messageSchema.parse(" oi "),"oi");
});
test("client never retries POST and rejects 202 without proposal",async()=>{
 let calls=0;const client=new ApiClient("https://api.test/",async()=>{calls++;throw Error("offline");});
 await assert.rejects(()=>client.chat({}),e=>e instanceof ApiError&&e.uncertain);assert.equal(calls,1);
 const malformed=new ApiClient("https://api.test/",async()=>Response.json({answer:"pendente"},{status:202}));
 await assert.rejects(()=>malformed.chat({}),/incompatível/);
});
test("HTML errors retain HTTP status and explain the API destination without hiding JSON domain errors",async()=>{
 for(const status of [404,502]){
  const client=new ApiClient("http://127.0.0.1:5173/",async()=>new Response("<html>Not found</html>",{status,headers:{"Content-Type":"text/html"}}));
  await assert.rejects(()=>client.chat({}),e=>{
   assert.ok(e instanceof ApiError);assert.equal(e.status,status);assert.equal(e.uncertain,status>=500);
   assert.match(e.message,/HTTP/);assert.match(e.message,/API/);
   if(status===404){assert.match(e.message,/engrenagem/);assert.match(e.message,/3000/);}
   return true;
  });
 }
 const invalidSuccess=new ApiClient("http://api.test/",async()=>new Response("<html>Frontend</html>",{status:200}));
 await assert.rejects(()=>invalidSuccess.chat({}),e=>e instanceof ApiError&&e.status===200&&e.uncertain&&e.message.includes("JSON inválido"));
 const domain=new ApiClient("http://api.test/",async()=>Response.json({error:{code:"CONVERSATION_NOT_FOUND",message:"Conversa não encontrada."}},{status:404}));
 await assert.rejects(()=>domain.chat({}),e=>e instanceof ApiError&&e.message==="Conversa não encontrada."&&e.status===404);
});
test("inline and persisted traces normalize separately, preserve null/redaction and reject known malformed",()=>{
 const inline=normalizeTrace([{type:"action",node:"react",callId:"call",tool:"list_services"},{type:"observation",node:"ferramentas",callId:"call",tool:"list_services",status:"success"}]);
 assert.equal(inline[0].fields.callId,inline[1].fields.callId);
 const saved=normalizeTrace([{seq:1,occurredAt:"2026-11-05T12:00:00.000Z",type:"answer",node:"local",payload:{content:null},redacted:true,redactionReason:"policy"}],true);
 assert.equal(saved[0].fields.content,null);assert.equal(saved[0].redacted,true);
 assert.equal(normalizeTrace([{type:"future",node:"future"}])[0].type,"unsupported");
 assert.throws(()=>normalizeTrace([{type:"observation",node:"ferramentas",status:"invented"}]));
});
