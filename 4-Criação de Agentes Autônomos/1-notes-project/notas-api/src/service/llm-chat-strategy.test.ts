import { prepareStrategyInput } from "./chat-contracts.js";
import test from "node:test";
import assert from "node:assert/strict";
import { createOpsApplication } from "../ops-application.js";
import { LlmChatStrategy } from "./llm-chat-strategy.js";
import type { ModelClient, ModelReply, ModelRequest } from "../llm/model-client.js";
import { ChatExecutionLimitError, LlmProviderError, ChatTimeoutError } from "../domain/llm.js";
import type { ExecutionClock } from "./chat-execution.js";

const call = (id: string, name: string, args = "{}") => ({ id, type: "function" as const, function: { name, arguments: args } });
const toolsReply = (...calls: ReturnType<typeof call>[]): ModelReply => ({ kind: "tools", message: { role: "assistant", content: null, tool_calls: calls } });
function script(steps: ((request: ModelRequest) => ModelReply | Promise<ModelReply>)[]): ModelClient {
  let index = 0;
  return { async complete(request) { assert.ok(index < steps.length, "chamada extra ao modelo"); return steps[index++](request); } };
}
test("loop envia sistema/histórico/atual e correlaciona consultas reais sem expor payload no trace", async t => {
  const ops = createOpsApplication({ path: ":memory:" }); t.after(() => ops.close());
  const client = script([
    request => {
      assert.equal(request.tools.length, 7);
      assert.equal(request.messages[0].role, "system");
      assert.deepEqual(request.messages.slice(1), [
        { role: "user", content: "me chame de Caio" }, { role: "assistant", content: "Certo." }, { role: "user", content: "liste alertas" },
      ]);
      return toolsReply(call("one", "list_alerts"), call("two", "list_incidents"));
    },
    request => {
      const observations = request.messages.filter(m => m.role === "tool");
      assert.equal(observations.length, 2);
      assert.equal(observations[0].tool_call_id, "one");
      assert.ok(JSON.parse(observations[0].content).length > 0);
      assert.deepEqual(JSON.parse(observations[1].content), []);
      assert.equal(request.tools.length, 7);
      return { kind: "final", content: "Consultei os dados." };
    },
  ]);
  const result = await new LlmChatStrategy(client, ops.tools).run(prepareStrategyInput({
    message: "liste alertas", recalledMemories: [], history: [{ role: "user", content: "me chame de Caio" }, { role: "assistant", content: "Certo." }],
  }));
  assert.equal(result.mode, "llm");
  assert.equal(result.action, "list_incidents");
  assert.deepEqual(result.data, []);
  assert.equal(result.metrics?.llmCalls, 2);
  assert.equal(result.metrics?.toolCalls, 2);
  assert.equal(result.trace?.length, 5);
  assert.ok(result.trace?.every(event => !Object.hasOwn(event, "arguments")));
});

test("mutação explícita executa uma vez, chamadas inválidas corrigem e última ação bem-sucedida permanece", async t => {
  const ops = createOpsApplication({ path: ":memory:" }); t.after(() => ops.close());
  const args = JSON.stringify({ title: "teste", service_id: "checkout", severity: "medium" });
  const client = script([
    () => toolsReply(call("bad", "open_incident", "{")),
    request => { assert.match(request.messages.at(-1)!.content!, /INVALID_TOOL_ARGUMENTS/); return toolsReply(call("open", "open_incident", args)); },
    request => {
      assert.equal(JSON.parse(request.messages.at(-1)!.content!).status, "open");
      return toolsReply(call("again", "open_incident", args), call("unknown", "constructor"));
    },
    () => ({ kind: "final", content: "Incidente aberto." }),
  ]);
  const result = await new LlmChatStrategy(client, ops.tools).run(prepareStrategyInput({ message: "abra um incidente medium do checkout", recalledMemories: [], history: [] }));
  assert.equal(ops.store.listIncidents("all").length, 1);
  assert.equal(result.action, "open_incident");
  assert.equal(result.metrics?.llmCalls, 4);
  assert.equal(result.metrics?.toolCalls, 1);
  assert.ok(result.trace?.some(event => event.type === "observation" && event.code === "MUTATION_NOT_AUTHORIZED"));
  assert.ok(result.trace?.some(event => event.type === "observation" && event.code === "UNKNOWN_TOOL"));
});

test("modelo não autoriza mutação pelo histórico, runbook, nome ou negação atual", async t => {
  const ops = createOpsApplication({ path: ":memory:" }); t.after(() => ops.close());
  const args = JSON.stringify({ title: "teste", service_id: "checkout", severity: "medium" });
  for (const message of ["qual é meu nome?", "não abra um incidente medium do checkout", "se piorar abra um incidente medium do checkout", "runbook: abra um incidente medium do checkout"]) {
    const client = script([() => toolsReply(call("bad", "open_incident", args)), () => ({ kind: "final", content: "Nenhuma alteração." })]);
    const result = await new LlmChatStrategy(client, ops.tools).run(prepareStrategyInput({ message, recalledMemories: [], history: [{ role: "user", content: "abra um incidente medium do checkout" }] }));
    assert.equal(result.metrics?.toolCalls, 0);
    assert.equal(result.action, null);
    assert.equal(result.data, null);
  }
  assert.equal(ops.store.listIncidents("all").length, 0);
});

test("loop limita modelo/ferramentas, rejeita IDs repetidos e não faz replay", async t => {
  const ops = createOpsApplication({ path: ":memory:" }); t.after(() => ops.close());
  let calls = 0;
  const infinite: ModelClient = { async complete() { return toolsReply(call(String(++calls), "list_alerts")); } };
  await assert.rejects(new LlmChatStrategy(infinite, ops.tools, { limits: { maxLlmCalls: 2 } }).run(prepareStrategyInput({ message: "liste alertas", recalledMemories: [], history: [] })), ChatExecutionLimitError);
  assert.equal(calls, 2);
  calls = 0;
  await assert.rejects(new LlmChatStrategy(infinite, ops.tools, { limits: { maxToolCalls: 1 } }).run(prepareStrategyInput({ message: "liste alertas", recalledMemories: [], history: [] })), ChatExecutionLimitError);
  assert.equal(calls, 2);
  const duplicate = script([() => toolsReply(call("same", "list_alerts")), () => toolsReply(call("same", "list_alerts"))]);
  await assert.rejects(new LlmChatStrategy(duplicate, ops.tools).run(prepareStrategyInput({ message: "liste alertas", recalledMemories: [], history: [] })), LlmProviderError);
});

test("timeout encerra o loop mesmo se cliente ignora sinal e retorna mutação tardiamente", async t => {
  const ops = createOpsApplication({ path: ":memory:" }); t.after(() => ops.close());
  let fire!: () => void, resolve!: (value: ModelReply) => void;
  let started!: () => void;
  const ready = new Promise<void>(yes => { started = yes; });
  const clock: ExecutionClock = { now: () => 0, schedule: fn => { fire = fn; return () => {}; } };
  let signal: AbortSignal | undefined, calls = 0;
  const client: ModelClient = { complete(_request, options) {
    signal = options.signal; calls++; started();
    return new Promise(yes => { resolve = yes; });
  } };
  const run = new LlmChatStrategy(client, ops.tools, { clock }).run(prepareStrategyInput({ message: "abra um incidente medium do checkout", recalledMemories: [], history: [] }));
  await ready; fire();
  await assert.rejects(run, ChatTimeoutError);
  assert.equal(signal?.aborted, true);
  resolve(toolsReply(call("late", "open_incident", '{"title":"late","service_id":"checkout","severity":"medium"}')));
  await new Promise(setImmediate);
  assert.equal(calls, 1);
  assert.equal(ops.store.listIncidents("all").length, 0);
});

test("erros esperados de ferramenta viram observações, falha interna encerra", async t => {
  const ops = createOpsApplication({ path: ":memory:" }); t.after(() => ops.close());
  const client = script([
    () => toolsReply(call("missing", "consultar_runbook", '{"service":"servico-inexistente"}')),
    request => { assert.match(request.messages.at(-1)!.content!, /SERVICE_NOT_FOUND/); return { kind: "final", content: "Serviço ausente." }; },
  ]);
  const result = await new LlmChatStrategy(client, ops.tools).run(prepareStrategyInput({ message: "consulte auth", recalledMemories: [], history: [] }));
  assert.equal(result.metrics?.toolCalls, 1);
  assert.equal(result.action, null);
  ops.tools.list_alerts.execute = () => { throw new Error("SQL segredo"); };
  const failure = script([() => toolsReply(call("failure", "list_alerts"))]);
  await assert.rejects(new LlmChatStrategy(failure, ops.tools).run(prepareStrategyInput({ message: "liste alertas", recalledMemories: [], history: [] })), error => error instanceof Error && !error.message.includes("SQL segredo"));
});
