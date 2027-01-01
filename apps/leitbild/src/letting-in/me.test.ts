// What a person calls themselves goes along with the cookie, and only the browser itself says it.
import { expect, test } from 'bun:test'
import { type Proven, isCalled, proofKeys } from '@leitbild/scenario'
import { createLettingIn } from './letting-in.ts'
import { makeKeys } from './make-keys.ts'
import { createMe, responsibleIn } from './me.ts'
import { createWhoComes } from './visitor.ts'

const SITE = 'https://a.test', keys = await proofKeys((await makeKeys()).signing), given = { who: createWhoComes({ checking: keys.checking, sites: [SITE] }), signing: keys.signing }, lettingIn = createLettingIn(given), me = createMe(given)
const ask = async (path: string, headers: Record<string, string>, body?: unknown, method = 'POST') => {
  const request = new Request(`http://127.0.0.1${path}`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), back = (await lettingIn(request) ?? await me(request))!
  return { status: back.status, said: await back.json() as Record<string, unknown>, cookie: (back.headers.get('set-cookie') ?? '').split(';')[0]! }
}
const who = async (cookie: string): Promise<Proven> => await given.who.comes(new Request('http://127.0.0.1/any', { headers: { cookie } })) as Proven

test('a visitor says what they are called, keeps it when they come again, and takes it back', async () => {
  const first = await ask('/letting-in', {}), named = await ask('/letting-in/me', { cookie: first.cookie }, { called: 'Kari Nordmann' })
  expect(await who(named.cookie)).toEqual({ name: first.said.name as string, sort: 'person', called: 'Kari Nordmann' })
  const again = await ask('/letting-in', { cookie: named.cookie })
  expect((await ask('/letting-in/me', { cookie: again.cookie }, undefined, 'GET')).said).toEqual({ done: true, name: first.said.name, sort: 'person', called: 'Kari Nordmann' })
  expect(await who((await ask('/letting-in/me', { cookie: again.cookie }, { called: '' })).cookie)).toMatchObject({ called: '' })
  expect((await ask('/letting-in/out', { cookie: again.cookie })).cookie).toBe('agent=')
})
test('whoever comes reads who is responsible for this site, and nothing of it where nobody is named', async () => {
  const { cookie } = await ask('/letting-in', {}), asks = (): Request => new Request('http://127.0.0.1/letting-in/me', { headers: { cookie } })
  const responsible = responsibleIn(' Kari Nordmann <kari@example.org> ')
  expect(responsible).toEqual({ called: 'Kari Nordmann', address: 'kari@example.org' })
  expect(await (await createMe({ ...given, responsible })(asks()))!.json()).toMatchObject({ done: true, responsible: { called: 'Kari Nordmann', address: 'kari@example.org' } })
  expect(await (await me(asks()))!.json()).not.toHaveProperty('responsible')
  for (const said of ['', 'Kari Nordmann', 'kari@example.org', '<kari@example.org>', 'Kari <kari>', 'Kari <a@b> <c@d>', 'Kari <kari@example.org> and more']) expect(responsibleIn(said)).toBeUndefined()
})
test('what is no such text, another site, a program and nobody are refused', async () => {
  const { cookie } = await ask('/letting-in', {})
  for (const called of ['x'.repeat(61), ' Kari', 'Kari\nadmin', 'Ka\u202Eri', 7]) { expect(isCalled(called)).toBe(false); expect((await ask('/letting-in/me', { cookie }, { called })).status).toBe(400) }
  expect((await ask('/letting-in/me', { cookie, origin: 'https://b.test' }, { called: 'Kari' })).status).toBe(403)
  expect((await ask('/letting-in/me', { cookie, authorization: `Bearer ${cookie.slice('agent='.length)}` }, { called: 'Kari' })).status).toBe(401)
  expect((await ask('/letting-in/me', {}, undefined, 'GET')).status).toBe(401)
})
test('a proof that a page holds does not say it, for a script beside it can read that one', async () => {
  const { cookie } = await ask('/letting-in', {}), named = await ask('/letting-in/me', { cookie }, { called: 'Kari' })
  const handed = await ask('/letting-in', { cookie: named.cookie }, { proof: 'for a frame', site: SITE })
  expect(handed.said.done).toBe(true)
  expect(Buffer.from((handed.said.proof as string).split('.')[0]!, 'base64url').toString()).not.toContain('Kari')
})
