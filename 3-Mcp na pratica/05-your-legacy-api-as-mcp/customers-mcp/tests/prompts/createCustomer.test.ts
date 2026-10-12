import { describe, it, after, before } from 'node:test'
import assert from 'node:assert'
import { createTestClient } from '../helpers.ts'
import { Client } from '@modelcontextprotocol/sdk/client'

describe('Customer Prompts', async () => {
  let client: Client

  before(async () => {
    client = await createTestClient()
  })

  after(async () => {
    await client.close()
  })

  it('should return the create_customer_prompt', async () => {
    const result = await client.getPrompt({
      name: 'create_customer_prompt',
      arguments: { name: 'Beatr', phone: '12321431' },
    })
    const text = result.messages[0].content
    assert.ok('text' in text && text.text.includes('create_customer'), 'Prompt should reference the create_customer tool')
    assert.ok('text' in text && text.text.includes('Beatr'), 'Prompt should include the query')
  })
})
