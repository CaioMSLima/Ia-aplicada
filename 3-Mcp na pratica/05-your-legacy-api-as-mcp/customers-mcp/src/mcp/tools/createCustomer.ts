import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CustomerService } from "../../application/customerService.ts";
import z from "zod";
import { CustomerSchema } from "../../domain/customer.ts";

export function registerCreateCustomersTool(
    server: McpServer,
    service: CustomerService
) {
    server.registerTool(
        "create_customer",
        {
            description: "Create a customer",
            inputSchema: {
                name: z.string().describe('Full name of the customer'),
                phone: z.string().describe('A customer phone number')
            },
            outputSchema: {
                id: z.string().describe('MongoDb ObjectID of newerly created customer'),
                message: z.string().describe('Confirmation message')
            }
        },
        async ({name, phone}) => {
            try {
                const customer = await service.createCustomer({name, phone})
                return {
                    content: [
                        {
                            type: "text",
                            text: JSON.stringify(customer)
                        }
                    ],
                    structuredContent: customer
                }
            } catch (error) {
                return {
                    isError: true,
                    content: [
                        {
                            type: "text",
                            text: `Failed to create customer. Error: ${error instanceof Error ? error.message : String(error)
                                }`
                        }
                    ]
                }
            }
        }
    )
}