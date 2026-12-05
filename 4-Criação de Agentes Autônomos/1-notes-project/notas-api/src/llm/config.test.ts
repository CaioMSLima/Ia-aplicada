import test from "node:test";
import assert from "node:assert/strict";
import { resolveChatConfig } from "./config.js";
import { ChatConfigurationError, executionLimitsSchema } from "../domain/llm.js";
import type { ChatEnvironment } from "./config.js";
import { prepareStartupEnvironment, startApplication } from "../index.js";
import { preflightChatApplication, createChatApplication } from "../chat-application.js";

test("configuração local não lê chave/modelo e erros não expõem valores", () => {
  const env = { get OPENROUTER_API_KEY(): string { throw new Error("não ler"); } };
  assert.deepEqual(resolveChatConfig(env), { mode: "local" });
  for (const input of [
    { CHAT_MODE: "segredo" }, { CHAT_MODE: "llm" },
    { CHAT_MODE: "llm", OPENROUTER_API_KEY: " " },
    { CHAT_MODE: "llm", OPENROUTER_API_KEY: "private-key" },
  ]) {
    assert.throws(() => resolveChatConfig(input), error => error instanceof ChatConfigurationError && !error.message.includes("private-key") && !error.message.includes("segredo"));
  }
  assert.deepEqual(resolveChatConfig({ CHAT_MODE: "llm", OPENROUTER_API_KEY: " key ", OPENROUTER_MODEL: " model " }), { mode: "llm", apiKey: "key", model: "model" });
  for (const maxLlmCalls of [0, 11, -1, 1.5]) assert.equal(executionLimitsSchema.safeParse({ maxLlmCalls, maxToolCalls: 20, timeoutMs: 100 }).success, false);
});

test("fallback is optional, normalized, distinct and validated without leaking input", async () => {
  const env = { CHAT_MODE: "llm", OPENROUTER_API_KEY: "key", OPENROUTER_MODEL: "primary" };
  assert.deepEqual(resolveChatConfig({ ...env, OPENROUTER_MODEL_FALLBACK: " reserve " }), { mode: "llm", apiKey: "key", model: "primary", modelFallback: "reserve" });
  for (const value of ["", "  ", " primary ", null, 3, {}]) {
    const invalid = { ...env, OPENROUTER_MODEL_FALLBACK: value } as unknown as ChatEnvironment;
    assert.throws(() => resolveChatConfig(invalid), ChatConfigurationError);
    await assert.rejects(startApplication(0, { environment: invalid, opsPath: 'nonexistent-parent/should-not-create.db' }), ChatConfigurationError);
    assert.throws(() => createChatApplication({} as Parameters<typeof createChatApplication>[0], { environment: invalid }), ChatConfigurationError);
  }
  assert.deepEqual(resolveChatConfig({ CHAT_MODE: "local", get OPENROUTER_MODEL_FALLBACK(): string { throw new Error("do not read"); } }), { mode: "local" });
  const prepared = await prepareStartupEnvironment({ ...env, OPENROUTER_MODEL_FALLBACK: "reserve" });
  assert.equal(prepared.OPENROUTER_MODEL_FALLBACK, "reserve");
  await assert.rejects(prepareStartupEnvironment({ ...env, OPENROUTER_MODEL_FALLBACK: " " }), ChatConfigurationError);
  assert.throws(() => preflightChatApplication({ environment: { ...env, OPENROUTER_MODEL_FALLBACK: "reserve" }, modelClient: { async complete() { throw new Error("never call"); } } }), ChatConfigurationError);
});
