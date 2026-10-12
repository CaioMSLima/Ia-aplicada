import { AIMessage } from "@langchain/core/messages";
import { type GraphState } from "../graph.ts";

export function chatResponseNode(state: GraphState): Partial<GraphState>{
    const responseText = state.output;
    const aiMessage = new AIMessage(responseText);


    return {
        ...state,
        messages: [aiMessage]
    }
}
