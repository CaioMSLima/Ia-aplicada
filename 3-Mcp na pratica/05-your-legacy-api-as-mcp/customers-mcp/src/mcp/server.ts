import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerListCustomersTool } from "./tools/listCustomer.ts";
import { CustomerService } from "../application/customerService.ts";
import { registerApiInfoResource } from "./resources/apiInfo.ts";
import { registerCreateCustomersTool } from "./tools/createCustomer.ts";
import { registerGetCustomersTool } from "./tools/getCustomer.ts";
import { registerFindCustomerPrompt } from "./prompts/findCustomer.ts";
import { registerUpdateCustomersTool } from "./tools/updateCustomer.ts";
import { registerDeleteCustomersTool } from "./tools/deleteCustomer.ts";
import { registerDeleteCustomerPrompt } from "./prompts/deleteCustomer.ts";
import { registerCreateCustomerPrompt } from "./prompts/createCustomer.ts";
import { registerUpdateCustomerPrompt } from "./prompts/updateCustomer.ts";

const BASE_URL = "http://localhost:9999/v1";

const service = new CustomerService(BASE_URL);

export const server = new McpServer({
    name: "@Caio/ew-customers-mcp",
    version: "0.0.1",
});

registerListCustomersTool(server, service);
registerGetCustomersTool(server, service)
registerCreateCustomersTool(server, service);
registerUpdateCustomersTool(server, service)
registerDeleteCustomersTool(server, service)
registerFindCustomerPrompt(server)
registerDeleteCustomerPrompt(server)
registerCreateCustomerPrompt(server)
registerUpdateCustomerPrompt(server)
registerApiInfoResource(server, BASE_URL);


