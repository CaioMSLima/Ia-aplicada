import { createTeamGraph } from "../team/team-graph.js";
import { Annotation, StateGraph, START, END, GraphRecursionError } from "@langchain/langgraph";
import { z } from "zod";
import { assistantToolMessageSchema, ChatExecutionLimitError, LlmProviderError, attachFallbackDiagnostics, type ToolCall, type TraceEvent } from "../domain/llm.js";
import type { ChatInput } from "../domain/conversation.js";
import type { StrategyId } from "../domain/chat-routing.js";
import { ContextMeter, type SourcedMessage } from "../context/tokens.js";
import type { ModelClient, ModelMessage, ModelReply } from "../llm/model-client.js";
import type { RouteModel } from "../llm/route-model.js";
import { LlmToolRegistry, rejected, type OpsTools } from "../agents/llm-tool-registry.js";
import { authorizeMutation, permitsMutation } from "../agents/mutation-policy.js";
import type { PreparedChatTurn, StrategyResult, TurnRunner } from "../service/chat-contracts.js";
import type { ChatExecution } from "../service/chat-execution.js";
import { selectRoute } from "../service/chat-router.js";
import { TurnModel, type ModelSet } from "../llm/model.js";
import type { InferenceNode } from "../domain/model-resilience.js";
import { observe } from "../service/turn-observation.js";

export const GraphState = Annotation.Root({
  context: Annotation<PreparedChatTurn | null>({ default: () => null, reducer: (_, next) => next }),
  route: Annotation<StrategyId>({ default: () => "react", reducer: (_, next) => next }),
  messages: Annotation<SourcedMessage<ModelMessage>[]>({ default: () => [], reducer: (_, next) => next }),
  pending: Annotation<ToolCall[]>({ default: () => [], reducer: (_, next) => next }),
  answer: Annotation<string | null>({ default: () => null, reducer: (_, next) => next }),
  answerModel: Annotation<string | null>({ default: () => null, reducer: (_, next) => next }),
  action: Annotation<string | null>({ default: () => null, reducer: (_, next) => next }),
  data: Annotation<unknown>({ default: () => null, reducer: (_, next) => next }),
  trace: Annotation<TraceEvent[]>({ default: () => [], reducer: (previous, delta) => previous.concat(delta) }),
});
type State = typeof GraphState.State;
const finalText = z.string().refine(value => value.trim().length > 0);
const PLAN_PROMPT = "Produza somente um plano operacional curto, com até seis passos, a partir do pedido atual e contexto. Não execute ações, não presuma resultados e não peça mutações que o usuário não autorizou. O plano será seguido por uma etapa com ferramentas.";
const REVIEW_PROMPT = "Revise o rascunho a seguir e devolva somente a resposta final melhorada. Confira coerência com o pedido, contexto e observações reais de ferramentas; explicite limitações e não invente resultados. Não execute ferramentas nem afirme novas alterações.";

/** Topologia por execução: closures não compartilham trace, autorização ou transcript entre usuários. */
export function createProductionGraph(input: ChatInput, prepare: () => Promise<PreparedChatTurn>,
  client: ModelClient, routeModel: RouteModel, tools: OpsTools, execution: ChatExecution, models?: ModelSet) {
  const registry = new LlmToolRegistry(tools);
  const meter = new ContextMeter(execution.observation);
  observe(execution.observation,port=>{port.updateContext({mode:"llm"});port.updateMetrics({llmCalls:0,toolCalls:0});});
  const model = new TurnModel(models ?? { primary: { model: "injected", client, routeModel } }, execution, meter);
  const seen = new Set<string>();
  let consumedMutation = false;
  let auth: ReturnType<typeof authorizeMutation>;

  async function callModel(node: Exclude<InferenceNode, "roteador">, messages: SourcedMessage<ModelMessage>[], withTools: boolean) {
    const definitions = withTools ? registry.definitions : [];
    const before = execution.fallbackEvents.length;
    const outcome = await model.complete(node, messages, definitions);
    return { ...outcome, events: execution.fallbackEvents.slice(before) };
  }
  async function modelNode(state: State, node: "react" | "executarPlano" | "reflect") {
    const { value: reply, modelUsed, events } = await callModel(node, state.messages, true);
    if (reply.kind === "final") {
      const text = finalText.safeParse(reply.content);
      if (!text.success) throw new LlmProviderError();
      return { answer: text.data, answerModel: modelUsed, pending: [], trace: events };
    }
    if (reply.kind !== "tools") throw new LlmProviderError();
    const parsed = assistantToolMessageSchema.safeParse(reply.message);
    if (!parsed.success) throw new LlmProviderError();
    // Validar todos os IDs antes do primeiro efeito do lote.
    for (const call of parsed.data.tool_calls) {
      if (seen.has(call.id)) throw new LlmProviderError();
      seen.add(call.id);
    }
    const actions=parsed.data.tool_calls.map(call => ({ type: "action" as const, node, callId: call.id,
      tool: registry.definitions.some(definition => definition.function.name === call.function.name) ? call.function.name : "unknown_tool" }));
    for(const event of actions)execution.recordTrace(event);
    return { pending: parsed.data.tool_calls, messages: [...state.messages, { source: "toolMessages" as const, message: parsed.data }],trace:[...events,...actions] };
  }
  const graph = new StateGraph(GraphState)
    .addNode("contexto", async () => {
      const context = await execution.wait(prepare);
      execution.check();
      auth = authorizeMutation(input.message, registry.serviceIds());
      return { context, messages: [...context.input.preparedContext.messages], trace: context.summary.event ? [context.summary.event] : [] };
    })
    .addNode("roteador", async state => {
      if (!state.context) throw new LlmProviderError();
      const before = execution.fallbackEvents.length;
      const decision = await selectRoute(state.context.input.preparedContext.messages, input.strategy, routeModel, execution, meter, messages => model.route(messages));
      execution.recordTrace(decision.event);
      if(decision.event.type==="route") {
        const reason=decision.event.reason;
        observe(execution.observation,port=>port.updateMetrics({route:decision.route,routeReason:reason}));
      }
      return { route: decision.route, trace: [...execution.fallbackEvents.slice(before), decision.event] };
    })
    .addNode("team", async state => {
      if (!state.context) throw new LlmProviderError();
      const team = createTeamGraph({ input, context: state.context, tools, execution, model });
      const result = await execution.wait(() => team.graph.invoke(team.initialState, {
        signal: execution.signal, recursionLimit: 3 * execution.limits.maxLlmCalls + 10,
      }));
      if (!result.answer) throw new LlmProviderError();
      const { trace, action, data } = team.result();
      return { answer: result.answer, answerModel: result.answerModel, trace, action, data };
    })
    .addNode("react", state => modelNode(state, "react"))
    .addNode("planExecute", async state => {
      const messages: SourcedMessage<ModelMessage>[] = [...state.messages, { source: "system", message: { role: "system", content: PLAN_PROMPT } }];
      const { value: plan, events } = await callModel("planExecute", messages, false);
      if (plan.kind !== "final" || !finalText.safeParse(plan.content).success || plan.content.length > 4000) throw new LlmProviderError();
      return { messages: [...state.messages, { source: "toolMessages" as const, message: { role: "assistant" as const, content: plan.content } }], trace: events };
    })
    .addNode("executarPlano", state => modelNode(state, "executarPlano"))
    .addNode("reflect", state => modelNode(state, "reflect"))
    .addNode("revisar", async state => {
      if (!state.answer) throw new LlmProviderError();
      const messages: SourcedMessage<ModelMessage>[] = [...state.messages,
        { source: "toolMessages", message: { role: "assistant", content: state.answer } },
        { source: "system", message: { role: "system", content: REVIEW_PROMPT } }];
      const { value: reply, modelUsed, events } = await callModel("revisar", messages, false);
      if (reply.kind !== "final" || !finalText.safeParse(reply.content).success) throw new LlmProviderError();
      return { answer: reply.content, answerModel: modelUsed, trace: events };
    })
    .addNode("ferramentas", async state => {
      const messages = [...state.messages], trace: TraceEvent[] = [];
      let { action, data } = state;
      for (const call of state.pending) {
        execution.check();
        const invocation = registry.parse(call.function.name, call.function.arguments);
        let observation;
        if ("status" in invocation) observation = invocation;
        else {
          const mutating = invocation.name === "open_incident" || invocation.name === "resolve_incident";
          if (mutating && (consumedMutation || !permitsMutation(auth, invocation.name, invocation.args))) observation = rejected("MUTATION_NOT_AUTHORIZED");
          else {
            execution.toolCall();
            if (mutating) consumedMutation = true;
            observation = await execution.wait(() => registry.execute(invocation.name, invocation.args, execution.signal));
            if (observation.status === "success") { action = invocation.name; data = observation.value; }
          }
        }
        trace.push({ type: "observation", node: "ferramentas", callId: call.id,
          tool: registry.definitions.some(definition => definition.function.name === call.function.name) ? call.function.name : "unknown_tool",
          status: observation.status, ...(observation.code ? { code: observation.code } : {}) });
        execution.recordTrace(trace.at(-1)!);
        execution.check();
        messages.push({ source: "toolMessages", message: { role: "tool", tool_call_id: call.id, content: JSON.stringify(observation.value) } });
      }
      return { messages, trace, action, data, pending: [] };
    })
    .addNode("resposta", state => {
      execution.check();
      if (!state.answer) throw new LlmProviderError();
      return {};
    })
    .addEdge(START, "contexto")
    .addEdge("contexto", "roteador")
    .addConditionalEdges("roteador", state => state.route, { react: "react", planExecute: "planExecute", reflect: "reflect", team: "team" })
    .addConditionalEdges("react", state => state.pending.length ? "ferramentas" : "resposta")
    .addEdge("planExecute", "executarPlano")
    .addConditionalEdges("executarPlano", state => state.pending.length ? "ferramentas" : "resposta")
    .addConditionalEdges("reflect", state => state.pending.length ? "ferramentas" : "revisar")
    .addConditionalEdges("ferramentas", state => state.route === "planExecute" ? "executarPlano" : state.route)
    .addEdge("revisar", "resposta")
    .addEdge("team", "resposta")
    .addEdge("resposta", END)
    .compile();
  return { graph, meter };
}

export class ProductionGraph implements TurnRunner {
  readonly accountsUsage = true;
  constructor(private readonly client: ModelClient, private readonly routeModel: RouteModel, private readonly tools: OpsTools, private readonly models?: ModelSet) {}
  async runTurn(input: ChatInput, prepare: () => Promise<PreparedChatTurn>, execution: ChatExecution) {
    const { graph, meter } = createProductionGraph(input, prepare, this.client, this.routeModel, this.tools, execution, this.models);
    try {
      const state = await execution.wait(() => graph.invoke({}, { signal: execution.signal, recursionLimit: 3 * execution.limits.maxLlmCalls + 10 }));
      execution.check();
      if (!state.context || !state.answer) throw new LlmProviderError();
      const routing = state.trace.find(event => event.type === "route");
      if (!routing || routing.route !== state.route) throw new LlmProviderError();
      const result: StrategyResult = { answer: state.answer, action: state.action, data: state.data, mode: "llm", trace: state.trace,
        metrics: { route: routing.route, routeReason: routing.reason, modelUsed: state.answerModel,
          llmCalls: execution.llmCalls, toolCalls: execution.toolCalls, latencyMs: execution.latencyMs, ...meter.metrics() } };
      return { context: state.context, result };
    } catch (error) {
      attachFallbackDiagnostics(error, execution.fallbackEvents);
      execution.check();
      if (error instanceof GraphRecursionError) throw new ChatExecutionLimitError();
      throw error;
    }
  }
}
