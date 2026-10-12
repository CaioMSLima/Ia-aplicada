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

  it('should return the update_customer_prompt', async () => {
    const result = await client.getPrompt({
      name: 'update_customer_prompt',
      arguments: { _id:'21232132',name: 'Ronaldo', phone: '12321431' },
    })
    const text = result.messages[0].content
    assert.ok('text' in text && text.text.includes('update_customer'), 'Prompt should reference the update_customer tool')
    assert.ok('text' in text && text.text.includes('21232132'), 'Prompt should include the query')
  })
})
