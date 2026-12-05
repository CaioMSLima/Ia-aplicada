import { SqliteOpsStore } from "../../store/sqlite-ops-stores.js";
import { ApprovalService } from "../../service/approval-service.js";
let input="";
for await (const chunk of process.stdin) input+=chunk;
const {path,id,token}=JSON.parse(input);
const store=new SqliteOpsStore(path,true);
try {const response=new ApprovalService(store).decide(id,token,{decision:"approve"});process.stdout.write(JSON.stringify({state:response.approval.state,id:response.approval.execution.result?.id}));}
finally {store.close();}
