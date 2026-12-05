import test from "node:test";
import assert from "node:assert/strict";
import { startApplication } from "../index.js";
import { closeServer } from "./server.js";
import { SqliteConversationStore } from "../store/sqlite-conversation-store.js";
import { emptyMemory } from "../memory/testing.js";
import { adapters, completion, ManualClock, flushUntil } from "../llm/resilience-testing.js";

const environment = { CHAT_MODE: "llm", OPENROUTER_API_KEY: "fake", OPENROUTER_MODEL: "primary", OPENROUTER_MODEL_FALLBACK: "reserve" };
for (const scenario of ["success", "exhausted", "no-reserve", "terminal", "limit"] as const) {
  test("HTTP resilience: " + scenario, async t => {
    const store = new SqliteConversationStore(":memory:"), id = store.create().id;
    const app = await startApplication(0, { opsPath: ":memory:", conversationStore: store, memoryStore: emptyMemory,
      environment: { ...environment, ...(scenario === "no-reserve" ? { OPENROUTER_MODEL_FALLBACK: undefined } : {}) },
      summaryOptions: { enabled: false }, learningOptions: { enabled: false },
      llmOptions: { limits: { maxLlmCalls: scenario === "limit" ? 1 : 10 } },
      modelFactory: adapters(wire => {
        if (wire.model === "primary") return completion("", "primary-effective");
        if (scenario === "terminal") return Response.json({ error: { message: "upstream secret" } }, { status: 401 });
        return completion(scenario === "exhausted" ? "" : "answer", "reserve-effective");
      }),
    });
    t.after(async () => { await closeServer(app.server); store.close(); });
    const response = await fetch("http://127.0.0.1:" + app.port + "/chat", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ userId: "test", conversationId: id, message: "oi", strategy: "react" }) });
    const body = await response.json();
    assert.equal(response.status, scenario === "success" ? 200 : scenario === "terminal" ? 502 : scenario === "limit" ? 422 : 503);
    if (scenario === "success") {
      assert.equal(body.metrics.modelUsed, "reserve-effective"); assert.equal(body.metrics.llmCalls, 2);
      assert.equal(body.trace.filter((event: { type: string }) => event.type === "fallback").length, 1);
      assert.equal(store.lastMessages(id, 10).length, 2);
    } else {
      assert.equal(body.error.code, scenario === "terminal" ? "LLM_PROVIDER_ERROR" : scenario === "limit" ? "CHAT_EXECUTION_LIMIT" : "MODEL_UNAVAILABLE");
      assert.equal(Object.hasOwn(body, "metrics"), false); assert.equal(Object.hasOwn(body, "answer"), false);
      assert.equal(store.lastMessages(id, 10).length, 0);
      assert.doesNotMatch(JSON.stringify(body), /upstream secret|Bearer|fake|cause|stack/);
      if (scenario === "terminal" || scenario === "exhausted") {
        assert.equal(body.diagnostics.trace.length, 1); assert.equal(body.diagnostics.trace[0].node, "react");
      } else assert.equal(Object.hasOwn(body, "diagnostics"), false);
    }
  });
}

test("HTTP validation, missing conversation and local identity preserve their contracts", async t => {
  let calls = 0;
  const store = new SqliteConversationStore(":memory:");
  const app = await startApplication(0, { opsPath: ":memory:", environment, memoryStore: emptyMemory, conversationStore: store,
    summaryOptions: { enabled: false }, learningOptions: { enabled: false }, modelFactory: adapters(() => { calls++; return completion(); }) });
  const local = await startApplication(0, { opsPath: ":memory:", environment: { CHAT_MODE: "local" }, memoryStore: emptyMemory });
  t.after(async () => { await closeServer(app.server); await closeServer(local.server); store.close(); });
  const post = (port: number, body: unknown) => fetch("http://127.0.0.1:" + port + "/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  assert.equal((await post(app.port, { userId: "test", message: "oi", strategy: "invalid" })).status, 400);
  assert.equal((await post(app.port, { userId: "test", message: "oi", conversationId: "00000000-0000-4000-8000-000000000000" })).status, 404);
  assert.equal(calls, 0);
  const response = await post(local.port, { userId: "test", message: "liste serviços" });
  const body = await response.json(); assert.equal(response.status, 200); assert.equal(body.metrics.modelUsed, null);
  assert.equal(body.trace.some((event: { type: string }) => event.type === "fallback"), false);
});

test("HTTP deadline after fallback is 504 with activation diagnostics", async t => {
  const clock = new ManualClock(); let reserveStarted = false;
  const store = new SqliteConversationStore(":memory:"), id = store.create().id;
  const app = await startApplication(0, { opsPath: ":memory:", environment, memoryStore: emptyMemory, conversationStore: store,
    summaryOptions: { enabled: false }, learningOptions: { enabled: false }, llmOptions: { clock, limits: { timeoutMs: 200 } },
    modelFactory: adapters(wire => {
      if (wire.model === "primary") return completion("");
      reserveStarted = true; return new Promise<Response>(() => {});
    }),
  });
  t.after(async () => { await closeServer(app.server); store.close(); });
  const pending = fetch("http://127.0.0.1:" + app.port + "/chat", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ userId: "test", message: "oi", strategy: "react", conversationId: id }) });
  await flushUntil(() => reserveStarted); clock.advance(200);
  const response = await pending, body = await response.json();
  assert.equal(response.status, 504); assert.equal(body.error.code, "CHAT_TIMEOUT");
  assert.equal(body.diagnostics.trace.length, 1); assert.equal(Object.hasOwn(body, "metrics"), false);
  assert.deepEqual(store.lastMessages(id, 10), []); assert.equal(clock.timers.size, 0);
});
