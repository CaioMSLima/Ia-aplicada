import { Annotation } from "@langchain/langgraph";
import { emptyBlackboard, type Blackboard, type SupervisorDecision } from "../domain/team.js";

export const TeamState = Annotation.Root({
  blackboard: Annotation<Blackboard>({ default: () => emptyBlackboard("Pedido"), reducer: (_, next) => next }),
  next: Annotation<SupervisorDecision["next"]>({ default: () => "done", reducer: (_, next) => next }),
  brief: Annotation<string>({ default: () => "", reducer: (_, next) => next }),
  answer: Annotation<string | null>({ default: () => null, reducer: (_, next) => next }),
  answerModel: Annotation<string | null>({ default: () => null, reducer: (_, next) => next }),
});
export function blackboardAsText(state: Pick<typeof TeamState.State, "blackboard">): string {
  return JSON.stringify(state.blackboard);
}
