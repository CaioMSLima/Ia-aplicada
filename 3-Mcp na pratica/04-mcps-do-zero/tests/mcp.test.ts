import { describe, it, after, before } from 'node:test'
import assert from 'node:assert'
import { Client } from '@modelcontextprotocol/sdk/client'
import { createTestClient } from './helpers.ts'

async function encryptMessage(client: Client, message: string, encryptionKey: string) {
    const result = await client.callTool({
        name: 'encrypt_message',
        arguments: {
            message,
            encryptionKey
        }
    }) as unknown as { structuredContent: { encryptedMessage: string } }
    return result
}

async function decryptMessage(client: Client, encryptedMessage: string, encryptionKey: string) {
    const result = await client.callTool({
        name: 'decrypt_message',
        arguments: {
            encryptedMessage,
            encryptionKey
        }
    }) as unknown as { structuredContent: { decryptedMessage: string } }

    return result
}
describe('MCP Tool Tests', () => {
    let client: Client
    let cryptionKey = 'my-super-secret-key'
    before(async () => {
        client = await createTestClient()
    })

    after(async () => {
        await client.close()
    })
    it('should encrypt a message', async () => {
        const message = 'Hello, World!'
        const result = await encryptMessage(
            client,
            message,
            cryptionKey
        )

        assert.ok(
            result.structuredContent?.encryptedMessage.length > 60,
            'Encrypted message should not be empty and should be longer than 60 characters'
        )

    })

    it('should decrypt a message', async () => {
        const message = 'Whats up, World!'
        const { structuredContent: { encryptedMessage } } = await encryptMessage(
            client,
            message,
            cryptionKey
        )

        const result = await decryptMessage(client, encryptedMessage, cryptionKey)
        assert.deepStrictEqual(
            result.structuredContent?.decryptedMessage,
            message,
            'Decrypted message should match the original message'
        )
    }
    )

    it('should list the encryption://info resource', async () => {
        const { resources } = await client.listResources()
        const info = resources.find(item => item.uri === 'encryption://info')

        assert.ok(info, 'encryption://info resource should be listed!')
    })

    it('should return the encrypt_message_prompt', async () => {
        const result = await client.getPrompt({
            name: 'encrypt_message_prompt',
            arguments: {
                message: 'Secret text',
                encryptionKey: cryptionKey
            }
        })

        const item = result.messages.at(0)?.content as unknown as { text: string }
        const expected = `Please encrypt the following message using the encrypt_message tool.
Message: Secret text
Encryption key: ${cryptionKey}`
        assert.deepStrictEqual(
            item.text,
            expected,
            'Prompt should be in the correct format'
        )
    })
})
