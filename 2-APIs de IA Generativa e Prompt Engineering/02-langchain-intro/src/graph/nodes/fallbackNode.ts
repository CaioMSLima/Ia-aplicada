import { type GraphState } from "../graph.ts";


export function fallbackNode(_state: GraphState): Partial<GraphState> {
    const message = "Unknown command. Try 'make this uppercase' or 'convert to lowercase'"


    return {
        output: message,
    }
}
