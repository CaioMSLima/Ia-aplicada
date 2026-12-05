import test from "node:test";
import assert from "node:assert/strict";
import { startApplication } from "../index.js";
import { closeServer } from "./server.js";
import { emptyMemory } from "../memory/testing.js";
import { STRATEGY_IDS } from "../domain/chat-routing.js";
import { SqliteConversationStore } from "../store/sqlite-conversation-store.js";

const environment = { CHAT_MODE: "llm", OPENROUTER_API_KEY: "fake", OPENROUTER_MODEL: "fake-model" };
test("POST /chat expõe automático e os três overrides, sem guardar estratégia", async t => {
  let decisions = 0;
  const app = await startApplication(0, { environment, opsPath: ":memory:", memoryStore: emptyMemory,
    summaryOptions: { enabled: false }, learningOptions: { enabled: false },
    modelClient: { async complete() { return { kind: "final", content: "ok", usage: { promptTokens: 5 } }; } },
    routeModel: { async decide(messages, { meter }) { decisions++; meter.recordInput(messages, []); return { decision: { route: "react" }, promptTokens: 3 }; } },
  });
  t.after(() => closeServer(app.server));
  const post = async (body: unknown) => {
    const response = await fetch("http://127.0.0.1:" + app.port + "/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  };
  let conversationId: string | undefined;
  for (const strategy of STRATEGY_IDS) {
    const result = await post({ userId: "test", message: "oi", strategy, conversationId });
    assert.equal(result.status, 200); conversationId = result.body.conversationId;
    assert.equal(result.body.metrics.route, strategy);
    assert.equal(result.body.metrics.routeReason, result.body.trace.find((event: { type: string }) => event.type === "route").reason);
    assert.deepEqual(result.body.trace.filter((event: { type: string }) => event.type === "route").map((event: { route: string; override: boolean; node: string }) =>
      [event.route, event.override, event.node]), [[strategy, true, "roteador"]]);
  }
  assert.equal(decisions, 0);
  const automatic = await post({ userId: "test", message: "próximo", conversationId });
  assert.equal(automatic.status, 200); assert.equal(decisions, 1);
  assert.equal(automatic.body.metrics.llmCalls, 2); assert.equal(automatic.body.metrics.promptTokens, 8);
  assert.equal(automatic.body.trace[0].override, false);
  assert.deepEqual({ route: automatic.body.metrics.route, routeReason: automatic.body.metrics.routeReason },
    { route: automatic.body.trace[0].route, routeReason: automatic.body.trace[0].reason });
});
test("HTTP rejeita strategy inválido antes de recall e override local retorna 422", async t => {
  let recalls = 0;
  const app = await startApplication(0, { environment: { CHAT_MODE: "local" }, opsPath: ":memory:",
    memoryStore: { ...emptyMemory, async recall() { recalls++; return []; } } });
  t.after(() => closeServer(app.server));
  for (const strategy of [null, "", "router", 1, {}, [], "react"]) {
    const response = await fetch("http://127.0.0.1:" + app.port + "/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "test", message: "oi", strategy }) });
    assert.equal(response.status, strategy === "react" ? 422 : 400);
    const body = await response.json();
    if (strategy === "react") assert.equal(body.error.code, "CHAT_STRATEGY_UNAVAILABLE");
  }
  assert.equal(recalls, 0);
});
test("HTTP roteamento inválido esgota em 503 sanitizado sem persistir o par", async t => {
  const store = new SqliteConversationStore(":memory:"), id = store.create().id;
  const app = await startApplication(0, { environment, conversationStore: store, opsPath: ":memory:", memoryStore: emptyMemory,
    learningOptions: { enabled: false }, summaryOptions: { enabled: false },
    modelClient: { async complete() { throw new Error("Não executar"); } },
    routeModel: { async decide() { return { decision: { route: "segredo upstream" }, promptTokens: null }; } },
  });
  t.after(async () => { await closeServer(app.server); store.close(); });
  const response = await fetch("http://127.0.0.1:" + app.port + "/chat", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId: "test", message: "oi", conversationId: id }) });
  assert.equal(response.status, 503);
  assert.doesNotMatch(JSON.stringify(await response.json()), /segredo upstream|fake/);
  assert.deepEqual(store.lastMessages(id, 10), []);
});
