import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createChatApplication } from "../chat-application.js";
import { createOpsApplication } from "../ops-application.js";
import { SqliteConversationStore } from "../store/sqlite-conversation-store.js";
import { emptyMemory } from "../memory/testing.js";
import type { ModelClient, ModelReply, ModelRequest } from "../llm/model-client.js";
import type { RouteModel } from "../llm/route-model.js";
import { STRATEGY_IDS, ROUTE_REASONS, ChatStrategyUnavailableError, type StrategyId } from "../domain/chat-routing.js";
import { ChatExecutionLimitError, ChatTimeoutError, LlmProviderError, traceEventSchema } from "../domain/llm.js";
import { ValidationError } from "../domain/errors.js";
import type { ExecutionClock } from "../service/chat-execution.js";
import { ROUTER_PROMPT, STRATEGY_CATALOG } from "../service/chat-router.js";
import { createProductionGraph } from "./production-GraniteSpeechProcessor.js";
import { ChatExecution } from "../service/chat-execution.js";

const env = { CHAT_MODE: "llm", OPENROUTER_API_KEY: "fake-key", OPENROUTER_MODEL: "fake-model" };
const final = (content = "Resposta final."): ModelReply => ({ kind: "final", content, usage: { promptTokens: 11 } });
const tool = (id: string, name = "list_services", args = "{}"): ModelReply => ({ kind: "tools", usage: { promptTokens: 11 },
  message: { role: "assistant", content: null, tool_calls: [{ id, type: "function", function: { name, arguments: args } }] } });
function router(route: StrategyId, tokens: number | null = 7): RouteModel {
  return { async decide(messages, options) {
    assert.equal(messages.at(-1)?.message.content, ROUTER_PROMPT);
    for (const id of STRATEGY_IDS) assert.ok(ROUTER_PROMPT.includes("| " + id + " |"));
    options.meter.recordInput(messages, []);
    return { decision: { route, reason: "motivo livre que não deve aparecer no trace" }, promptTokens: tokens };
  } };
}
const forbiddenRouter: RouteModel = { async decide() { throw new Error("Override não pode chamar roteador."); } };
test("catálogo e tabela têm exatamente o domínio público e são imutáveis", () => {
  assert.deepEqual(Object.keys(STRATEGY_CATALOG), [...STRATEGY_IDS]);
  assert.ok(Object.isFrozen(STRATEGY_CATALOG));
  for (const id of STRATEGY_IDS) {
    assert.ok(Object.isFrozen(STRATEGY_CATALOG[id]));
    assert.equal(ROUTER_PROMPT.split("| " + id + " |").length, 2);
    assert.ok(ROUTER_PROMPT.includes(STRATEGY_CATALOG[id].example));
  }
});
test("topologia contém contexto/roteador e passos reais de plano, revisão e ferramentas", async t => {
  const ops = createOpsApplication({ path: ":memory:" }), execution = new ChatExecution();
  t.after(() => { execution.close(); ops.close(); });
  const { graph } = createProductionGraph({ userId: "test", message: "oi" }, async () => { throw new Error("não executar"); },
    { async complete() { return final(); } }, forbiddenRouter, ops.tools, execution);
  const topology = await graph.getGraphAsync();
  for (const node of ["contexto", "roteador", "react", "planExecute", "executarPlano", "reflect", "revisar", "ferramentas", "resposta"]) assert.ok(topology.nodes[node]);
  assert.ok(topology.edges.some(edge => edge.source === "contexto" && edge.target === "roteador"));
});
function setup(t: TestContext, client: ModelClient, routeModel: RouteModel = forbiddenRouter,
  limits: { maxLlmCalls?: number; maxToolCalls?: number } = {}, clock?: ExecutionClock) {
  const ops = createOpsApplication({ path: ":memory:" }), store = new SqliteConversationStore(":memory:");
  const app = createChatApplication(ops.tools, { environment: env, conversationStore: store, memoryStore: emptyMemory,
    modelClient: client, routeModel, learningOptions: { enabled: false }, summaryOptions: { enabled: false }, llmOptions: { limits, clock } });
  t.after(() => { app.close(); store.close(); ops.close(); });
  return { app, ops, store };
}
for (const route of STRATEGY_IDS) {
  test("seleção automática percorre " + route + " com métricas do roteador e conclusão única", async t => {
    const requests: ModelRequest[] = [];
    const { app, store } = setup(t, { async complete(request) { requests.push(request); return final("Etapa " + requests.length); } }, router(route));
    const response = await app.chat.respond({ userId: "test", message: "Pedido completo" });
    assert.equal(requests.length, route === "react" ? 1 : 2);
    assert.equal(response.metrics.llmCalls, requests.length + 1);
    assert.equal(response.metrics.promptTokens, 7 + 11 * requests.length);
    assert.equal(response.trace?.filter(event => event.type === "route").length, 1);
    assert.equal(response.trace?.filter(event => event.type === "answer").length, 1);
    assert.deepEqual(response.trace?.[0], { type: "route", node: "roteador", route, reason: ROUTE_REASONS[route], override: false });
    assert.equal(response.metrics.route, route);
    assert.equal(response.metrics.routeReason, ROUTE_REASONS[route]);
    assert.ok(response.trace?.every(event => traceEventSchema.safeParse(event).success));
    if (route === "planExecute") { assert.equal(requests[0].tools.length, 0); assert.match(requests[0].messages.at(-1)?.content ?? "", /plano operacional/); }
    if (route === "reflect") { assert.equal(requests[1].tools.length, 0); assert.match(requests[1].messages.at(-1)?.content ?? "", /Revise o rascunho/); }
    for (const request of requests) assert.equal(request.messages.filter(message => message.content === "Pedido completo").length, 1);
    assert.deepEqual(store.lastMessages(response.conversationId, 10).map(row => row.content), ["Pedido completo", response.answer]);
  });
  test("override " + route + " dispensa decisão e não cria chamadas fictícias", async t => {
    const { app } = setup(t, { async complete() { return final(); } });
    const response = await app.chat.respond({ userId: "test", message: "Pedido", strategy: route });
    assert.equal(response.metrics.llmCalls, route === "react" ? 1 : 2);
    assert.equal(response.metrics.promptTokens, route === "react" ? 11 : 22);
    assert.ok(response.trace?.some(event => event.type === "route" && event.route === route && event.override));
    assert.equal(response.metrics.route, route);
    assert.equal(response.metrics.routeReason, response.trace?.find(event => event.type === "route")?.reason);
  });
}
test("override é só do turno e reason privado não é exposto", async t => {
  let routes = 0;
  const { app } = setup(t, { async complete() { return final(); } }, { async decide() { routes++; return { decision: { route: "reflect", reason: "Nome privado do usuário" }, promptTokens: null }; } });
  const first = await app.chat.respond({ userId: "test", message: "primeiro", strategy: "react" });
  const next = await app.chat.respond({ userId: "test", message: "segundo", conversationId: first.conversationId });
  assert.equal(routes, 1); assert.equal(next.metrics.promptTokens, null);
  assert.ok(next.trace?.some(event => event.type === "route" && event.route === "reflect" && !event.override));
  assert.doesNotMatch(JSON.stringify(next.trace), /Nome privado/);
});
test("erro arbitrário do adaptador de roteamento vira falha sanitizada de provedor", async t => {
  const { app } = setup(t, { async complete() { throw new Error("não executar"); } }, { async decide() { throw new Error("segredo upstream"); } });
  await assert.rejects(app.chat.respond({ userId: "test", message: "oi" }), error => error instanceof LlmProviderError && !error.message.includes("segredo"));
});
test("validação de strategy e disponibilidade local antecedem recall e criação", async t => {
  const ops = createOpsApplication({ path: ":memory:" }), store = new SqliteConversationStore(":memory:");
  let effects = 0;
  const app = createChatApplication(ops.tools, { environment: { CHAT_MODE: "local" }, conversationStore: store,
    memoryStore: { ...emptyMemory, async recall() { effects++; return []; } } });
  t.after(() => { app.close(); store.close(); ops.close(); });
  for (const strategy of [null, "", "bad", 1, {}, []]) await assert.rejects(app.chat.respond({ userId: "test", message: "oi", strategy }), ValidationError);
  await assert.rejects(app.chat.respond({ userId: "test", message: "oi", strategy: "react" }), ChatStrategyUnavailableError);
  assert.equal(effects, 0);
  const result = await app.chat.respond({ userId: "test", message: "liste serviços" });
  assert.equal(result.metrics.promptTokens, 0); assert.equal(effects, 1);
  assert.deepEqual(result.trace?.map(event => event.node), ["local"]);
});
for (const decision of [{ route: "bad" }, {}, { route: "react", reason: "" }, { route: "react", extra: 1 }]) {
  test("decisão inválida falha antes de ferramentas/append: " + JSON.stringify(decision), async t => {
    let calls = 0;
    const { app, store, ops } = setup(t, { async complete() { calls++; return final(); } }, { async decide() { return { decision, promptTokens: 1 }; } });
    const id = store.create().id;
    await assert.rejects(app.chat.respond({ userId: "test", message: "abra um incidente medium do checkout", conversationId: id }), LlmProviderError);
    assert.equal(calls, 0); assert.deepEqual(store.lastMessages(id, 10), []); assert.equal(ops.store.listIncidents("all").length, 0);
  });
}
test("nós de ferramentas preservam protocolo, limites e autorização em todos os caminhos", async t => {
  for (const route of STRATEGY_IDS) {
    let round = 0;
    const args = JSON.stringify({ title: "teste", service_id: "checkout", severity: "medium" });
    const { app, ops } = setup(t, { async complete(request) {
      if (route === "planExecute" && round++ === 0) return final("1. Consultar; 2. Responder.");
      if (!request.messages.some(message => message.role === "tool")) return tool("one", "open_incident", args);
      const observation = request.messages.find(message => message.role === "tool");
      assert.match(observation?.content ?? "", /MUTATION_NOT_AUTHORIZED/);
      return final();
    } });
    const result = await app.chat.respond({ userId: "test", message: "não abra um incidente medium do checkout", strategy: route });
    assert.equal(result.metrics.toolCalls, 0); assert.equal(ops.store.listIncidents("all").length, 0);
    assert.ok(result.trace?.some(event => event.type === "observation" && event.node === "ferramentas"));
  }
});
test("um router consome o limite global; ciclo não reinicia orçamento", async t => {
  let calls = 0;
  const { app, store } = setup(t, { async complete() { return tool(String(++calls)); } }, router("react"), { maxLlmCalls: 3 });
  const id = store.create().id;
  await assert.rejects(app.chat.respond({ userId: "test", message: "liste serviços", conversationId: id }), ChatExecutionLimitError);
  assert.equal(calls, 2); assert.deepEqual(store.lastMessages(id, 10), []);
});
test("IDs repetidos num lote são rejeitados antes de qualquer mutação", async t => {
  const reply = tool("same", "open_incident", JSON.stringify({ title: "teste", service_id: "checkout", severity: "medium" }));
  assert.equal(reply.kind, "tools");
  if (reply.kind !== "tools") throw new Error();
  reply.message.tool_calls.push(reply.message.tool_calls[0]);
  const { app, ops } = setup(t, { async complete() { return reply; } });
  await assert.rejects(app.chat.respond({ userId: "test", message: "abra um incidente medium do checkout", strategy: "react" }), LlmProviderError);
  assert.equal(ops.store.listIncidents("all").length, 0);
});
test("mutação já consumida não se repete; falha final não desfaz efeito nem salva par", async t => {
  let calls = 0;
  const args = JSON.stringify({ title: "teste", service_id: "checkout", severity: "medium" });
  const { app, ops, store } = setup(t, { async complete(request) {
    if (++calls <= 2) return tool(String(calls), "open_incident", args);
    assert.match(request.messages.at(-1)?.content ?? "", /MUTATION_NOT_AUTHORIZED/);
    throw new LlmProviderError();
  } });
  const id = store.create().id;
  await assert.rejects(app.chat.respond({ userId: "test", message: "abra um incidente medium do checkout", conversationId: id, strategy: "react" }), LlmProviderError);
  assert.equal(ops.store.listIncidents("all").length, 1); assert.equal(calls, 3); assert.deepEqual(store.lastMessages(id, 10), []);
});
for (const stage of ["router", "model"] as const) {
  test("timeout em " + stage + " termina espera e descarta resposta tardia", async t => {
    let fire!: () => void, started!: () => void, finish!: () => void;
    const ready = new Promise<void>(resolve => { started = resolve; });
    const clock: ExecutionClock = { now: () => 0, schedule(callback) { fire = callback; return () => {}; } };
    const pending = () => { started(); return new Promise<void>(resolve => { finish = resolve; }); };
    const { app, store, ops } = setup(t, { async complete() { await pending(); return tool("late"); } },
      { async decide() { await pending(); return { decision: { route: "react" }, promptTokens: 1 }; } }, {}, clock);
    const id = store.create().id;
    const result = app.chat.respond({ userId: "test", message: "oi", conversationId: id, ...(stage === "model" ? { strategy: "react" } : {}) });
    await ready; fire(); await assert.rejects(result, ChatTimeoutError); finish(); await new Promise(setImmediate);
    assert.deepEqual(store.lastMessages(id, 10), []); assert.equal(ops.store.listIncidents("all").length, 0);
  });
}
test("dois turnos concorrentes isolam rota, mensagens e métricas", async t => {
  const routeModel: RouteModel = { async decide(messages) {
    const content = messages.find(row => row.source === "currentMessage")?.message.content;
    return { decision: { route: content === "A" ? "planExecute" : "reflect" }, promptTokens: content === "A" ? 5 : 7 };
  } };
  const { app } = setup(t, { async complete(request) {
    const text = request.messages.find(message => message.role === "user")?.content;
    await new Promise(setImmediate); return final(String(text));
  } }, routeModel);
  const [a, b] = await Promise.all([app.chat.respond({ userId: "a", message: "A" }), app.chat.respond({ userId: "b", message: "B" })]);
  assert.equal(a.answer, "A"); assert.equal(b.answer, "B"); assert.notEqual(a.conversationId, b.conversationId);
  assert.equal(a.metrics.promptTokens, 27); assert.equal(b.metrics.promptTokens, 29);
  assert.ok(a.trace?.some(event => event.type === "route" && event.route === "planExecute"));
  assert.ok(b.trace?.some(event => event.type === "route" && event.route === "reflect"));
});
test("plano ou revisão inválidos não executam ferramentas escondidas", async t => {
  for (const strategy of ["planExecute", "reflect"] as const) {
    let round = 0;
    const { app, ops } = setup(t, { async complete() {
      if (strategy === "reflect" && round++ === 0) return final("Rascunho.");
      return tool("hidden", "open_incident", JSON.stringify({ title: "não executar", service_id: "checkout", severity: "medium" }));
    } });
    await assert.rejects(app.chat.respond({ userId: "test", message: "abra um incidente medium do checkout", strategy }), LlmProviderError);
    assert.equal(ops.store.listIncidents("all").length, 0);
  }
});
