import test from "node:test";
import assert from "node:assert/strict";
import { projectTrace, requestIdSchema, emptyRequestMetrics, requestMetricsSchema } from "./request-observation.js";
const at="2026-11-02T12:00:00.000Z";
test("canonical request IDs and nullable metric availability",()=>{
 assert.ok(requestIdSchema.safeParse("2f1d6930-36a5-4d80-9aec-55be2de6d823").success);
 for(const id of ["2F1D6930-36a5-4d80-9aec-55be2de6d823","2f1d6930-36a5-1d80-9aec-55be2de6d823","bad"])assert.equal(requestIdSchema.safeParse(id).success,false);
 assert.ok(Object.values(requestMetricsSchema.parse(emptyRequestMetrics())).every(v=>v===null));
 assert.equal(requestMetricsSchema.safeParse({...emptyRequestMetrics(),toolCalls:21}).success,false);
});
test("trace projection selects before serialization and redacts secrets/unsafe IDs",()=>{
 const raw={type:"observation" as const,node:"ferramentas" as const,callId:"Bearer abcdefghijklmnop",tool:"list_services",status:"success" as const,message:"private",args:{password:"private"}};
 const e=projectTrace(raw,1,at,"sanitized_trace");assert.deepEqual(e.payload,{callId:null,tool:"list_services",status:"success",code:null});assert.equal(e.redactionReason,"secret_pattern");assert.ok(!JSON.stringify(e).includes("private"));
 const route=projectTrace({type:"route",node:"roteador",route:"react",override:false,reason:"private user name"},2,at,"sanitized_trace");assert.equal(route.redacted,true);
});
test("answer policy, whole-field removal, UTF8 and JSON escaped limits",()=>{
 const answer=(content:string,policy:"sanitized_trace"|"metadata_only"="sanitized_trace")=>projectTrace({type:"answer",node:"resposta",content},1,at,policy);
 assert.deepEqual(answer("public").payload,{content:"public"});assert.deepEqual(answer("private","metadata_only").payload,{content:null});
 assert.equal(answer("password=secret123").redactionReason,"secret_pattern");
 assert.equal(answer("x".repeat(8193)).redactionReason,"size_limit");assert.equal(answer("é".repeat(4097)).redactionReason,"size_limit");
 assert.equal(answer("\u0001".repeat(3000)).redactionReason,"size_limit");assert.equal(answer("x".repeat(8192)).redacted,false);
});
