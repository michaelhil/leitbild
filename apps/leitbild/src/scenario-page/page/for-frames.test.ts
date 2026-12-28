// Who gets a proof of the person from this page: a frame of it, of the site the server gave it for, and nobody else.
import { expect, test } from 'bun:test'
import { givesProofs } from './for-frames.ts'

test('a frame that asks gets the proof the server gives for its site; a stranger, another word and a refusal give nothing', async () => {
  const sent: unknown[][] = [], asked: unknown[] = [], frame = { postMessage: (...said: unknown[]) => { sent.push(said) } }
  const given = { proof: 'p', name: 'visitor 1', until: 5 }
  const hears = givesProofs({ lettingIn: '/letting-in', isFrame: source => source === frame, ask: async (address, how) => {
    const body = JSON.parse(String(how.body)) as { site: string }
    asked.push([address, how.method, body])
    return body.site === 'https://a.test' ? Response.json({ done: true, sort: 'person', ...given }) : Response.json({ done: false, because: 'agent', why: 'No.', instead: 'No.' }, { status: 403 })
  } })
  await hears({ source: frame, origin: 'https://a.test', data: { asks: 'proof' } })
  expect([asked, sent]).toEqual([[['/letting-in', 'POST', { proof: 'for a frame', site: 'https://a.test' }]], [[given, 'https://a.test']]])
  for (const data of [null, 'proof', { asks: 'more' }]) await hears({ source: frame, origin: 'https://a.test', data })
  await hears({ source: { postMessage: frame.postMessage }, origin: 'https://a.test', data: { asks: 'proof' } })
  expect(asked).toHaveLength(1)
  await hears({ source: frame, origin: 'https://b.test', data: { asks: 'proof' } })
  expect([asked.length, sent.length]).toEqual([2, 1])
  await givesProofs({ lettingIn: '/letting-in', isFrame: () => true, ask: async () => { throw new Error('away') } })({ source: frame, origin: 'https://a.test', data: { asks: 'proof' } })
  expect(sent).toHaveLength(1)
})
