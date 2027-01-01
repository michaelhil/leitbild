// An answer that takes too long is not left out in silence: whoever sent the message is told why, and what to do.

import { expect, test } from 'bun:test'
import { type Answer, type Proven } from '@leitbild/scenario'
import { MESSAGES, TAKES, serve } from '../server.ts'
import type { Sessions } from '../sessions.ts'

test('a message that is not answered in time is told so, and that it may still be carried out; each answer says how long one may take', async () => {
  const told: string[] = [], send = async (_who: Proven, message: unknown): Promise<Answer> => ((message as { readonly slow?: true }).slow ? new Promise<Answer>(() => undefined) : { done: true })
  const server = serve({
    sessions: { send } as unknown as Sessions, whoIs: async () => ({ name: 'one', sort: 'person' }), host: '127.0.0.1', port: 0, request: undefined, answer: Infinity, behind: 1_000, answerTakes: 0.2, tell: words => void told.push(words), map: async () => new Response(),
  })
  const post = (body: object): Promise<Response> => fetch(`http://127.0.0.1:${server.port}${MESSAGES}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  try {
    const quick = await post({}), slow = await post({ slow: true })
    expect([await quick.json(), quick.headers.get(TAKES)]).toEqual([{ done: true }, '0.2'])
    expect(await slow.json()).toMatchObject({ done: false, because: 'limit', why: 'No answer was there within 0.2 seconds, the most one may take on this server. What was requested may still be carried out.', instead: expect.stringContaining('Look at what is so now') })
    expect(told).toEqual(['a message of person one was not answered within 0.2 seconds'])
  } finally { await server.stop(true) }
})
