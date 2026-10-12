import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CustomerUpdateSchema } from "../../domain/customer.ts";

export function registerDeleteCustomerPrompt(server: McpServer) {
    server.registerPrompt(
        "delete_customer_prompt",
        {
            description: "Prompt to delete a customer by _id",
            argsSchema: CustomerUpdateSchema.shape
        },
        (query) => ({
            messages: [
                {
                    role: "user",
                    content: {
                        type: "text",
                        text: `Please ensure the customer matching the following query is deleted using the delete_customer tool.\nQuery: ${JSON.stringify(query)}`
                    }
                }
            ]
        })
    )
}
