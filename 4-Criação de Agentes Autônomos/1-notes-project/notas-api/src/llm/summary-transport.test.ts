import test from "node:test";
import assert from "node:assert/strict";
import { OpenRouterClient } from "./openrouter-client.js";
import { LlmProviderError } from "../domain/llm.js";
const request={name:"conversation_summary",schema:{type:"object"},messages:[{role:"user" as const,content:"data"}],maxOutputTokens:512};
function response(content:string,reason="stop",usage:unknown={prompt_tokens:123}){
 return new Response(JSON.stringify({choices:[{finish_reason:reason,message:{role:"assistant",content}}],usage}),{status:200});
}
test("saída detalhada expõe usage e limita transporte; contrato antigo mantém objeto cru",async()=>{
 const client=new OpenRouterClient({apiKey:"synthetic",model:"fake"},async(_url,init)=>{
  const body=JSON.parse(init.body as string);assert.equal(body.max_tokens,512);assert.equal(body.response_format.json_schema.strict,true);assert.equal(body.provider.require_parameters,true);
  return response('{"summary":"- Decisão."}');
 });
 const options={signal:new AbortController().signal};
 assert.deepEqual(await client.completeStructuredDetailed(request,options),{value:{summary:"- Decisão."},usage:{promptTokens:123}});
 assert.deepEqual(await client.completeStructured(request,options),{summary:"- Decisão."});
});
test("usage inválido é null e término length/JSON inválido são falha sem retry",async()=>{
 for(const usage of [null,{prompt_tokens:-1},{prompt_tokens:"12"}]){
  const client=new OpenRouterClient({apiKey:"synthetic",model:"fake"},async()=>response('{"summary":"ok"}',"stop",usage));
  assert.equal((await client.completeStructuredDetailed(request,{signal:new AbortController().signal})).usage.promptTokens,null);
 }
 for(const [content,reason]of [['{"summary":"truncated"}',"length"],["bad","stop"]]){
  let calls=0;const client=new OpenRouterClient({apiKey:"synthetic",model:"fake"},async()=>{calls++;return response(content,reason);});
  await assert.rejects(client.completeStructuredDetailed(request,{signal:new AbortController().signal}),LlmProviderError);assert.equal(calls,1);
 }
});
test("abort durante corpo e limite inválido não vazam payload nem iniciam novo fetch",async()=>{
 const controller=new AbortController();let calls=0;
 const client=new OpenRouterClient({apiKey:"synthetic",model:"fake"},async()=>{
  calls++;return {ok:true,async json(){controller.abort(new Error("stop"));return {};}} as Response;
 });
 await assert.rejects(client.completeStructuredDetailed(request,{signal:controller.signal}),/stop/);
 await assert.rejects(client.completeStructuredDetailed({...request,maxOutputTokens:0},{signal:new AbortController().signal}));assert.equal(calls,1);
});
