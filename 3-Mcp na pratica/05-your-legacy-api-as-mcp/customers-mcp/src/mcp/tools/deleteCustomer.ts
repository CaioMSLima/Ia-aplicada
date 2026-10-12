import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CustomerService } from "../../application/customerService.ts";
import { CustomerMutationSchema } from "../../domain/customer.ts";
import z from "zod";

export function registerDeleteCustomersTool(
    server: McpServer,
    service: CustomerService
) {
    server.registerTool(
        "delete_customer",
        {
            description: 
                "Delete acustomer by then _id",
            inputSchema: {
                _id: z.string().describe('MongoDB ObjectID pf the customer delete')
            },
            outputSchema: CustomerMutationSchema.shape
        },
        async ({_id}) => {
            try {
                const reuslt = await service.deleteCustomer(_id)
                return {
                    content: [
                        {
                            type: "text",
                            text: reuslt.message ?? ''
                        }
                    ],
                    structuredContent: reuslt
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