import {
    StateGraph,
    MessagesZodMeta,
    START,
    END,
    Graph,
} from '@langchain/langgraph'
import { withLangGraph } from '@langchain/langgraph/zod'
import { z } from 'zod/v3'
import type { BaseMessage } from '@langchain/core/messages'
import { identifyIntent } from './nodes/identifyIntentNode.ts'
import { chatResponseNode } from './nodes/chatResponseNode.ts'
import { lowerCaseNode } from './nodes/lowerCaseNode.ts'
import { upperCaseNode } from './nodes/upperCaseNode.ts'
import { fallbackNode } from './nodes/fallbackNode.ts'

const GraphState = z.object({
    messages: withLangGraph(
        z.custom<BaseMessage[]>(),
        MessagesZodMeta
    ),
    output: z.string(),
    command: z.enum(['uppercase', 'lowercase', 'unknown'])
})

export type GraphState = z.infer<typeof GraphState>

export function buildGraph() {
    const workflow = new StateGraph({
        stateSchema: GraphState
    })
        .addNode("indentifyIntent", identifyIntent)
        .addNode("chatResponse", chatResponseNode)

        .addNode("lowercase", lowerCaseNode)
        .addNode("uppercase", upperCaseNode)
        .addNode("fallback", fallbackNode)


        // .addNode("indentifyIntent", (state: GraphState) => {
        //     return {
        //         ...state,
        //         output: 'teste1'
        //     }
        // })
        .addEdge(START, "indentifyIntent")
        .addConditionalEdges("indentifyIntent",
            (state: GraphState) => {
                switch (state.command) {
                    case "uppercase":
                        return 'uppercase'
                    case 'lowercase':
                        return 'lowercase'
                    default:
                        return 'fallback'
                }
            }, {
            'uppercase': 'uppercase',
            'lowercase': 'lowercase',
            'fallback': 'fallback'
            }
        )
        .addEdge("uppercase", "chatResponse")
        .addEdge("lowercase", "chatResponse")
        .addEdge("fallback", "chatResponse")

        .addEdge("chatResponse", END)

    return workflow.compile();
}
