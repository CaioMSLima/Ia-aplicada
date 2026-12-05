import test from "node:test";
import assert from "node:assert/strict";
import { Writable } from "node:stream";
import { JsonLogger,traceLog,type LogEntry } from "./logger.js";
import { projectTrace } from "../domain/request-observation.js";
const id="2f1d6930-36a5-4d80-9aec-55be2de6d823",at="2026-11-02T12:00:00.000Z";
const entry:LogEntry={v:1,timestamp:at,level:"info",event:"request_started",requestId:id};
test("logger writes one JSON object/newline, no answer or free reason",async()=>{
 const chunks:string[]=[];const sink=new Writable({write(chunk,_encoding,cb){chunks.push(String(chunk));cb();}}),logger=new JsonLogger(sink);
 assert.ok(logger.tryWrite(entry));assert.ok(logger.tryWrite(traceLog(id,projectTrace({type:"answer",node:"resposta",content:"PRIVATE ANSWER"},1,at,"sanitized_trace"))));
 assert.equal(logger.tryWrite({...entry,payload:"private"} as LogEntry),false);assert.ok(await logger.flush());
 assert.equal(chunks.length,2);for(const line of chunks){assert.equal(line.split("\n").length,2);assert.ok(JSON.parse(line));assert.ok(!line.includes("PRIVATE"));}
 await logger.close();assert.equal(sink.destroyed,false);
});
test("write(false) is admitted once and pauses following chunks until drain",async()=>{
 const chunks:string[]=[],callbacks:(()=>void)[]=[];
 const sink=new Writable({highWaterMark:1,write(chunk,_enc,cb){chunks.push(String(chunk));callbacks.push(()=>cb());}}),logger=new JsonLogger(sink);
 assert.equal(logger.tryWrite(entry),true);assert.equal(logger.tryWrite({...entry,event:"request_started"}),true);assert.equal(chunks.length,1);
 callbacks.shift()!();await new Promise(resolve=>setImmediate(resolve));assert.equal(chunks.length,2);callbacks.shift()!();assert.ok(await logger.flush());assert.equal(chunks.length,2);await logger.close();
});
test("queue limit and sink failure do not recursively log or close external stream",async()=>{
 const sink=new Writable({highWaterMark:1,write(_chunk,_enc,_cb){}}),logger=new JsonLogger(sink);
 assert.ok(logger.tryWrite(entry));for(let i=0;i<512;i++)assert.ok(logger.tryWrite(entry));assert.equal(logger.tryWrite(entry),false);
 assert.equal(await logger.flush(1),false);sink.emit("error",new Error("secret upstream"));assert.equal(logger.tryWrite(entry),false);assert.ok(logger.diagnostics.sinkErrors>0);await logger.close();assert.equal(sink.destroyed,false);
});
test("asynchronous write error during close stays isolated without replay",async()=>{
 let writes=0;
 const sink=new Writable({write(_chunk,_enc,cb){writes++;queueMicrotask(()=>cb(new Error("private sink cause")));}}),logger=new JsonLogger(sink);
 assert.equal(logger.tryWrite(entry),true);await logger.close();await new Promise(resolve=>setImmediate(resolve));assert.equal(writes,1);assert.ok(logger.diagnostics.sinkErrors>0);
});
