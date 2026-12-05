import test from "node:test";
import assert from "node:assert/strict";
import { OpenRouterClient, OPENROUTER_ENDPOINT } from "./openrouter-client.js";
import { LlmProviderError } from "../domain/llm.js";
import type { ModelRequest } from "./model-client.js";

const request: ModelRequest = { messages: [{ role: "user", content: "oi" }], tools: [] };
const final = (content: unknown = "oi") => ({ choices: [{ finish_reason: "stop", message: { role: "assistant", content, reasoning: "não expor" } }] });
const tool = (calls: unknown[]) => ({ choices: [{ finish_reason: "tool_calls", message: { role: "assistant", content: null, tool_calls: calls } }] });
const call = { id: "call1", type: "function", function: { name: "list_alerts", arguments: "{}" } };

test("usage real é preservado para final/tools, metadados inválidos não invalidam resposta", async () => {
  for (const payload of [final(), tool([call])]) {
    for (const value of [0, 100, undefined, null, "100", -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      const client = new OpenRouterClient({ apiKey: "fake", model: "fake" }, async () => Response.json({ ...payload,
        usage: { prompt_tokens: value, completion_tokens: 900, total_tokens: 999, prompt_tokens_details: { cached_tokens: 50 } },
      }));
      const reply = await client.complete(request, { signal: new AbortController().signal });
      assert.equal(reply.usage?.promptTokens, value === 0 || value === 100 ? value : null);
    }
    for (const usage of [undefined, null, {}, "bad"]) {
      const client = new OpenRouterClient({ apiKey: "fake", model: "fake" }, async () => Response.json({ ...payload, usage }));
      assert.equal((await client.complete(request, { signal: new AbortController().signal })).usage?.promptTokens, null);
    }
  }
});

test("OpenRouter serializa protocolo fixo, não expõe reasoning e preserva tools por rodada", async () => {
  const requests: RequestInit[] = [];
  const client = new OpenRouterClient({ apiKey: "private-key", model: "configured-model" }, async (url, init) => {
    assert.equal(url, OPENROUTER_ENDPOINT);
    requests.push(init);
    return Response.json(requests.length === 1 ? tool([call]) : final());
  });
  const signal = new AbortController().signal;
  const first = await client.complete(request, { signal });
  assert.equal(first.kind, "tools");
  const next = await client.complete(request, { signal });
  assert.deepEqual(next, { kind: "final", content: "oi", usage: { promptTokens: null } });
  for (const init of requests) {
    assert.equal(init.signal, signal);
    assert.equal(init.redirect, "error");
    assert.equal((init.headers as Record<string, string>).Authorization, "Bearer private-key");
    const body = JSON.parse(init.body as string);
    assert.equal(body.model, "configured-model");
    assert.equal(body.stream, false);
    assert.equal(body.tool_choice, "auto");
    assert.equal(body.provider.require_parameters, true);
    assert.deepEqual(body.tools, []);
  }
});

test("OpenRouter rejeita transporte, status e estruturas inválidas sem retry nem dados upstream", async () => {
  const fixtures = [
    () => { throw new Error("private-key SQL"); },
    ...[401, 402, 429, 500].map(status => () => new Response("private-key", { status })),
    () => new Response("{"),
    ...[
      {}, final(null), final(" "), { choices: [] },
      { choices: [{ finish_reason: "length", message: { role: "assistant", content: "parcial" } }] },
      tool([]), tool([call, call]), tool([{ ...call, id: "" }]),
      tool(Array.from({ length: 21 }, (_, i) => ({ ...call, id: String(i) }))),
    ].map(payload => () => Response.json(payload)),
  ];
  for (const fixture of fixtures) {
    let calls = 0;
    const client = new OpenRouterClient({ apiKey: "private-key", model: "model" }, async () => { calls++; return fixture(); });
    await assert.rejects(client.complete(request, { signal: new AbortController().signal }),
      error => error instanceof LlmProviderError && !error.message.includes("private-key"));
    assert.equal(calls, 1);
  }
});

test("OpenRouter propaga cancelamento antes do fetch e durante leitura do corpo", async () => {
  const controller = new AbortController();
  controller.abort(new Error("cancel"));
  let calls = 0;
  const client = new OpenRouterClient({ apiKey: "key", model: "model" }, async () => { calls++; return Response.json(final()); });
  await assert.rejects(client.complete(request, { signal: controller.signal }), /cancel/);
  assert.equal(calls, 0);
  const during = new AbortController();
  const reader = new OpenRouterClient({ apiKey: "key", model: "model" }, async () => Object.assign(new Response(), {
    json: async () => { during.abort(new Error("body aborted")); throw new Error("upstream"); },
  }));
  await assert.rejects(reader.complete(request, { signal: during.signal }), /body aborted/);
});

test("OpenRouter envia JSON Schema estrito e devolve objeto estruturado sem tools", async () => {
  let sent: Record<string, unknown> = {};
  const client = new OpenRouterClient({ apiKey: "key", model: "model" }, async (_url, init) => {
    sent = JSON.parse(init.body as string);
    return Response.json(final('{"hasLearning":true,"fact":"Prefere respostas curtas"}'));
  });
  const result = await client.completeStructured({ messages: [{ role: "user", content: "texto" }], name: "learning_result",
    schema: { type: "object", additionalProperties: false } }, { signal: new AbortController().signal });
  assert.deepEqual(result, { hasLearning: true, fact: "Prefere respostas curtas" });
  assert.equal(sent.tools, undefined); assert.equal(sent.tool_choice, undefined);
  assert.deepEqual(sent.response_format, { type: "json_schema", json_schema: {
    name: "learning_result", strict: true, schema: { type: "object", additionalProperties: false },
  } });
});
