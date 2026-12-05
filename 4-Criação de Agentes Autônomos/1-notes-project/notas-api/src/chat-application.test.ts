import { emptyMemory } from "./memory/testing.js";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createChatApplication } from "./chat-application.js";
import { createOpsApplication } from "./ops-application.js";
import { SqliteConversationStore } from "./store/sqlite-conversation-store.js";
import { MemoryStorageError } from "./domain/memory.js";
import { startApplication } from "./index.js";
import { closeServer } from "./http/server.js";

test("composição fecha Store própria, preserva injetada e não abre path com Store injetada", async t => {
  const ops = createOpsApplication({ path: ":memory:" });
  const store = new SqliteConversationStore(":memory:");
  t.after(() => { store.close(); ops.close(); });
  const external = createChatApplication(ops.tools, { path: "\0", conversationStore: store, memoryStore: emptyMemory });
  external.close(); external.close();
  assert.ok(store.create().id);
  const owned = createChatApplication(ops.tools, { path: ":memory:" });
  owned.close(); owned.close();
  await assert.rejects(owned.chat.runChat({ userId: "test-user", message: "oi" }), MemoryStorageError);
});

test("falha de startup preserva Store injetada e libera bancos próprios", async t => {
  const blocker = await startApplication(0, { opsPath: ":memory:" });
  t.after(() => closeServer(blocker.server));
  const external = new SqliteConversationStore(":memory:");
  t.after(() => external.close());
  await assert.rejects(startApplication(blocker.port, { opsPath: ":memory:", conversationStore: external }));
  assert.ok(external.create().id);
  const directory = mkdtempSync(join(tmpdir(), "chat-startup-"));
  const path = join(directory, "ops.db");
  try {
    await assert.rejects(startApplication(blocker.port, { opsPath: path }));
    // Windows não permite remover arquivo ainda aberto; prova o fechamento na falha.
    rmSync(path);
    const app = await startApplication(0, { opsPath: path });
    await closeServer(app.server);
    rmSync(path);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
