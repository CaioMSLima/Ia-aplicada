import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { startApplication } from "../index.js";
import { closeServer } from "./server.js";
import { SqliteConversationStore } from "../store/sqlite-conversation-store.js";
import type { StrategyInput, StrategyResult } from "../service/chat-contracts.js";

test("HTTP aguarda estratégia, retoma conversa e valida erros antes dos efeitos", async t => {
  const db = new DatabaseSync(":memory:");
  const store = new SqliteConversationStore(db);
  const calls: StrategyInput[] = [];
  let failure = false;
  let invalid = false;
  const app = await startApplication(0, { opsPath: ":memory:", conversationStore: store, strategy: {
    async run(input) {
      calls.push(structuredClone(input));
      await Promise.resolve();
      if (failure) throw new Error("detalhe interno");
      if (invalid) return { answer: "" } as StrategyResult;
      return { answer: "ok", action: null, data: null, mode: "local", metrics: { duration: 3 } };
    },
  } });
  t.after(async () => { try { await closeServer(app.server); } finally { store.close(); db.close(); } });
  const post = async (body: unknown) => {
    const response = await fetch("http://127.0.0.1:" + app.port + "/chat", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body && typeof body === "object" ? { userId: "test-user", ...body } : body), signal: AbortSignal.timeout(5000),
    });
    return { status: response.status, body: await response.json() };
  };
  const first = await post({ userId: "test-user", message: "um" });
  assert.equal(first.status, 200);
  assert.equal(first.body.answer, "ok");
  assert.deepEqual(first.body.metrics, { duration: 3, historyMessages: 0, recalledMemories: 0, summaryCalls: 0, summaryPromptTokens: 0, summaryStatus: 'disabled', contextPruning: { summaryLinesDropped: 0, historyMessagesDropped: 0, memoriesDropped: 0 } });
  const id = first.body.conversationId;
  const second = await post({ userId: "test-user", message: "dois", conversationId: id });
  assert.equal(second.body.conversationId, id);
  assert.equal(second.body.metrics.historyMessages, 2);
  assert.deepEqual(calls[1].history, [{ role: "user", content: "um" }, { role: "assistant", content: "ok" }]);
  for (let i = 0; i < 6; i++) await post({ userId: "test-user", message: "extra" + i, conversationId: id });
  const limited = await post({ userId: "test-user", message: "janela", conversationId: id });
  assert.equal(limited.body.metrics.historyMessages, 8);
  assert.equal(calls.at(-1)?.history.length, 8);
  assert.equal(store.lastMessages(id, 100).length, 18);
  const other = await post({ userId: "test-user", message: "outra" });
  assert.notEqual(other.body.conversationId, id);
  assert.equal(other.body.metrics.historyMessages, 0);
  const count = calls.length;
  const rows = db.prepare("SELECT count(*) AS n FROM messages").get()?.n;
  const conversations = db.prepare("SELECT count(*) AS n FROM conversations").get()?.n;
  for (const conversationId of [null, "", "errado", 1]) {
    const response = await post({ userId: "test-user", message: "inválida", conversationId });
    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, "VALIDATION_ERROR");
  }
  assert.equal((await post({ userId: "test-user", message: "oi", extra: true })).status, 400);
  const absent = await post({ userId: "test-user", message: "oi", conversationId: randomUUID() });
  assert.equal(absent.status, 404);
  assert.equal(absent.body.error.code, "CONVERSATION_NOT_FOUND");
  assert.equal(calls.length, count);
  assert.equal(db.prepare("SELECT count(*) AS n FROM messages").get()?.n, rows);
  assert.equal(db.prepare("SELECT count(*) AS n FROM conversations").get()?.n, conversations);

  failure = true;
  const failed = await post({ userId: "test-user", message: "falha", conversationId: id });
  assert.equal(failed.status, 500);
  assert.equal(failed.body.error.code, "INTERNAL_ERROR");
  assert.doesNotMatch(JSON.stringify(failed.body), /detalhe interno/);
  failure = false; invalid = true;
  assert.equal((await post({ userId: "test-user", message: "inválida", conversationId: id })).status, 500);
  invalid = false;
  db.exec(`CREATE TRIGGER fail_assistant BEFORE INSERT ON messages WHEN NEW.role = 'assistant'
    BEGIN SELECT RAISE(ABORT, 'SQL secreto'); END`);
  const storage = await post({ userId: "test-user", message: "rollback", conversationId: id });
  assert.equal(storage.status, 500);
  assert.equal(storage.body.error.code, "CONVERSATION_STORAGE_ERROR");
  assert.doesNotMatch(JSON.stringify(storage.body), /SQL secreto/);
  assert.equal(db.prepare("SELECT count(*) AS n FROM messages").get()?.n, rows);
});

test("histórico de abertura não executa ferramenta novamente no modo local", async t => {
  const store = new SqliteConversationStore(":memory:");
  const app = await startApplication(0, { opsPath: ":memory:", conversationStore: store });
  t.after(async () => { try { await closeServer(app.server); } finally { store.close(); } });
  const send = async (message: string, conversationId?: string) => {
    const response = await fetch("http://127.0.0.1:" + app.port + "/chat", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: "test-user", message, conversationId }),
    });
    assert.equal(response.status, 200); return response.json();
  };
  const opened = await send("abra um incidente medium do checkout");
  const listed = await send("liste todos os incidentes", opened.conversationId);
  assert.equal(listed.action, "list_incidents");
  assert.equal(listed.data.length, 1);
  assert.equal(listed.data[0].id, opened.data.id);
  assert.equal(listed.metrics.historyMessages, 2);
});
