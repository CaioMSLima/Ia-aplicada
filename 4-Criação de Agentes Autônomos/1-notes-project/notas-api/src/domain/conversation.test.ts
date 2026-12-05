import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { conversationInputSchema, historyLimitSchema, turnMessagesSchema } from "./conversation.js";

test("entrada de conversa valida UUID opcional, normaliza mensagem e rejeita campos inválidos", () => {
  assert.deepEqual(conversationInputSchema.parse({ userId: "test-user", message: " oi " }), { userId: "test-user", message: "oi" });
  assert.equal(conversationInputSchema.parse({ userId: "test-user", message: "oi", conversationId: randomUUID() }).message, "oi");
  for (const input of [null, {}, { userId: "test-user", message: "" }, { userId: "test-user", message: " " }, { userId: "test-user", message: 1 },
    { userId: "test-user", message: "x".repeat(2001) }, { userId: "test-user", message: "oi", extra: 1 },
    ...[null, "", "errado", 1].map(conversationId => ({ userId: "test-user", message: "oi", conversationId }))]) {
    assert.equal(conversationInputSchema.safeParse(input).success, false);
  }
  for (const limit of [0, -1, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(historyLimitSchema.safeParse(limit).success, false);
  }
  assert.equal(turnMessagesSchema.safeParse([{ role: "user", content: "oi" }]).success, false);
  assert.equal(turnMessagesSchema.safeParse([{ role: "assistant", content: "oi" }, { role: "user", content: "oi" }]).success, false);
});
