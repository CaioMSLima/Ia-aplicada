import test from "node:test";
import assert from "node:assert/strict";
import { RequestStatusService } from "./request-status.js";
import { InMemoryRequestStore } from "../store/in-memory-request-store.js";
import { requestFixture, statusAt } from "../store/request-status-fixtures.js";
import { emptyUsage } from "../domain/request-usage.js";
import { RequestStorageError } from "../domain/request-observation.js";
test("service captures one clock and one list for all dimensions",()=>{
 const store=new InMemoryRequestStore();store.saveFinal(requestFixture(),emptyUsage());
 let clocks=0,reads=0;const list=store.listStatusRows.bind(store);
 store.listStatusRows=w=>{reads++;return list(w);};
 const service=new RequestStatusService(store,()=>{clocks++;return new Date(statusAt);});
 const result=service.query();assert.equal(result.summary.total,1);assert.equal(result.window.from,"2026-11-03T12:00:00.000Z");
 assert.equal(clocks,1);assert.equal(reads,1);assert.throws(()=>service.query({since:"bad"}));assert.equal(reads,1);
});
test("service does not hide storage errors as empty windows",()=>{
 const store=new InMemoryRequestStore();store.close();
 assert.throws(()=>new RequestStatusService(store).query(),RequestStorageError);
});
