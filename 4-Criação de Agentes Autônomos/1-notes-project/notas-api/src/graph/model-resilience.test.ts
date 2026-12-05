import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createChatApplication, type ChatApplicationOptions } from "../chat-application.js";
import { createOpsApplication } from "../ops-application.js";
import { SqliteConversationStore } from "../store/sqlite-conversation-store.js";
import { emptyMemory } from "../memory/testing.js";
import { adapters, completion, type Wire, ManualClock, flushUntil } from "../llm/resilience-testing.js";
import { getFallbackDiagnostics, ModelUnavailableError, LlmProviderError, ChatTimeoutError } from "../domain/llm.js";
import type { StrategyId } from "../domain/chat-routing.js";
import { formatChatFailure } from "../chat-metrics.js";

const environment = { CHAT_MODE: "llm", OPENROUTER_API_KEY: "fake", OPENROUTER_MODEL: "p", OPENROUTER_MODEL_FALLBACK: "b" };
function setup(t: TestContext, handler: (wire: Wire) => Response | Promise<Response>, options: ChatApplicationOptions = {}) {
  const ops = createOpsApplication({ path: ":memory:" }), store = new SqliteConversationStore(":memory:");
  let recalls = 0;
  const app = createChatApplication(ops.tools, { environment, conversationStore: store,
    memoryStore: { ...emptyMemory, async recall() { recalls++; return []; } },
    summaryOptions: { enabled: false }, learningOptions: { enabled: false }, modelFactory: adapters(handler), ...options });
  t.after(() => { app.close(); store.close(); ops.close(); });
  return { app, ops, store, get recalls() { return recalls; } };
}
function origin(wire: Wire, strategy: StrategyId) {
  if (wire.response_format) return "roteador";
  const last = wire.messages.at(-1)?.content ?? "";
  if (last.includes("plano operacional")) return "planExecute";
  if (last.includes("Revise o rascunho")) return "revisar";
  return strategy === "planExecute" ? "executarPlano" : strategy;
}
for (const [node, strategy] of [["roteador", "react"], ["react", "react"], ["planExecute", "planExecute"], ["executarPlano", "planExecute"], ["reflect", "reflect"], ["revisar", "reflect"]] as const) {
  test("fallback node and final identity are causal: " + node, async t => {
    const fixture = setup(t, wire => {
      const bad = wire.model === "p" && origin(wire, strategy) === node;
      return completion(wire.response_format ? JSON.stringify({ route: bad ? "bad" : strategy }) : bad ? "" : "answer " + wire.model, "actual/" + wire.model);
    });
    const result = await fixture.app.chat.respond({ userId: "test", message: "oi", ...(node === "roteador" ? {} : { strategy }) });
    const fallbacks = result.trace!.filter(event => event.type === "fallback");
    assert.equal(fallbacks.length, 1); assert.equal(fallbacks[0].node, node);
    assert.equal(fallbacks[0].inferenceId, ["executarPlano", "revisar"].includes(node) ? 2 : 1);
    assert.equal(result.metrics.modelUsed, "actual/" + (["roteador", "planExecute", "reflect"].includes(node) ? "p" : "b"));
    const types = result.trace!.map(event => event.type);
    assert.ok(types.indexOf("fallback") < types.indexOf(node === "roteador" ? "route" : "answer"));
    assert.equal(result.metrics.promptTokens, Number(result.metrics.llmCalls) * 5); assert.equal(fixture.recalls, 1);
    assert.equal(fixture.store.lastMessages(result.conversationId, 10).length, 2);
  });
}

for (const fail of [false, true]) test("mutation is never replayed by recovery, including final exhaustion: " + fail, async t => {
  let sends = 0;
  const fixture = setup(t, wire => {
    sends++;
    if (!wire.messages.some(row => row.role === "tool")) return Response.json({ model: wire.model,
      choices: [{ finish_reason: "tool_calls", message: { role: "assistant", content: null, tool_calls: [{ id: "mutate-once", type: "function", function: {
        name: "open_incident", arguments: JSON.stringify({ title: "Teste", service_id: "checkout", severity: "medium" }) } }] } }], usage: { prompt_tokens: 5 } });
    assert.match(wire.messages.find(row => row.role === "tool")?.content ?? "", /checkout/);
    return completion(fail || wire.model === "p" ? "" : "created", wire.model);
  });
  const id = fixture.store.create().id;
  const pending = fixture.app.chat.respond({ userId: "test", conversationId: id, message: "abra um incidente medium do checkout", strategy: "react" });
  if (fail) {
    await assert.rejects(pending, error => {
      assert.ok(error instanceof ModelUnavailableError);
      assert.equal(getFallbackDiagnostics(error)?.trace.length, 1);
      assert.match(formatChatFailure(error), /fallback/); return true;
    });
    assert.equal(fixture.store.lastMessages(id, 10).length, 0);
  } else {
    const result = await pending; assert.equal(result.metrics.toolCalls, 1); assert.equal(result.metrics.llmCalls, 3);
    assert.equal(result.metrics.modelUsed, "b");
    assert.deepEqual(result.trace!.map(event => event.type), ["route", "action", "observation", "fallback", "answer"]);
  }
  assert.equal(sends, 3); assert.equal(fixture.ops.store.listIncidents("all").length, 1);
});

test("concurrent turns isolate fallback identity and diagnostics", async t => {
  let release!: () => void, waiting = false;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  const fixture = setup(t, async wire => {
    const user = wire.messages.find(row => row.role === "user")?.content ?? "";
    if (wire.model === "p") return completion("", "p");
    if (user === "A") { waiting = true; await blocked; }
    return completion(user, "actual-" + user, user === "A" ? 3 : 8);
  });
  const first = fixture.app.chat.respond({ userId: "A", message: "A", strategy: "react" });
  await flushUntil(() => waiting);
  const second = await fixture.app.chat.respond({ userId: "B", message: "B", strategy: "react" });
  release(); const a = await first;
  assert.equal(a.metrics.modelUsed, "actual-A"); assert.equal(second.metrics.modelUsed, "actual-B");
  assert.equal(a.metrics.promptTokens, 8); assert.equal(second.metrics.promptTokens, 13);
  for (const result of [a, second]) {
    assert.equal(result.metrics.llmCalls, 2);
    assert.deepEqual(result.trace!.filter(event => event.type === "fallback").map(event => event.inferenceId), [1]);
  }
});

test("unknown usage on invalid output remains null after reserve success", async t => {
  const fixture = setup(t, wire => completion(wire.model === "p" ? "" : "ok", wire.model, wire.model === "p" ? null : 12));
  const result = await fixture.app.chat.respond({ userId: "test", message: "oi", strategy: "react" });
  assert.equal(result.metrics.promptTokens, null); assert.equal(result.metrics.llmCalls, 2);
  assert.ok(Number((result.metrics.contextBreakdown as { total: number }).total) > 0);
});

test("deadline after reserve starts keeps safe fallback diagnostics and 504", async t => {
  const clock = new ManualClock(); let entered = false;
  const fixture = setup(t, wire => {
    if (wire.model === "p") return completion("");
    entered = true; return new Promise<Response>(() => {});
  }, { llmOptions: { clock, limits: { timeoutMs: 200 } } });
  const pending = fixture.app.chat.respond({ userId: "test", message: "oi", strategy: "react" });
  const rejected = assert.rejects(pending, error => {
    assert.ok(error instanceof ChatTimeoutError); assert.equal(getFallbackDiagnostics(error)?.trace.length, 1); return true;
  });
  await flushUntil(() => entered); clock.advance(200); await rejected;
  assert.equal(clock.timers.size, 0);
});

test("terminal reserve preserves its provider error and safe CLI activation diagnostic", async t => {
  const fixture = setup(t, wire => wire.model === "p" ? completion("") : Response.json({ error: { message: "private-upstream" } }, { status: 401 }));
  await assert.rejects(fixture.app.chat.respond({ userId: "test", message: "oi", strategy: "react" }), error => {
    assert.ok(error instanceof LlmProviderError && !(error instanceof ModelUnavailableError));
    const output = formatChatFailure(error); assert.match(output, /fallback/); assert.doesNotMatch(output, /private-upstream|cause|stack/); return true;
  });
});

test("summary and learning keep their auxiliary client without inheriting graph retries", async t => {
  let summaries = 0, learnings = 0;
  const models: string[] = [];
  const fixture = setup(t, wire => { models.push(wire.model); return completion(wire.model === "p" ? "" : "ok", wire.model); }, {
    modelClient: {
      async complete() { throw new Error("graph must use its explicit modelFactory"); },
      async completeStructuredDetailed() { summaries++; throw new LlmProviderError({ reason: "upstream", disposition: "retry" }); },
      async completeStructured() { learnings++; return { hasLearning: false, fact: null }; },
    },
    summaryOptions: { enabled: true, onDiagnostic() {}, onSummaryEvent() {} }, learningOptions: { enabled: true },
  });
  const id = fixture.store.create().id;
  for (let i = 0; i < 8; i++) fixture.store.append(id, [{ role: "user", content: "fato " + i }, { role: "assistant", content: "ok " + i }]);
  const result = await fixture.app.chat.respond({ userId: "test", conversationId: id, message: "Prefiro relatórios curtos", strategy: "react" });
  await fixture.app.learning?.drain();
  assert.equal(summaries, 1); assert.equal(learnings, 1); assert.deepEqual(models, ["p", "b"]);
  assert.equal(result.metrics.llmCalls, 2); assert.equal(result.metrics.summaryCalls, 1);
  assert.equal(result.metrics.summaryStatus, "failed"); assert.equal(result.metrics.modelUsed, "b");
  assert.equal(result.trace!.filter(event => event.type === "fallback").length, 1);
});
