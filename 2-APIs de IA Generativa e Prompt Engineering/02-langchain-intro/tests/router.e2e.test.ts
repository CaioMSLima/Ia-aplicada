import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from '../src/server.ts'

test('command upper transforme message into UPPERCASE', async () => {
    const app = createServer();
    const msg = "make This message UPPER please!";
    const expected = msg.toUpperCase()
    const response = await app.inject({
        method: 'POST',
        url: '/chat',
        body:{ question: msg}
    })
    assert.equal(response.statusCode, 200);
    assert.equal(response.body, expected);

})

test('command lower transforme message into LOWERCASE', async () => {
    const app = createServer();
    const msg = "make This message LOWER please!";
    const expected = msg.toLowerCase()
    const response = await app.inject({
        method: 'POST',
        url: '/chat',
        body:{ question: msg}
    })
    assert.equal(response.statusCode, 200);
    assert.equal(response.body, expected);

})

test('command lower transforme message into UNKOWN', async () => {
    const app = createServer();
    const msg = "HEY THERE";
    const expected = "Unknown command. Try 'make this uppercase' or 'convert to lowrcase'"
    const response = await app.inject({
        method: 'POST',
        url: '/chat',
        body:{ question: msg}
    })
    assert.equal(response.statusCode, 200);
    assert.equal(response.body, expected);

})