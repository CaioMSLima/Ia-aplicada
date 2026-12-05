import { startApplication } from "../../src/index.ts";
import { closeServer } from "../../src/http/server.ts";
import { emptyMemory } from "../../src/memory/testing.ts";
const app=await startApplication(4319,{opsPath:":memory:",environment:{CHAT_MODE:"local"},memoryStore:emptyMemory,corsOrigins:["http://127.0.0.1:4173"],logger:{tryWrite(){return true;}}});
process.on("SIGTERM",()=>void closeServer(app.server));process.on("SIGINT",()=>void closeServer(app.server));
