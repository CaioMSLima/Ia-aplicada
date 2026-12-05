import test from "node:test";
import assert from "node:assert/strict";
import { addUsd, usd, emptyUsage, projectUsage, requestUsageSchema, StatusAggregationError } from "./request-usage.js";
import { aggregateStatus, statusQuerySchema, statusRow, statusResponseSchema } from "./request-status.js";
import { requestFixture, statusAt } from "../store/request-status-fixtures.js";

test("status validates decimal query syntax before conversion, defaults only absent",()=>{
  for(const [since,value]of [[undefined,24],["24",24],["024",24],["1",1],["720",720]] as const)assert.equal(statusQuerySchema.parse(since===undefined?{}:{since}).since,value);
  for(const since of ["","0","721","-1","+24"," 24","24 ","24.5","1e2","0x10","Infinity","９"])assert.equal(statusQuerySchema.safeParse({since}).success,false,since);
  assert.equal(statusQuerySchema.safeParse({other:"24"}).success,false);
});
test("USD exact decimal canonicalization, scientific notation and invalid inputs",()=>{
  assert.equal(addUsd(usd(.1),usd(.2)),"0.3");
  for(const n of [0,1,10,1e21,1e-30,Number.MIN_VALUE,Number.MAX_VALUE])assert.equal(Number(usd(n)),n);
  assert.equal(addUsd("0.0000000000000000001","1.1"),"1.1000000000000000001");
  for(const n of [-1,NaN,Infinity])assert.throws(()=>usd(n),StatusAggregationError);
  assert.throws(()=>addUsd("01","0"));
});
test("projection preserves independent usage and free policy per physical model",()=>{
  assert.deepEqual(projectUsage({usage:{prompt_tokens:12,completion_tokens:"bad",total_tokens:30,cost:.1}}),{prompt:12,completion:null,total:30,cost:"0.1"});
  assert.equal(projectUsage(undefined,"vendor/a:free").cost,"0");
  assert.equal(projectUsage({model:"vendor/a:free",usage:{cost:.1}},"paid/model").cost,"0.1");
  assert.equal(projectUsage({model:"vendor/a:free"},"paid/model").cost,"0");
  assert.equal(projectUsage(undefined,"vendor/a:free:online").cost,null);
  assert.equal(projectUsage({usage:{cost_details:{upstream_inference_cost:5}}}).cost,null);
});
test("request usage enforces zero/unknown constraints",()=>{
  const usage=emptyUsage();usage.tokens.prompt.knownSum=1;assert.equal(requestUsageSchema.safeParse(usage).success,false);
  usage.attempts=1;usage.tokens.total.unknownAttempts=2;assert.equal(requestUsageSchema.safeParse(usage).success,false);
  usage.tokens.total.unknownAttempts=1;assert.equal(requestUsageSchema.safeParse(usage).success,true);
});
test("global and groups reconcile counts, null dimensions, coverage and nearest-rank",()=>{
  const durations=[10,20,30,40,100],rows=durations.map((ms,i)=>{
    const f=requestFixture(i+1,i===3?"failed":i===4?"cancelled":"succeeded",ms);
    if(i===1){f.request.metrics.route="reflect";f.request.metrics.modelUsed="a/model";}
    if(i===4)f.request.metrics.route=null;
    return statusRow(f.request,emptyUsage());
  });
  const result=aggregateStatus(rows,24,statusAt);
  assert.deepEqual([result.summary.total,result.summary.succeeded,result.summary.error,result.summary.cancelled],[5,3,1,1]);
  assert.deepEqual(result.summary.latency,{unit:"ms",samples:5,p50:30,p95:100});
  assert.deepEqual(result.byRoute.map(v=>v.route),["react","reflect",null]);
  assert.deepEqual(result.byModel.map(v=>v.model),["a/model","paid/model",null]);
  for(const groups of [result.byRoute,result.byModel])assert.equal(groups.reduce((s,g)=>s+g.stats.total,0),5);
  assert.equal(result.byRoute[0].stats.latency.p95,40);
});
test("legacy contributes only known non-overlapping input subtotal and never complete cost",()=>{
  const result=aggregateStatus([statusRow(requestFixture().request)],24,statusAt).summary;
  assert.deepEqual(result.tokens.prompt,{knownSum:30,total:null,unknownRequests:1});
  assert.deepEqual(result.tokens.completion,{knownSum:0,total:null,unknownRequests:1});
  assert.deepEqual(result.cost,{currency:"USD",knownSum:"0",total:null,unknownRequests:1});
});
test("empty and single requests distinguish null percentiles from zero consumption",()=>{
  const empty=aggregateStatus([],24,statusAt);assert.equal(empty.summary.latency.p50,null);assert.deepEqual(empty.byModel,[]);
  assert.equal(empty.summary.cost.total,"0");assert.equal(empty.summary.tokens.total.total,0);
  assert.equal(statusResponseSchema.safeParse(empty).success,true);
  const one=aggregateStatus([statusRow(requestFixture(1,"failed",42).request,emptyUsage())],1,statusAt);
  assert.equal(one.summary.latency.p50,42);assert.equal(one.summary.latency.p95,42);
});
test("partial coverage remains independent and group sums reconcile decimal costs",()=>{
  const first=emptyUsage();first.attempts=1;first.cost.knownSum="0.1";first.tokens.prompt.knownSum=10;
  const second=emptyUsage();second.attempts=1;second.cost.knownSum="0.2";second.tokens.completion.unknownAttempts=1;
  const rows=[statusRow(requestFixture(1).request,first),statusRow(requestFixture(2).request,second)];
  rows[1].modelUsed="other";
  const r=aggregateStatus(rows,24,statusAt);
  assert.equal(r.summary.cost.total,"0.3");assert.equal(r.summary.tokens.completion.total,null);
  assert.equal(r.summary.tokens.prompt.total,10);
  assert.equal(r.byModel.reduce((s,g)=>addUsd(s,g.stats.cost.knownSum),"0"),r.summary.cost.knownSum);
});
test("unsafe token aggregation fails explicitly",()=>{
  const u=emptyUsage();u.attempts=1;u.tokens.prompt.knownSum=Number.MAX_SAFE_INTEGER;
  assert.throws(()=>aggregateStatus([statusRow(requestFixture(1).request,u),statusRow(requestFixture(2).request,u)],24,statusAt),StatusAggregationError);
});
