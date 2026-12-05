import { DatabaseSync } from "node:sqlite";
import { performance } from "node:perf_hooks";
import { InMemoryRequestStore } from "../src/store/in-memory-request-store.js";
import { SqliteRequestStore } from "../src/store/sqlite-request-store.js";
import { RequestStatusService } from "../src/service/request-status.js";
import { emptyUsage } from "../src/domain/request-usage.js";
import { requestFixture,statusAt } from "../src/store/request-status-fixtures.js";
// Fixed offline datasets; never opens the configured application database.
const versionDb=new DatabaseSync(":memory:");
const sqlite=versionDb.prepare("SELECT sqlite_version() v").get()?.v;versionDb.close();
for(const size of [100,1000,10000]){
 for(const [kind,make] of [["memory",()=>new InMemoryRequestStore()],["sqlite",()=>new SqliteRequestStore(":memory:")]] as const){
  const store=make();
  try{
   const writeStart=performance.now();
   for(let i=0;i<size;i++)store.saveFinal(requestFixture(i+1,i%10===0?"failed":"succeeded",i%500),emptyUsage());
   const writeMs=performance.now()-writeStart,heapBefore=process.memoryUsage().heapUsed,start=performance.now();
   const result=new RequestStatusService(store,()=>new Date(statusAt)).query();
   const queryMs=performance.now()-start,heapDeltaBytes=process.memoryUsage().heapUsed-heapBefore;
   if(result.summary.total!==size)throw new Error("Incomplete aggregation");
   process.stdout.write(JSON.stringify({node:process.version,sqlite,kind,requests:size,writeMs,queryMs,heapDeltaBytes})+"\n");
  }finally{store.close();}
 }
}
