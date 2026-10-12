import { describe, it, after, before } from "node:test";
import assert from "node:assert";
import { createTestClient } from "../helpers.ts";
import { Client } from "@modelcontextprotocol/sdk/client";
import {type CustomerUpdate, type Customer, type CustomerMutation } from "../../src/domain/customer.ts";

type CustomersResult = { structuredContent: { customers: Customer[] } }
type CustomerResult = { structuredContent: { customer: Customer[] } }

type CustomerMutationResult = { structuredContent: CustomerMutation }


describe('Customer MCP Suite', () => {
    let client: Client

    before(async () => {
        client = await createTestClient()
    })
    after(async () => {
        await client.close()
    })

    it('should list all customers', async () => {
        const result = await client.callTool({
            name: 'list_customers',
            arguments: {}
        }) as unknown as CustomersResult

        assert.ok(
            Array.isArray(result.structuredContent.customers),
            'Should return an array of customers'
        )
    })

    it('should create a customers', async () => {
        const customer = {
            name: 'Beatriz',
            phone: '111-000-333'
        }

        await client.callTool({
            name: 'create_customer',
            arguments: customer
        })

        const result = await client.callTool({
            name: 'get_customer',
            arguments: {
                name: 'Beatr'
            }
        }) as unknown as CustomerResult

        assert.ok(result.structuredContent.customer._id,
            'Should contain id'
        )

        assert.deepStrictEqual(result.structuredContent.customer.name,
            customer.name
        )
    })

    it('should update a customers', async () => {
        const customer = {
            name: 'Victor Van Don',
            phone: '110-000-333'
        }
        const { structuredContent: {id}} = await client.callTool({
            name: 'create_customer',
            arguments: customer
        })

        const result = await client.callTool({
            name: 'update_customer',
            arguments: {
                name:'Dr Doom',
                _id: id,
                phone: customer.phone
            }as CustomerUpdate
     }) as unknown as CustomerMutationResult

        assert.ok(result.structuredContent.message,
            'Should contain message'
        )

        assert.deepStrictEqual(result.structuredContent.id,
            id
        )
    })

    it('should deleta a customers', async () => {
        const customer = {
            name: 'Dalva Lurdes',
            phone: '110-000-333'
        }
        const { structuredContent: {id}} = await client.callTool({
            name: 'create_customer',
            arguments: customer
        })

        const result = await client.callTool({
            name: 'delete_customer',
            arguments: {
                _id: id,
            }as CustomerUpdate
     }) as unknown as CustomerMutationResult

        assert.deepStrictEqual(result.structuredContent.message,
            `User ${id} deleted!`,
            'Should show deleted message'
        )

        assert.deepStrictEqual(result.structuredContent.id,
            id
        )
    })
})
