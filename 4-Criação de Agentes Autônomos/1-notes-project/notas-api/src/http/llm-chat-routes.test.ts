import { emptyMemory } from "../memory/testing.js";
import test from "node:test";
import assert from "node:assert/strict";
import { request as httpRequest } from "node:http";
import { startApplication } from "../index.js";
import { closeServer } from "./server.js";
import { createOpsApplication } from "../ops-application.js";
import { createChatApplication } from "../chat-application.js";
import { ConversationChat } from "../service/conversation-chat.js";
import { LlmChatStrategy } from "../service/llm-chat-strategy.js";
import { SqliteConversationStore } from "../store/sqlite-conversation-store.js";
import { LlmProviderError, ChatConfigurationError } from "../domain/llm.js";
import type { ModelClient, ModelReply } from "../llm/model-client.js";
import type { ExecutionClock } from "../service/chat-execution.js";

const env = { CHAT_MODE: "llm", OPENROUTER_API_KEY: "fake-key", OPENROUTER_MODEL: "fake-model" };
test("HTTP llm recorda nome via fake, limita histórico e isola conversas", async t => {
  const store = new SqliteConversationStore(":memory:");
  const sizes: number[] = [];
  const client: ModelClient = { async complete(request) {
    const messages = request.messages.filter(m => m.role !== "system");
    sizes.push(messages.length - 1);
    const name = messages.some(m => m.content?.includes("me chame de Caio"));
    return { kind: "final", content: name ? "Seu nome é Caio." : "Não sei seu nome.", usage: { promptTokens: 23 } };
  } };
  const app = await startApplication(0, { opsPath: ":memory:", conversationStore: store, environment: env, modelClient: client });
  t.after(async () => { try { await closeServer(app.server); } finally { store.close(); } });
  const post = async (message: string, conversationId?: string) => {
    const response = await fetch("http://127.0.0.1:" + app.port + "/chat", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "test-user", message, conversationId, strategy: "react" }),
    });
    assert.equal(response.status, 200); return response.json();
  };
  const first = await post("me chame de Caio");
  const second = await post("qual é meu nome?", first.conversationId);
  assert.equal(second.answer, "Seu nome é Caio.");
  assert.equal(second.conversationId, first.conversationId);
  assert.equal(second.mode, "llm");
  assert.equal(second.metrics.historyMessages, 2);
  assert.equal(second.metrics.llmCalls, 1);
  assert.equal(second.metrics.toolCalls, 0);
  assert.equal(second.metrics.promptTokens, 23);
  assert.equal(second.metrics.contextBreakdown.estimated, true);
  assert.equal(second.metrics.contextBreakdown.scope, "turn");
  assert.ok(second.metrics.contextBreakdown.history > 0);
  assert.equal(second.metrics.contextBreakdown.toolMessages, 0);
  assert.ok(second.trace.length);
  assert.equal(second.action, null); assert.equal(second.data, null);
  const other = await post("qual é meu nome?");
  assert.equal(other.answer, "Não sei seu nome.");
  for (let i = 0; i < 6; i++) await post("extra " + i, first.conversationId);
  assert.equal(store.lastMessages(first.conversationId, 100).length, 16);
  const limited = await post("janela", first.conversationId);
  assert.equal(limited.metrics.historyMessages, 8);
  assert.equal(sizes.at(-1), 8);
  assert.equal(store.lastMessages(first.conversationId, 100).length, 18);
});

test("HTTP traduz erros upstream, timeout e limite sem persistir par", async t => {
  for (const kind of ["provider", "timeout", "limit"] as const) {
    const store = new SqliteConversationStore(":memory:");
    const id = store.create().id;
    let fire: (() => void) | undefined;
    let begin!: () => void;
    const ready = new Promise<void>(yes => { begin = yes; });
    const clock: ExecutionClock = { now: () => 0, schedule: callback => { fire = callback; return () => {}; } };
    const client: ModelClient = { async complete() {
      begin();
      if (kind === "provider") throw new LlmProviderError();
      if (kind === "timeout") return new Promise(() => {});
      return { kind: "tools", message: { role: "assistant", content: null, tool_calls: [{ id: "one", type: "function", function: { name: "list_alerts", arguments: "{}" } }] } };
    } };
    const app = await startApplication(0, { opsPath: ":memory:", environment: env, modelClient: client, conversationStore: store,
      llmOptions: { clock, limits: { maxLlmCalls: 1 } } });
    try {
      const responsePromise = fetch("http://127.0.0.1:" + app.port + "/chat", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "test-user", message: "liste alertas", conversationId: id, strategy: "react" }),
      });
      await ready; if (kind === "timeout") fire!();
      const response = await responsePromise;
      assert.equal(response.status, kind === "provider" ? 502 : kind === "timeout" ? 504 : 422);
      const error = await response.json();
      assert.doesNotMatch(JSON.stringify(error), /fake-key/);
      assert.deepEqual(store.lastMessages(id, 12), []);
    } finally { await closeServer(app.server); store.close(); }
  }
});

test("falha depois de abrir incidente mantém efeito sem par/retry", async t => {
  const ops = createOpsApplication({ path: ":memory:" });
  const store = new SqliteConversationStore(":memory:");
  t.after(() => { ops.close(); store.close(); });
  const id = store.create().id;
  let calls = 0;
  const client: ModelClient = { async complete() {
    if (++calls > 1) throw new LlmProviderError();
    return { kind: "tools", message: { role: "assistant", content: null, tool_calls: [{
      id: "open", type: "function", function: { name: "open_incident", arguments: '{"title":"teste","service_id":"checkout","severity":"medium"}' },
    }] } };
  } };
  await assert.rejects(new ConversationChat(store, new LlmChatStrategy(client, ops.tools), emptyMemory).runChat({ userId: "test-user", message: "abra um incidente medium do checkout", conversationId: id }), LlmProviderError);
  assert.equal(calls, 2);
  assert.equal(ops.store.listIncidents("all").length, 1);
  assert.deepEqual(store.lastMessages(id, 12), []);
});

test("injeção de estratégia prevalece sobre configuração, modo local dispensa cliente", async t => {
  const ops = createOpsApplication({ path: ":memory:" });
  t.after(() => ops.close());
  const environment = { get CHAT_MODE(): string { throw new Error("não ler"); } };
  const app = createChatApplication(ops.tools, { path: ":memory:", environment,
    strategy: { run: () => ({ answer: "fake", action: null, data: null, mode: "local" }) } });
  try { assert.equal((await app.chat.runChat({ userId: "test-user", message: "oi" })).answer, "fake"); } finally { app.close(); }
  const local = createChatApplication(ops.tools, { path: ":memory:", environment: {}, modelClient: { complete: async () => { throw new Error("não chamar"); } } });
  try { assert.equal((await local.chat.runChat({ userId: "test-user", message: "liste serviços" })).mode, "local"); } finally { local.close(); }
  assert.throws(() => createChatApplication(ops.tools, { environment: { CHAT_MODE: "llm" } }), ChatConfigurationError);
});

for (const shutdown of [false, true]) {
  test(shutdown ? "shutdown cancela turnos antes de fechar recursos" : "desconexão cancela modelo sem executar ferramenta tardia", async () => {
    const store = new SqliteConversationStore(":memory:");
    const id = store.create().id;
    let begin!: () => void, resolve!: (value: ModelReply) => void;
    let signal: AbortSignal | undefined;
    const ready = new Promise<void>(yes => { begin = yes; });
    const client: ModelClient = { complete(_request, options) {
      signal = options.signal; begin(); return new Promise(yes => { resolve = yes; });
    } };
    const app = await startApplication(0, { opsPath: ":memory:", environment: env, modelClient: client, conversationStore: store });
    let closed = false;
    try {
      const req = httpRequest({ host: "127.0.0.1", port: app.port, path: "/chat", method: "POST", headers: { "Content-Type": "application/json" } });
      req.on("error", () => {});
      req.end(JSON.stringify({ userId: "test-user", message: "abra um incidente medium do checkout", conversationId: id, strategy: "react" }));
      await ready;
      const aborted = new Promise<void>(yes => signal!.addEventListener("abort", () => yes(), { once: true }));
      if (shutdown) { await closeServer(app.server); closed = true; } else req.destroy();
      await aborted;
      resolve({ kind: "tools", message: { role: "assistant", content: null, tool_calls: [{
        id: "late", type: "function", function: { name: "open_incident", arguments: '{"title":"late","service_id":"checkout","severity":"medium"}' },
      }] } });
      await new Promise(setImmediate);
      assert.deepEqual(store.lastMessages(id, 12), []);
      assert.equal(signal?.aborted, true);
    } finally { if (!closed) await closeServer(app.server); store.close(); }
  });
}

test("HTTP llm abre uma vez e consulta o mesmo incidente na continuação sem replay", async t => {
  const store = new SqliteConversationStore(":memory:");
  let round = 0, openedId = "";
  const client: ModelClient = { async complete(request) {
    round++;
    if (round === 1 || round === 3) return {
      kind: "tools", message: { role: "assistant", content: null, tool_calls: [{
        id: "call-" + round, type: "function",
        function: round === 1
          ? { name: "open_incident", arguments: '{"title":"teste HTTP","service_id":"checkout","severity":"medium"}' }
          : { name: "list_incidents", arguments: '{"status":"all"}' },
      }] },
    };
    const last = request.messages.at(-1)!;
    assert.equal(last.role, "tool");
    const observed = JSON.parse(last.content!);
    if (round === 2) { openedId = observed.id; assert.equal(observed.status, "open"); }
    else { assert.equal(observed.length, 1); assert.equal(observed[0].id, openedId); }
    return { kind: "final", content: round === 2 ? "Incidente aberto: " + openedId : "Há um incidente." };
  } };
  const app = await startApplication(0, { opsPath: ":memory:", conversationStore: store, environment: env, modelClient: client });
  t.after(async () => { try { await closeServer(app.server); } finally { store.close(); } });
  const post = async (message: string, conversationId?: string) => {
    const response = await fetch("http://127.0.0.1:" + app.port + "/chat", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "test-user", message, conversationId, strategy: "react" }),
    });
    assert.equal(response.status, 200);
    return response.json();
  };
  const opened = await post("abra um incidente medium do checkout");
  assert.equal(opened.action, "open_incident");
  assert.equal(opened.data.id, openedId);
  assert.equal(opened.metrics.toolCalls, 1);
  const listed = await post("liste todos os incidentes", opened.conversationId);
  assert.equal(listed.action, "list_incidents");
  assert.equal(listed.data.length, 1);
  assert.equal(listed.metrics.historyMessages, 2);
  assert.equal(listed.metrics.llmCalls, 2);
  assert.equal(round, 4);
});
