import { prepareStrategyInput } from "./chat-contracts.js";
import test from "node:test";
import assert from "node:assert/strict";
import { createOpsApplication } from "../ops-application.js";
import { OpsChat } from "./ops-chat.js";
import { authorizeMutation, permitsMutation } from "../agents/mutation-policy.js";
import { LlmChatStrategy } from "./llm-chat-strategy.js";

for (const [alias, severity] of [["low","low"],["medium","medium"],["mediu","medium"],["high","high"],["baixo","low"],["baixa","low"],["médio","medium"],["média","medium"],["alto","high"],["alta","high"]]) {
  test(alias + " normaliza em local e autoriza apenas a severidade correspondente no LLM", async t => {
    const ops = createOpsApplication({ path: ":memory:" }); t.after(() => ops.close());
    const message = "abra um incidente " + alias + " do checkout";
    const auth = authorizeMutation(message, ["checkout"]);
    assert.deepEqual(auth, { kind: "open", serviceId: "checkout", severity });
    assert.equal(permitsMutation(auth, "open_incident", { service_id: "checkout", severity: severity === "high" ? "medium" : "high" }), false);
    const local = new OpsChat(ops.tools).respond({ message });
    assert.equal(local.action, "open_incident"); assert.equal((local.data as {severity:string}).severity,severity);
    let calls = 0;
    const strategy = new LlmChatStrategy({ async complete() {
      if (++calls === 1) return { kind: "tools", message: { role: "assistant", content: null, tool_calls: [{
        id: "alias", type: "function", function: { name: "open_incident", arguments: JSON.stringify({title:message,service_id:"checkout",severity}) },
      }] } };
      return {kind:"final",content:"Incidente aberto."};
    } },ops.tools);
    const result = await strategy.run(prepareStrategyInput({ message, history: [], recalledMemories: [] }));
    assert.equal(result.action,"open_incident"); assert.equal((result.data as {severity:string}).severity,severity);
  });
}
test("aliases preservam rejeição de negação, ambiguidade e serviço desconhecido",t=>{
 const ops=createOpsApplication({path:":memory:"});t.after(()=>ops.close());
 const chat=new OpsChat(ops.tools);
 for(const message of ["não abra um incidente low do checkout","se piorar abra um incidente high do checkout","abra um incidente low ou critical do checkout","abra um incidente high do ausente","abra um incidente sev4 low do checkout"]){
  assert.equal(authorizeMutation(message,["checkout"]).kind,"none");
  assert.equal(chat.respond({message}).action,null);
 }
 assert.equal(authorizeMutation("abra um incidente HIGH para o catalog",["catalog"]).kind,"open");
 assert.equal(ops.store.listIncidents("all").length,0);
});
