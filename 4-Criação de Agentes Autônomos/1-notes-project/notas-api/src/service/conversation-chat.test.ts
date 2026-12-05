import { emptyMemory } from "../memory/testing.js";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { SqliteConversationStore } from "../store/sqlite-conversation-store.js";
import { ConversationChat } from "./conversation-chat.js";
import { type StrategyInput, type StrategyResult } from "./chat-contracts.js";
import { ConversationNotFoundError } from "../domain/conversation.js";
import { ValidationError } from "../domain/errors.js";

const answer: StrategyResult = { answer: "  resposta preservada  ", action: null, data: null, mode: "local", metrics: { tokens: 7, historyMessages: 999 } };

test("runChat injeta histórico antes do turno, compõe atual uma vez e preserva métricas", async t => {
  const store = new SqliteConversationStore(":memory:");
  t.after(() => store.close());
  const calls: StrategyInput[] = [];
  const chat = new ConversationChat(store, { run: input => { calls.push(structuredClone(input)); return answer; } }, emptyMemory);
  const first = await chat.runChat({ userId: "test-user", message: " um " });
  assert.deepEqual(first.metrics, { tokens: 7, historyMessages: 0, recalledMemories: 0, summaryCalls: 0, summaryPromptTokens: 0, summaryStatus: 'disabled', contextPruning: { summaryLinesDropped: 0, historyMessagesDropped: 0, memoriesDropped: 0 } });
  const second = await chat.respond({ userId: "test-user", message: "dois", conversationId: first.conversationId });
  assert.equal(second.conversationId, first.conversationId);
  assert.equal(second.metrics.historyMessages, 2);
  assert.deepEqual(calls[1].preparedContext.messages.slice(1).map(row => row.message), [
    { role: "user", content: "um" }, { role: "assistant", content: answer.answer }, { role: "user", content: "dois" },
  ]);
  assert.equal(store.lastMessages(first.conversationId, 100).length, 4);
  for (let i = 0; i < 6; i++) await chat.runChat({ userId: "test-user", message: "extra " + i, conversationId: first.conversationId });
  const before = store.lastMessages(first.conversationId, 100);
  assert.equal(before.length, 16);
  const next = await chat.runChat({ userId: "test-user", message: "atual", conversationId: first.conversationId });
  assert.equal(next.metrics.historyMessages, 8);
  assert.deepEqual(calls.at(-1)?.history, before.slice(-8).map(({ role, content }) => ({ role, content })));
  assert.equal(calls.at(-1)!.preparedContext.messages.filter(row => row.message.content === "atual").length, 1);
  assert.equal(store.lastMessages(first.conversationId, 100).length, 18);
  const other = await chat.runChat({ userId: "test-user", message: "outra" });
  assert.notEqual(other.conversationId, first.conversationId);
  assert.deepEqual(calls.at(-1)?.history, []);
});

test("entradas inválidas e UUID inexistente não criam conversa nem chamam estratégia", async t => {
  const store = new SqliteConversationStore(":memory:");
  t.after(() => store.close());
  let creates = 0, calls = 0;
  const create = store.create.bind(store);
  store.create = () => { creates++; return create(); };
  const chat = new ConversationChat(store, { run: () => { calls++; return answer; } }, emptyMemory);
  await assert.rejects(chat.runChat({ userId: "test-user", message: "oi", conversationId: null }), ValidationError);
  await assert.rejects(chat.runChat({ userId: "test-user", message: "oi", extra: true }), ValidationError);
  await assert.rejects(chat.runChat({ userId: "test-user", message: "oi", conversationId: randomUUID() }), ConversationNotFoundError);
  assert.equal(creates, 0); assert.equal(calls, 0);
});

test("fake assíncrono resolve; falhas síncronas/assíncronas e respostas inválidas não gravam", async t => {
  const store = new SqliteConversationStore(":memory:");
  t.after(() => store.close());
  const id = store.create().id;
  const success = new ConversationChat(store, { run: async () => answer }, emptyMemory);
  await success.runChat({ userId: "test-user", message: "ok", conversationId: id });
  const before = store.lastMessages(id, 100);
  const failures = [
    () => { throw new Error("falha"); },
    async () => { throw new Error("falha async"); },
    () => ({ ...answer, answer: " " }),
    () => { const { data, ...missing } = answer; return missing as StrategyResult; },
  ];
  for (const run of failures) {
    await assert.rejects(new ConversationChat(store, { run }, emptyMemory).runChat({ userId: "test-user", message: "falha", conversationId: id }));
    assert.deepEqual(store.lastMessages(id, 100), before);
  }
  let createdId = "";
  const original = store.create.bind(store);
  store.create = () => { const c = original(); createdId = c.id; return c; };
  await assert.rejects(new ConversationChat(store, { run: failures[0] }, emptyMemory).runChat({ userId: "test-user", message: "nova" }));
  assert.deepEqual(store.lastMessages(createdId, 12), []);
});
