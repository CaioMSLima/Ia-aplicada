import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { SqliteConversationStore } from "./sqlite-conversation-store.js";
import { ConversationNotFoundError, ConversationStorageError } from "../domain/conversation.js";
import { ValidationError } from "../domain/errors.js";

test("SQLite conserva ordem com timestamps iguais, janela e isolamento", t => {
  const store = new SqliteConversationStore(":memory:", { now: () => "2026-10-26T00:00:00.000Z" });
  t.after(() => store.close());
  const first = store.create(), other = store.create();
  assert.notEqual(first.id, other.id);
  assert.deepEqual(store.lastMessages(first.id, 12), []);
  for (let i = 0; i < 8; i++) {
    store.append(first.id, [{ role: "user", content: "user " + i }, { role: "assistant", content: "answer " + i }]);
    store.append(other.id, [{ role: "user", content: "outro" }, { role: "assistant", content: "outra" }]);
  }
  const all = store.lastMessages(first.id, 100);
  assert.equal(all.length, 16);
  assert.deepEqual(store.lastMessages(first.id, 12), all.slice(-12));
  assert.ok(all.every(row => row.conversationId === first.id));
  assert.equal(new Set(all.map(row => row.createdAt)).size, 1);
  assert.equal(new Set(all.map(row => row.id)).size, 16);
  assert.ok(all.every((row, i) => i === 0 || row.seq > all[i - 1].seq));
  assert.throws(() => store.lastMessages(randomUUID(), 12), ConversationNotFoundError);
  assert.throws(() => store.lastMessages(first.id, 0), ValidationError);
  assert.throws(() => store.append(randomUUID(), [{ role: "user", content: "oi" }, { role: "assistant", content: "ok" }]), ConversationNotFoundError);
  store.close(); store.close();
  assert.throws(() => store.create(), ConversationStorageError);
});

test("SQLite rollback real no segundo INSERT preserva turno anterior e permite recuperação", t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const store = new SqliteConversationStore(db);
  const id = store.create().id;
  const pair = [{ role: "user", content: "oi" }, { role: "assistant", content: "ok" }] as const;
  store.append(id, pair);
  const before = store.lastMessages(id, 100);
  db.exec(`CREATE TRIGGER fail_assistant BEFORE INSERT ON messages WHEN NEW.role = 'assistant'
    BEGIN SELECT RAISE(ABORT, 'falha de teste'); END`);
  assert.throws(() => store.append(id, pair), ConversationStorageError);
  assert.deepEqual(store.lastMessages(id, 100), before);
  db.exec("DROP TRIGGER fail_assistant");
  store.append(id, pair);
  assert.equal(store.lastMessages(id, 100).length, 4);
  store.close(); store.close();
  assert.equal(db.prepare("SELECT count(*) AS n FROM messages").get()?.n, 4);
  const reopened = new SqliteConversationStore(db);
  assert.equal(reopened.lastMessages(id, 100).length, 4);
  reopened.close();
});

test("constraints compartilhadas rejeitam papel inválido e conversa ausente", t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const store = new SqliteConversationStore(db);
  const id = store.create().id;
  const insert = db.prepare("INSERT INTO messages (id, conversation_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)");
  assert.throws(() => insert.run(randomUUID(), id, "system", "oi", "agora"));
  assert.throws(() => insert.run(randomUUID(), randomUUID(), "user", "oi", "agora"));
  assert.throws(() => insert.run(randomUUID(), id, "user", "", "agora"));
  assert.deepEqual(store.lastMessages(id, 12), []);
  store.close();
});

test("falha de inicialização não fecha conexão externa nem deixa transação aberta", t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec("CREATE TABLE messages (unexpected TEXT)");
  assert.throws(() => new SqliteConversationStore(db), ConversationStorageError);
  db.exec("BEGIN IMMEDIATE; ROLLBACK");
  assert.equal(db.prepare("SELECT 1 AS value").get()?.value, 1);
});
