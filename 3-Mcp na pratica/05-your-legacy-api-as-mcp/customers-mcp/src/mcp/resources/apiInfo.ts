import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function registerApiInfoResource(
    serve: McpServer,
    baseUrl: string
){
    serve.registerResource(
        "customer://api-info",
        "customer://api-info",
        {
            description: "describes the customer rest API tha MCP server wraps "
        },
        () => ({
            contents: [
                {
                    uri: "customer://api-info",
                    mimeType: "text/plain",
                    text: `
Customers API
Base URL : ${baseUrl}
Endpoints:
  GET     /customers        — list all customers
  GET     /customers/:id    — get customer by id
  POST    /customers        — create customer  { name, phone }
  PUT     /customers/:id    — update customer  { name, phone }
  DELETE  /customers/:id    — delete customer

Customer shape: { _id: string, name: string, phone: string }`
                }
            ]
        })
    )
}
