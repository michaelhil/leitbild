// Letting in, from the first visit to the line in a session: the name in the line is the one the Host gave.
import { expect, test } from 'bun:test'
import { type Done, checkMessage, definitionsInMemory, startSession } from '@leitbild/scenario'
import { createLettingIn, keysFrom, makeProof } from './letting-in.ts'
import { makeKeys } from './make-keys.ts'
import { type Agent, checkingKey, whoIs } from './who-is.ts'

const texts = await makeKeys(), keys = await keysFrom(texts.signing), checking = await checkingKey(texts.checking)
const START = Date.UTC(2027, 0, 1), DAY = 86_400_000
let now = START
const lettingIn = createLettingIn(keys, () => now)
const ask = async (path: string, headers: Record<string, string> = {}, body?: unknown, method = 'POST') => {
  const answered = (await lettingIn(new Request(`http://127.0.0.1${path}`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })))!
  return { status: answered.status, said: await answered.json() as Record<string, unknown>, set: answered.headers.get('set-cookie') ?? '' }
}
/** A browser on its first visit: the name it got, and the cookie it holds from then on. */
const browser = async () => { const { said, set } = await ask('/letting-in'); return { name: said.name as string, cookie: set.split(';')[0]! } }
const who = (headers: Record<string, string>, at = now) => whoIs(new Request('http://127.0.0.1/any', { headers }), checking, at)

test('two browsers have two names, and each keeps its own when it comes again', async () => {
  const one = await browser(), two = await browser()
  expect(one.name).toMatch(/^visitor [0-9a-z]{4}-[0-9a-z]{4}-[0-9a-z]{4}$/)
  expect(two.name).not.toBe(one.name)
  expect(await who({ cookie: one.cookie })).toEqual({ name: one.name, sort: 'person' })
  expect(await who({ cookie: two.cookie })).toEqual({ name: two.name, sort: 'person' })
  now = START + 300 * DAY
  const again = await ask('/letting-in', { cookie: one.cookie })
  now = START
  expect(again.said).toEqual({ done: true, name: one.name, sort: 'person', until: START + 665 * DAY })
  expect(await who({ cookie: again.set.split(';')[0]! }, START + 600 * DAY)).toMatchObject({ name: one.name })
})

test('the cookie holds the name and its proof, no page reads it, and it is held to https where the visitor came by it', async () => {
  const { said, set } = await ask('/letting-in', { 'x-forwarded-proto': 'https' })
  for (const words of ['Path=/', 'HttpOnly', 'SameSite=Lax', 'Secure']) expect(set).toContain(words)
  expect(JSON.parse(Buffer.from(set.split('=')[1]!.split('.')[0]!, 'base64url').toString())).toEqual({ name: said.name, sort: 'person', until: said.until })
  expect((await ask('/letting-in')).set).not.toContain('Secure')
})

test('an AI comes for one person: its proof names that person, and its name is its own on the whole site', async () => {
  const one = await browser(), two = await browser()
  const ada = await ask('/letting-in/ai', { cookie: one.cookie }, { name: 'ada' }), other = await ask('/letting-in/ai', { cookie: two.cookie }, { name: 'ada' })
  const headers = { authorization: `Bearer ${ada.said.proof}` }
  expect(ada.set).toBe('')
  expect(await who(headers)).toEqual({ name: `ada for ${one.name}`, sort: 'ai', for: one.name })
  expect(other.said.name).not.toBe(ada.said.name)
  expect((await ask('/letting-in/ai', headers, { name: 'bo' })).status).toBe(403)
  expect((await ask('/letting-in', headers)).status).toBe(403)
  expect((await ask('/letting-in/ai', {}, { name: 'ada' })).status).toBe(401)
  for (const body of [undefined, {}, { name: 'Ada' }, { name: 'a'.repeat(31) }, { name: 'ada', for: two.name }]) expect((await ask('/letting-in/ai', { cookie: one.cookie }, body)).status).toBe(400)
  expect(await who(headers, now + 2 * DAY)).toMatchObject({ done: false, why: expect.stringContaining('no longer') })
})

test('a request with no proof, a changed one, one made with another key or one sent by another site is refused', async () => {
  const one = await browser(), [text, signature] = one.cookie.slice('agent='.length).split('.')
  const signed = async (agent: unknown, by = keys) => `Bearer ${await makeProof(agent as Agent, now + DAY, by.signing)}`
  const changed = Buffer.from(JSON.stringify({ name: 'one', sort: 'person', until: now + DAY })).toString('base64url')
  const refusals: Record<string, string>[] = [
    {}, { cookie: 'agent=' }, { cookie: `agent=${text}` }, { cookie: `agent=${changed}.${signature}` }, { cookie: `${one.cookie}.more` }, { authorization: 'Basic one' },
    { authorization: 'Bearer one', cookie: one.cookie }, { cookie: one.cookie, 'sec-fetch-site': 'cross-site' }, { cookie: one.cookie, 'sec-fetch-site': 'same-site' },
    { authorization: await signed({ name: 'one', sort: 'person' }, await keysFrom((await makeKeys()).signing)) },
    { authorization: await signed({ name: 'one', sort: 'engine' }) }, { authorization: await signed({ name: 'ada', sort: 'ai' }) }, { authorization: await signed({ name: 'No Name', sort: 'person' }) },
  ]
  for (const headers of refusals) expect(await who(headers)).toMatchObject({ done: false, because: 'message', instead: expect.any(String) })
  expect((await ask('/letting-in', { 'sec-fetch-site': 'cross-site' })).status).toBe(403)
  expect((await ask('/letting-in', {}, undefined, 'PUT')).status).toBe(405)
  expect(await lettingIn(new Request('http://127.0.0.1/letting-in/other', { method: 'POST' }))).toBeUndefined()
})

test('a text that is no key is refused at start', async () => {
  for (const text of ['', 'one', texts.checking, `${texts.signing}.more`]) await expect(keysFrom(text)).rejects.toThrow('key')
  expect(() => checkingKey(texts.signing)).toThrow('key')
})

const desk = '/desk', take = { do: 'request', session: 'try-1', component: desk, action: 'take' }
test('a message that names its sender is refused whole; the line has the name the Host gave', async () => {
  const definitions = definitionsInMemory([
    { form: 'definition/1', name: 'try/desk', means: 'A desk for whoever comes.', role: { for: ['person', 'ai'], sees: ['.'] } },
    { form: 'definition/1', name: 'try/room', means: 'A room with a desk.', contains: { desk: { of: 'try/desk' } } },
  ])
  const one = await browser(), two = await browser(), ada = await ask('/letting-in/ai', { cookie: two.cookie }, { name: 'ada' })
  const written = async (headers: Record<string, string>) => { const agent = await who(headers) as Agent; return `${agent.sort} ${agent.name}` }
  const byOne = await written({ cookie: one.cookie }), byAda = await written({ authorization: `Bearer ${ada.said.proof}` })
  const { session } = await startSession({ definitions, name: 'try-1', by: byOne, scenario: 'try/room' })

  for (const name of ['by', 'agent', 'actor', 'sender', 'who', 'for', 'proof']) {
    const message = { ...take, [name]: `person ${two.name}` }
    expect(checkMessage(message).faults?.[0]?.why).toContain(`"${name}" is not known`)
    expect(await session!.send(byOne, message)).toMatchObject({ done: false, because: 'message' })
  }
  expect(checkMessage({ ...take, from: byAda }).faults).toBeDefined()
  expect(checkMessage(take).faults).toBeUndefined()

  for (const by of [byOne, byAda]) expect(await session!.send(by, take)).toMatchObject({ done: true })
  const seen = await session!.send(byOne, { do: 'look', session: 'try-1', from: desk, component: desk }) as Done
  const lines = seen.written!.filter(line => line.answer?.done)
  expect(lines.map(line => [line.by, line.action])).toEqual([[`person ${one.name}`, 'take'], [`ai ada for ${two.name}`, 'take']])
})
