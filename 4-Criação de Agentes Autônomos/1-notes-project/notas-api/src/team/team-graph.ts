import { StateGraph, START, END } from "@langchain/langgraph";
import { assistantToolMessageSchema, ChatExecutionLimitError, LlmProviderError, type TraceEvent } from "../domain/llm.js";
import { validateBlackboard, emptyBlackboard, MAX_TEAM_HANDOFFS, type TeamRole, type BlackboardObservation } from "../domain/team.js";
import type { BaseMessage } from "../context/context-builder.js";
import { ContextBuildError } from "../context/context-builder.js";
import type { ChatInput } from "../domain/conversation.js";
import type { PreparedChatTurn } from "../service/chat-contracts.js";
import type { ChatExecution } from "../service/chat-execution.js";
import type { TurnModel } from "../llm/model.js";
import type { ModelMessage } from "../llm/model-client.js";
import type { SourcedMessage } from "../context/tokens.js";
import { LlmToolRegistry, rejected, type OpsTools, type ToolObservation } from "../agents/llm-tool-registry.js";
import { authorizeMutation, permitsMutation } from "../agents/mutation-policy.js";
import { TeamState, blackboardAsText } from "./state.js";
import { ROLE_TOOLS, ROLE_PROMPTS, SUPERVISOR_PROMPT, HANDOFF_SUMMARIES } from "./roles.js";

export interface TeamDependencies {
  input: ChatInput; context: Pick<PreparedChatTurn, "input">; tools: OpsTools; execution: ChatExecution; model: Pick<TurnModel, "complete" | "supervise">;
}
export function createTeamGraph({ input, context, tools, execution, model }: TeamDependencies) {
  const registry = new LlmToolRegistry(tools);
  const auth = authorizeMutation(input.message, registry.serviceIds());
  const seen = new Set<string>();
  const trace: TraceEvent[] = [];
  let consumedMutation = false, handoffs = 0;
  let action: string | null = null, data: unknown = null;
  function record(event: TraceEvent) { trace.push(event); execution.recordTrace(event); }
  async function infer<T>(operation: () => Promise<T>): Promise<T> {
    const before = execution.fallbackEvents.length;
    try { return await operation(); }
    finally { trace.push(...execution.fallbackEvents.slice(before)); }
  }
  function messages(state: typeof TeamState.State, prompt: string): SourcedMessage<BaseMessage>[] {
    // Full request context is already bounded by prepareChatTurn.
    return [...context.input.preparedContext.messages,
      { source: "system", message: { role: "system", content: prompt } },
      { source: "toolMessages", message: { role: "user", content: blackboardAsText(state) } }];
  }
  async function specialist(role: TeamRole, state: typeof TeamState.State) {
    let board = state.blackboard;
    const transcript: SourcedMessage<ModelMessage>[] = messages(state, ROLE_PROMPTS[role]);
    transcript.push({ source: "toolMessages", message: { role: "user", content: state.brief } });
    const definitions = registry.definitions.filter(definition => ROLE_TOOLS[role].includes(definition.function.name as keyof OpsTools));
    while (true) {
      execution.check();
      const result = await infer(() => model.complete(role, transcript, definitions));
      if (result.value.kind === "final") {
        const content = result.value.content.trim();
        if (!content || content.length > 2000) throw new ContextBuildError();
        board = validateBlackboard({ ...board,
          plan: role === "planejador" ? content : board.plan,
          pending: role === "analista" && !board.evidence.length ? [...board.pending, "Sem observações de leitura para este diagnóstico."] : board.pending,
          contributions: [...board.contributions, { role, content }] });
        return { blackboard: board };
      }
      // Planner output with tools is rejected by TurnModel before it can reach this dispatcher.
      const reply = assistantToolMessageSchema.safeParse(result.value.message);
      if (!reply.success || role === "planejador") throw new LlmProviderError();
      for (const call of reply.data.tool_calls) {
        if (seen.has(call.id)) throw new LlmProviderError();
        seen.add(call.id);
      }
      transcript.push({ source: "toolMessages", message: reply.data });
      for (const call of reply.data.tool_calls) {
        execution.check();
        const invocation = registry.parse(call.function.name, call.function.arguments);
        const tool = registry.definitions.some(d => d.function.name === call.function.name) ? call.function.name : "unknown_tool";
        record({ type: "action", node: role, callId: call.id, tool });
        let observation: ToolObservation;
        if ("status" in invocation) observation = invocation;
        else if (!ROLE_TOOLS[role].includes(invocation.name)) observation = rejected("MUTATION_NOT_AUTHORIZED");
        else {
          const mutating = invocation.name === "open_incident" || invocation.name === "resolve_incident";
          if (mutating && (consumedMutation || !permitsMutation(auth, invocation.name, invocation.args))) observation = rejected("MUTATION_NOT_AUTHORIZED");
          else {
            // Verify state capacity before any side effect. Never truncate an observation after a mutation.
            validateBlackboard(board);
            execution.toolCall();
            if (mutating) consumedMutation = true;
            observation = await execution.wait(() => registry.execute(invocation.name, invocation.args, execution.signal));
            if (observation.status === "success") { action = invocation.name; data = observation.value; }
          }
        }
        record({ type: "observation", node: "ferramentas", callId: call.id, tool, status: observation.status,
          ...(observation.code ? { code: observation.code } : {}) });
        const row: BlackboardObservation = { callId: call.id, role, tool, status: observation.status, value: observation.value };
        const field = role === "analista" ? "evidence" : "results";
        board = validateBlackboard({ ...board, [field]: [...board[field], row],
          pending: observation.status === "success" ? board.pending : [...board.pending, tool + ": " + (observation.code ?? observation.status)] });
        transcript.push({ source: "toolMessages", message: { role: "tool", tool_call_id: call.id, content: JSON.stringify(observation.value) } });
      }
    }
  }
  const graph = new StateGraph(TeamState)
    .addNode("supervisor", async state => {
      const result = await infer(() => model.supervise(messages(state, SUPERVISOR_PROMPT)));
      const verdict = result.value;
      if (verdict.next === "done") return { next: verdict.next, brief: verdict.brief, answer: verdict.brief, answerModel: result.modelUsed };
      execution.checkModelCapacity();
      if (handoffs >= MAX_TEAM_HANDOFFS) throw new ChatExecutionLimitError();
      handoffs++;
      record({ type: "handoff", node: "supervisor", from: "supervisor", to: verdict.next, brief: HANDOFF_SUMMARIES[verdict.next] });
      return { next: verdict.next, brief: verdict.brief };
    })
    .addNode("analista", state => specialist("analista", state))
    .addNode("planejador", state => specialist("planejador", state))
    .addNode("executor", state => specialist("executor", state))
    .addEdge(START, "supervisor")
    .addConditionalEdges("supervisor", state => state.next, { analista: "analista", planejador: "planejador", executor: "executor", done: END })
    .addEdge("analista", "supervisor").addEdge("planejador", "supervisor").addEdge("executor", "supervisor")
    .compile();
  return { graph, initialState: { blackboard: emptyBlackboard(input.message) },
    result: () => ({ trace: [...trace], action, data, handoffs }) };
}
