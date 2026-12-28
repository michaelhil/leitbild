import { expect, test } from 'bun:test'
import { conversationsAt } from './conversations.ts'

test('a page asks in the form the address has, and an address where nobody answers is no fault of the page', async () => {
  const sent: unknown[] = [], at = conversationsAt('/conversations', async (address, how) => { sent.push([how?.method, address, how?.body]); return Response.json({ done: true, conversations: [], conversation: { name: 'k3f9abcd' } }) })
  expect(await at.all()).toEqual([])
  await at.read('k3f9abcd', 2)
  expect(await at.say('Hello', { session: 'ferry-1' })).toMatchObject({ conversation: { name: 'k3f9abcd' } })
  await at.end('k3f9abcd')
  expect(sent).toEqual([['GET', '/conversations', undefined], ['GET', '/conversations?name=k3f9abcd&since=2', undefined], ['POST', '/conversations', '{"words":"Hello","session":"ferry-1"}'], ['DELETE', '/conversations', '{"name":"k3f9abcd"}']])
  const none = conversationsAt('/conversations', async () => new Response('Not found', { status: 404 }))
  expect([await none.all(), await none.say('Hello')]).toMatchObject([undefined, { done: false, because: 'server' }])
})
