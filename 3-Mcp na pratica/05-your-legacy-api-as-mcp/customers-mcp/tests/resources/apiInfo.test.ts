import { describe, it, after, before } from "node:test";
import assert from "node:assert";
import { createTestClient } from "../helpers.ts";
import { Client } from "@modelcontextprotocol/sdk/client";

describe('Customer Resources', () => {
    let client : Client

    before(async () => {
        client = await createTestClient()
    })
    after(async () => {
        await client.close()
    })

    it('should list the customer://api-info resource', async () => {
        const {resources} = await client.listResources()
        const info = resources.find(r => r.uri === 'customer://api-info')
        assert.ok(
           info,
            "'describe the customers rest API thar MCP server wraps'"
        )
    })
})
