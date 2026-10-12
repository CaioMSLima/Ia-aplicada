import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CustomerSchema } from "../../domain/customer.ts";

export function registerCreateCustomerPrompt(server: McpServer) {
    server.registerPrompt(
        "create_customer_prompt",
        {
            description: "Prompt to create a customer by name and phone",
            argsSchema: CustomerSchema.shape
        },
        (query) => ({
            messages: [
                {
                    role: "user",
                    content: {
                        type: "text",
                        text: `Please ensure the customer matching the following query is create using the create_customer tool.\nQuery: ${JSON.stringify(query)}`
                    }
                }
            ]
        })
    )
}
