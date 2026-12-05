import test from "node:test";
import assert from "node:assert/strict";
import { RequestUsageLedger } from "./request-usage-ledger.js";
import { emptyUsage } from "../domain/request-usage.js";
test("known no-send needs trusted closed scopes; opaque defaults unknown",()=>{
  assert.equal(new RequestUsageLedger().seal().scopeComplete,false);
  const ledger=new RequestUsageLedger();ledger.trust();const close=ledger.scope();close();close();
  assert.deepEqual(ledger.seal(),emptyUsage());
});
test("attempt metadata and return are not double counted; late callbacks cannot reopen seal",()=>{
  const ledger=new RequestUsageLedger();ledger.trust();
  const attempt=ledger.attempt("paid/model");
  attempt.response({usage:{prompt_tokens:10,completion_tokens:2,total_tokens:12,cost:.1}});
  attempt.fallback({promptTokens:999,costUsd:"5"});attempt.close();
  const saved=ledger.seal();assert.equal(saved.tokens.prompt.knownSum,10);assert.equal(saved.cost.knownSum,"0.1");
  attempt.response({usage:{prompt_tokens:100}});ledger.attempt().response({usage:{cost:9}});
  saved.tokens.prompt.knownSum=100;assert.equal(ledger.seal().tokens.prompt.knownSum,10);
});
test("paid-to-free fallback preserves unknown earlier cost and known tokens",()=>{
  const ledger=new RequestUsageLedger();ledger.trust();
  ledger.attempt("paid/model").response({usage:{prompt_tokens:5}});
  ledger.attempt("vendor/a:free").response({usage:{prompt_tokens:3,completion_tokens:1,total_tokens:4}});
  const result=ledger.seal();assert.equal(result.attempts,2);
  assert.equal(result.tokens.prompt.knownSum,8);assert.equal(result.tokens.prompt.unknownAttempts,0);
  assert.equal(result.cost.knownSum,"0");assert.equal(result.cost.unknownAttempts,1);
});
test("open scopes and pending sends preserve prefix independently",()=>{
  const ledger=new RequestUsageLedger();ledger.trust();ledger.scope();
  ledger.attempt("paid/model").response({usage:{prompt_tokens:2,cost:.2}});
  ledger.attempt("vendor/free:free");
  const result=ledger.seal();assert.equal(result.scopeComplete,false);
  assert.equal(result.tokens.prompt.knownSum,2);assert.equal(result.tokens.prompt.unknownAttempts,1);
  assert.equal(result.cost.knownSum,"0.2");assert.equal(result.cost.unknownAttempts,0);
});
test("overflow in a captured component marks that attempt unknown",()=>{
  const ledger=new RequestUsageLedger();ledger.trust();
  ledger.attempt().response({usage:{prompt_tokens:Number.MAX_SAFE_INTEGER}});
  ledger.attempt().response({usage:{prompt_tokens:1}});
  const result=ledger.seal();assert.equal(result.tokens.prompt.knownSum,Number.MAX_SAFE_INTEGER);assert.equal(result.tokens.prompt.unknownAttempts,1);
});
test("opaque adapter known return is a subtotal, never evidence of full capture",()=>{
  const ledger=new RequestUsageLedger();ledger.trust();ledger.incomplete();
  ledger.attempt().fallback({promptTokens:3,totalTokens:4,costUsd:"0.03"});
  assert.equal(ledger.seal().scopeComplete,false);assert.equal(ledger.seal().cost.knownSum,"0.03");
});
