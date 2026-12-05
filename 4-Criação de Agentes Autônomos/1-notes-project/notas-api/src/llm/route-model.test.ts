import test from "node:test";
import assert from "node:assert/strict";
import { StructuredRouteModel } from "./route-model.js";
import { ContextMeter, estimateTokens } from "../context/tokens.js";
import { LlmProviderError } from "../domain/llm.js";

const messages = [{ source: "currentMessage" as const, message: { role: "user" as const, content: "liste alertas" } }];
function response(value: unknown, usage: unknown = { prompt_tokens: 19, completion_tokens: 8, total_tokens: 27 }) {
  return Response.json({ id: "test", object: "chat.completion", created: 1, model: "fake-model",
    choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(value) } }], ...(usage ? { usage } : {}) });
}
test("withStructuredOutput real envia JSON Schema ao OpenRouter e mede o corpo final", async () => {
  const meter = new ContextMeter();
  let calls = 0, payload: Record<string, unknown> = {};
  const model = new StructuredRouteModel({ apiKey: "fake-key", model: "fake-model" }, async (url, init) => {
    calls++;
    assert.equal(String(url), "https://openrouter.ai/api/v1/chat/completions");
    assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer fake-key");
    assert.equal(init?.redirect, "error");
    payload = JSON.parse(String(init?.body));
    assert.deepEqual(payload.messages, messages.map(row => row.message));
    assert.deepEqual(payload.provider, { require_parameters: true });
    const format = payload.response_format as { type: string; json_schema: { name: string; strict: boolean; schema: { properties: { route: { enum: string[] } } } } };
    assert.equal(format.type, "json_schema"); assert.equal(format.json_schema.strict, true);
    assert.equal(format.json_schema.name, "chat_route");
    assert.deepEqual(format.json_schema.schema.properties.route.enum, ["react", "planExecute", "reflect"]);
    return response({ route: "react", reason: "Consulta direta." });
  });
  const result = await model.decide(messages, { signal: new AbortController().signal, meter });
  assert.equal(calls, 1); assert.equal(result.promptTokens, 19);
  assert.deepEqual(result.decision, { route: "react", reason: "Consulta direta." });
  const metrics = meter.metrics().contextBreakdown;
  assert.equal(metrics.currentMessage, estimateTokens(JSON.stringify(messages[0].message)));
  assert.equal(metrics.toolDefinitions, estimateTokens(JSON.stringify(payload.response_format)));
});
test("reason é opcional e usage ausente continua indisponível", async () => {
  const model = new StructuredRouteModel({ apiKey: "fake", model: "fake-model" }, async () => response({ route: "reflect" }, null));
  const result = await model.decide(messages, { signal: new AbortController().signal, meter: new ContextMeter() });
  assert.deepEqual(result.decision, { route: "reflect" }); assert.equal(result.promptTokens, null);
});
for (const value of [{ route: "other" }, { route: "react", extra: true }, { route: "react", reason: "" }, {}]) {
  test("adaptador rejeita decisão inválida sem repetir: " + JSON.stringify(value), async () => {
    let calls = 0;
    const model = new StructuredRouteModel({ apiKey: "fake", model: "fake-model" }, async () => { calls++; return response(value); });
    await assert.rejects(model.decide(messages, { signal: new AbortController().signal, meter: new ContextMeter() }), LlmProviderError);
    assert.equal(calls, 1);
  });
}
test("429 não provoca retry e o erro não expõe corpo upstream", async () => {
  let calls = 0;
  const model = new StructuredRouteModel({ apiKey: "fake", model: "fake-model" }, async () => { calls++; return Response.json({ error: { message: "segredo" } }, { status: 429 }); });
  await assert.rejects(model.decide(messages, { signal: new AbortController().signal, meter: new ContextMeter() }), error => error instanceof LlmProviderError && !error.message.includes("segredo"));
  assert.equal(calls, 1);
});
test("abort chega ao transporte e não inicia chamada já cancelada", async () => {
  const controller = new AbortController(); let calls = 0;
  const reason = new Error("cancelado");
  const model = new StructuredRouteModel({ apiKey: "fake", model: "fake-model" }, async (_url, init) => {
    calls++; assert.equal(init?.signal, controller.signal); controller.abort(reason); throw reason;
  });
  await assert.rejects(model.decide(messages, { signal: controller.signal, meter: new ContextMeter() }), reason);
  assert.equal(calls, 1);
  await assert.rejects(model.decide(messages, { signal: controller.signal, meter: new ContextMeter() }), reason);
  assert.equal(calls, 1);
});
