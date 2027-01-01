// Letting in, from the first visit to the line in a session: the name in the line is the one the Host gave.
import { expect, test } from 'bun:test'
import { type Done, checkingKey, definitionsInMemory, proofKeys, startSession } from '@leitbild/scenario'
import { createLettingIn } from './letting-in.ts'
import { makeKeys } from './make-keys.ts'
import { createWhoComes } from './visitor.ts'

const texts = await makeKeys(), keys = await proofKeys(texts.signing), checking = await checkingKey(texts.checking)
const START = Date.UTC(2027, 0, 1), DAY = 86_400_000
let now = START
const lettingIn = createLettingIn({ who: createWhoComes({ checking: keys.checking, now: () => now }), signing: keys.signing, now: () => now })
const ask = async (path: string, headers: Record<string, string> = {}, body?: unknown, method = 'POST') => {
  const answered = (await lettingIn(new Request(`http://127.0.0.1${path}`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })))!
  return { status: answered.status, said: await answered.json() as Record<string, unknown>, set: answered.headers.get('set-cookie') ?? '' }
}
/** A browser on its first visit: the name it got, and the cookie it holds from then on. */
const browser = async () => { const { said, set } = await ask('/letting-in'); return { name: said.name as string, cookie: set.split(';')[0]! } }
const who = (headers: Record<string, string>, at = now) => createWhoComes({ checking, now: () => at }).comes(new Request('http://127.0.0.1/any', { headers }))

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

test('a cookie is not believed where another site sends it, and nobody is let in from there', async () => {
  const { name, cookie } = await browser()
  for (const more of [{ 'sec-fetch-site': 'same-origin' }, { origin: 'http://127.0.0.1' }] as Record<string, string>[]) expect(await who({ cookie, ...more })).toMatchObject({ name })
  for (const more of [{ 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'same-site' }, { origin: 'http://other.test' }, { origin: 'null' }] as Record<string, string>[]) {
    expect(await who({ cookie, ...more })).toMatchObject({ done: false, because: 'agent', why: expect.stringContaining('another site') })
    expect((await ask('/letting-in', { cookie, ...more })).status).toBe(403)
    expect((await ask('/letting-in/ai', { cookie, ...more }, { name: 'ada' })).status).toBe(401)
  }
  expect(await who({ authorization: 'Bearer one', cookie })).toMatchObject({ done: false, because: 'agent' })
  expect((await ask('/letting-in', {}, undefined, 'PUT')).status).toBe(405)
  expect(await lettingIn(new Request('http://127.0.0.1/letting-in/other', { method: 'POST' }))).toBeUndefined()
})

test('a line of a session has the name the Host gave', async () => {
  const definitions = definitionsInMemory([
    { form: 'definition/1', name: 'try/desk', means: 'A desk for whoever comes.', role: { for: ['person', 'ai'], sees: ['.'] } },
    { form: 'definition/1', name: 'try/room', means: 'A room with a desk.', contains: { desk: { of: 'try/desk' } } },
  ])
  const one = await browser(), two = await browser(), ada = await ask('/letting-in/ai', { cookie: two.cookie }, { name: 'ada' })
  const agent = async (headers: Record<string, string>) => {
    const read = await who(headers)
    if ('done' in read) throw new Error(read.why)
    return { agent: `${read.sort} ${read.name}`, ...(read.for === undefined ? {} : { for: read.for }) }
  }
  const byOne = await agent({ cookie: one.cookie }), byAda = await agent({ authorization: `Bearer ${ada.said.proof}` })
  const { session } = await startSession({ definitions, name: 'try-1', by: byOne, scenario: 'try/room' })
  for (const by of [byOne, byAda]) expect(await session!.send(by, { do: 'request', session: 'try-1', component: '/desk', action: 'take' })).toMatchObject({ done: true })
  const seen = await session!.send(byOne, { do: 'look', session: 'try-1', from: '/desk', component: '/desk' }) as Done
  expect(seen.written!.map(line => [line.by, line.action])).toEqual([[`person ${one.name}`, 'take'], [`ai ada for ${two.name}`, 'take']])
})
