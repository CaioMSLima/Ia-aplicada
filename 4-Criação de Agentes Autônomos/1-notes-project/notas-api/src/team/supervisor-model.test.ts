import test from "node:test";
import assert from "node:assert/strict";
import { StructuredSupervisorModel } from "./supervisor-model.js";
import { ContextMeter } from "../context/tokens.js";
import { LlmProviderError } from "../domain/llm.js";
import { parseChatStrategy } from "../chat-cli.js";

const messages = [{ source: "currentMessage" as const, message: { role: "user" as const, content: "Quadro de trabalho." } }];
const response = (value: unknown) => Response.json({ id: "test", object: "chat.completion", created: 1, model: "test-model",
  choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(value) } }],
  usage: { prompt_tokens: 17, completion_tokens: 5, total_tokens: 22 } });

test("supervisor real envia next/brief por withStructuredOutput e mede uma única tentativa", async () => {
  let sends = 0, responses = 0;
  const model = new StructuredSupervisorModel({ apiKey: "test", model: "test-model" }, async (_url, init) => {
    const payload = JSON.parse(String(init?.body));
    assert.equal(payload.response_format.json_schema.name, "team_supervisor");
    assert.equal(payload.response_format.json_schema.strict, true);
    assert.deepEqual(payload.response_format.json_schema.schema.properties.next.enum, ["analista", "planejador", "executor", "done"]);
    assert.equal(payload.tools, undefined);
    return response({ next: "done", brief: "Sem fatos adicionais." });
  });
  const result = await model.decide(messages, { signal: new AbortController().signal, meter: new ContextMeter(),
    attempt: { send(wire, tools, definition) { sends++; assert.equal(wire.length, 1); assert.equal(tools.length, 0); assert.ok(definition); }, response() { responses++; } } });
  assert.deepEqual(result.decision, { next: "done", brief: "Sem fatos adicionais." });
  assert.equal(result.promptTokens, 17); assert.equal(sends, 1); assert.equal(responses, 1);
});
for (const value of [{ next: "wrong", brief: "x" }, { next: "analista", brief: "" }, { next: "done", brief: "x", admin: true }]) {
  test("supervisor rejeita estrutura inválida sem retry interno " + JSON.stringify(value), async () => {
    let calls = 0;
    const model = new StructuredSupervisorModel({ apiKey: "test", model: "test-model" }, async () => { calls++; return response(value); });
    await assert.rejects(model.decide(messages, { signal: new AbortController().signal, meter: new ContextMeter() }), LlmProviderError);
    assert.equal(calls, 1);
  });
}
test("CLI seleciona team explicitamente e rejeita argumentos inválidos antes do startup", () => {
  assert.equal(parseChatStrategy([]), undefined);
  assert.equal(parseChatStrategy(["--strategy", "team"]), "team");
  assert.equal(parseChatStrategy(["--strategy", "react"]), "react");
  for (const args of [["team"], ["--strategy"], ["--strategy", "unknown"], ["--strategy", "team", "extra"]]) assert.throws(() => parseChatStrategy(args));
});
