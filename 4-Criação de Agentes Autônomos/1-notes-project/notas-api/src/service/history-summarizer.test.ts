import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { LlmHistorySummarizer, SUMMARIZER_PROMPT, summaryBlocks } from "./history-summarizer.js";
import { SummaryError } from "../domain/conversation-summary.js";
import { estimateTokens } from "../context/tokens.js";
import type { StoredMessage } from "../domain/conversation.js";
import type { ModelClient, StructuredModelRequest } from "../llm/model-client.js";
function rows(contents:string[]):StoredMessage[]{return contents.map((content,i)=>({seq:i+1,id:randomUUID(),conversationId:randomUUID(),role:i%2?"assistant":"user",content,createdAt:new Date(0).toISOString()}));}
const signal=()=>new AbortController().signal;
test("prompt preserva decisões/fatos/incidentes/pendências e mescla resumo sem ferramentas",async()=>{
 let request:StructuredModelRequest|undefined;
 const model:ModelClient={async complete(){throw new Error("Não usar tools");},async completeStructuredDetailed(input){request=input;return {value:{summary:"- Decidido rollback; incidente encerrado; validar amanhã."},usage:{promptTokens:200}};}};
 const result=await new LlmHistorySummarizer(model).summarize({previousSummary:"- Caio; prazo sexta.",messages:rows(["Decidimos rollback.","Incidente encerrado."])},{signal:signal()});
 assert.match(SUMMARIZER_PROMPT,/150/);assert.match(SUMMARIZER_PROMPT,/pendências/);assert.match(SUMMARIZER_PROMPT,/incidentes/);
 assert.equal(result.calls,1);assert.equal(result.promptTokens,200);assert.equal(request!.maxOutputTokens,512);
 const data=JSON.parse(request!.messages[1].content!);
 assert.equal(data.previousSummary,"- Caio; prazo sexta.");assert.deepEqual(data.messages.map((m:{content:string})=>m.content),["Decidimos rollback.","Incidente encerrado."]);
 assert.equal("tools" in request!,false);
});
test("segredos de entrada são omitidos e saídas inválidas nunca são aceitas",async()=>{
 const input=rows(["senha: fake123","Prefiro respostas curtas."]);
 let request:StructuredModelRequest|undefined;
 const model:ModelClient={async complete(){throw new Error();},async completeStructured(r){request=r;return {summary:"- Prefere respostas curtas."};}};
 const summary=await new LlmHistorySummarizer(model).summarize({previousSummary:null,messages:input},{signal:signal()});
 assert.equal(summary.promptTokens,null);assert.doesNotMatch(JSON.stringify(request),/fake123/);assert.match(JSON.stringify(request),/omitido/);
 for(const raw of [{summary:" "},{summary:"x".repeat(601)},{summary:"token: synthetic-secret"},{summary:"ok",extra:true},"texto"]){
  const fake={...model,async completeStructured(){return raw;}};
  await assert.rejects(new LlmHistorySummarizer(fake).summarize({previousSummary:null,messages:input},{signal:signal()}),error=>error instanceof SummaryError&&error.code==="SUMMARY_INVALID_RESULT");
 }
});
test("blocos limitados, Unicode inteiro e usage acumulado",async()=>{
 const input=rows(Array.from({length:8},()=> "😀".repeat(3500)));
 const requests:StructuredModelRequest[]=[];
 const model:ModelClient={async complete(){throw new Error();},async completeStructuredDetailed(request){requests.push(request);return {value:{summary:"- Informação preservada."},usage:{promptTokens:10}};}};
 const result=await new LlmHistorySummarizer(model).summarize({previousSummary:null,messages:input},{signal:signal()});
 assert.ok(result.calls>1&&result.calls<=4);assert.equal(result.promptTokens,result.calls*10);
 for(const request of requests){
  assert.ok(estimateTokens(JSON.stringify(request.messages))<=6000);
  const data=JSON.parse(request.messages[1].content!);
  for(const item of data.messages)assert.equal(item.content.includes("\ufffd"),false);
 }
 assert.equal(JSON.parse(requests[1].messages[1].content!).previousSummary,"- Informação preservada.");
});
test("lote acima de quatro chamadas rejeita antes da primeira e não usa interface de tools",async()=>{
 let calls=0;const model:ModelClient={async complete(){calls++;throw new Error();},async completeStructured(){calls++;return {summary:"ok"};}};
 await assert.rejects(new LlmHistorySummarizer(model).summarize({previousSummary:null,messages:rows(["x".repeat(200000)])},{signal:signal()}),error=>error instanceof SummaryError&&error.code==="SUMMARY_INPUT_TOO_LARGE");
 assert.equal(calls,0);
 assert.throws(()=>summaryBlocks([]),SummaryError);
});
test("usage ausente, transporte falho e cliente incompatível são explícitos",async()=>{
 const input={previousSummary:null,messages:rows(["fato"])};
 const model:ModelClient={async complete(){throw new Error();},async completeStructuredDetailed(){return {value:{summary:"- Fato."},usage:{promptTokens:null}};}};
 assert.equal((await new LlmHistorySummarizer(model).summarize(input,{signal:signal()})).promptTokens,null);
 await assert.rejects(new LlmHistorySummarizer({async complete(){throw new Error();}}).summarize(input,{signal:signal()}),SummaryError);
 await assert.rejects(new LlmHistorySummarizer({...model,async completeStructuredDetailed(){throw new Error("private");}}).summarize(input,{signal:signal()}),error=>error instanceof SummaryError&&!error.message.includes("private"));
});
