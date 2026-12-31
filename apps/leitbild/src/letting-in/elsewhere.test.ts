// A page that can use no cookie: of a site on the list, or of the Host itself in a frame there. It holds its proof itself.
import { afterAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeProof, proofKeys, whoIs } from '@leitbild/scenario'
import { norwayIn, sitesIn } from './elsewhere.ts'
import { createLettingIn } from './letting-in.ts'
import { makeKeys } from './make-keys.ts'
import { type OfSocket, createPassOn, socketWith } from './pass-on.ts'
import { createWhoComes } from './visitor.ts'
import { switchOn, switchedOnBy } from './switched-on.ts'

const LISTED = 'https://listed.test', OTHER = 'https://other.test', HOLDS_IT = '{"proof": "in the answer"}'
const { signing } = await makeKeys(), keys = await proofKeys(signing), folder = await mkdtemp(join(tmpdir(), 'elsewhere-'))
await Promise.all(['page/index.html', 'views/one/index.html'].map(path => Bun.write(join(folder, path), 'a page')))
/** It stands in for the server of the sessions, and says who came and what was sent. */
const sessions = Bun.serve<{ name: string }>({
  hostname: '127.0.0.1', port: 0,
  fetch: async (request, server) => {
    if (new URL(request.url).pathname !== '/messages') return new Response('a map')
    const who = await whoIs(request, keys.checking, Date.now())
    if ('done' in who) return Response.json(who, { status: 401 })
    return server.upgrade(request, { data: { name: who.name } }) ? undefined : Response.json({ done: true, name: who.name })
  },
  websocket: { data: {} as { name: string }, message: (socket, sent) => { if (sent === '') return; if (sent === 'end') return socket.close(); socket.send(`${socket.data.name}: ${sent}`) } },
})
const on = await switchOn({ signing, sessions: sessions.url.origin, sites: [LISTED], page: join(folder, 'page'), views: join(folder, 'views') })
const site = Bun.serve<OfSocket>({ hostname: '127.0.0.1', port: 0, fetch: (request, server) => on.answers(request, server), websocket: on.websocket })
const { answers, websocket } = createPassOn({ to: `${sessions.url.origin}/messages`, who: createWhoComes({ checking: keys.checking, sites: [LISTED] }), signing: keys.signing, limits: { provesIn: 50 } })
const hasty = Bun.serve<OfSocket>({ hostname: '127.0.0.1', port: 0, fetch: (request, server) => answers(request, server), websocket })
afterAll(async () => { for (const server of [site, hasty, sessions]) await server.stop(true); await rm(folder, { recursive: true, force: true }) })

const OWN = site.url.origin
const ask = async (path: string, headers: Record<string, string>, body?: string, method = 'POST') => {
  const back = await fetch(OWN + path, { method, headers, ...(body === undefined ? {} : { body }) }), text = await back.text()
  return { status: back.status, headers: back.headers, said: (text.startsWith('{') ? JSON.parse(text) : text) as Record<string, unknown> }
}
/** Let in with a proof the page holds: its name, and what it says with every message and first on every socket. */
const letIn = async (origin: string) => { const { name, proof } = (await ask('/letting-in', { origin }, HOLDS_IT)).said; return { name, bearer: `Bearer ${proof}` } }
const cookieOf = async (name: string) => `agent=${await makeProof({ name, sort: 'person' }, Date.now() + 100_000, keys.signing)}`
const socket = async (headers: Record<string, string>, sends: readonly string[], server = site): Promise<string[]> => {
  const heard: string[] = [], page = socketWith(new URL('/messages', server.url).href, headers), over = Promise.withResolvers<string[]>()
  page.onopen = () => sends.forEach(text => page.send(text))
  page.onmessage = ({ data }) => void heard.push(String(data))
  page.onclose = () => over.resolve(heard)
  return over.promise
}
const refusal = (why: string) => ({ done: false, because: 'agent', why: expect.stringContaining(why), instead: expect.any(String) })

test('the list is of sites as a browser says them; a wrong one is an error, and none is none', async () => {
  expect(sitesIn(' https://a.test  http://localhost:4100 ')).toEqual(['https://a.test', 'http://localhost:4100'])
  for (const text of [undefined, '', ' ']) expect(sitesIn(text)).toEqual([])
  for (const text of ['a.test', 'https://a.test/', 'https://a.test/page', 'https://*.a.test', '*', 'null', 'https://a.test,https://b.test', 'ftp://a.test', 'https://a.test;script-src']) expect(() => sitesIn(text)).toThrow('SITES_THAT_MAY_COME')
  await expect(switchedOnBy({ LETTING_IN_SIGNING_KEY: signing, SESSION_SERVER: OWN, SITES_THAT_MAY_COME: 'a.test' })).rejects.toThrow('SITES_THAT_MAY_COME')
})

test('the page of a session is told where Norway is shown in 3D only where that site is on the list', async () => {
  const design = 'https://synergon.mightwork.ai', page = '<div id="page" data-view="scenario"></div>', own = await mkdtemp(join(tmpdir(), 'norway-'))
  try {
    await Bun.write(join(own, 'index.html'), page)
    const told = async (sites: readonly string[]) => {
      const { answers: gives } = await switchOn({ signing, sessions: OWN, sites, page: own, views: join(folder, 'views') })
      return (await gives(new Request('http://127.0.0.1/scenarios/?session=one&role=/desk'), site as never))!.text()
    }
    expect(await told([LISTED, design])).toBe(`<div id="page" data-view="scenario" data-norway="${design}/worlds/norway/session.html"></div>`)
    for (const sites of [[], [LISTED]]) expect(await told(sites)).toBe(page)
  } finally { await rm(own, { recursive: true, force: true }) }
  // Somebody who tries it on one machine says where that site runs; it too must be on the list.
  expect([norwayIn(['http://localhost:4180'], 'http://localhost:4180'), norwayIn([design], 'http://localhost:4180')]).toEqual(['http://localhost:4180/worlds/norway/session.html', undefined])
})

test('a page of a listed site is given its proof in the answer and no cookie, and keeps its name with it', async () => {
  const first = await ask('/letting-in', { origin: LISTED, 'sec-fetch-site': 'cross-site' }, HOLDS_IT)
  expect(first.status).toBe(200)
  expect(first.said).toEqual({ done: true, name: expect.stringMatching(/^visitor /), sort: 'person', until: expect.any(Number), proof: expect.any(String) })
  expect(['set-cookie', 'access-control-allow-origin', 'vary', 'access-control-allow-credentials'].map(name => first.headers.get(name))).toEqual([null, LISTED, 'origin', null])
  const { name, proof } = first.said, authorization = `Bearer ${proof}`
  expect((await ask('/letting-in', { origin: LISTED, authorization }, HOLDS_IT)).said).toMatchObject({ done: true, name })
  const sent = await ask('/messages', { origin: LISTED, 'sec-fetch-site': 'cross-site', authorization }, '{}')
  expect([sent.status, sent.said, sent.headers.get('access-control-allow-origin')]).toEqual([200, { done: true, name }, LISTED])
})

test('no cookie counts from another site, listed or not, and a listed page can read why it was refused', async () => {
  const cookie = await cookieOf('one'), back = await ask('/messages', { origin: LISTED, cookie }, '{}')
  expect([back.status, back.said, back.headers.get('access-control-allow-origin')]).toEqual([401, refusal('No proof'), LISTED])
  expect((await ask('/letting-in', { origin: LISTED, cookie })).said).toEqual(refusal('no cookie'))
  expect((await ask('/letting-in', { origin: LISTED, cookie }, HOLDS_IT)).said.name).not.toBe('one')
  // An AI is let in by a page of this site only.
  const { bearer } = await letIn(LISTED), ai = await ask('/letting-in/ai', { origin: LISTED, authorization: bearer }, '{"name": "ada"}')
  expect([ai.status, ai.headers.get('access-control-allow-origin')]).toEqual([401, null])
})

test('a page of any other site is refused, with a proof as well, and its browser gives it nothing to read', async () => {
  const { bearer } = await letIn(OWN)
  for (const origin of [OTHER, 'null', 'https://listed.test.other.test', 'http://listed.test']) {
    for (const [path, body, status] of [['/letting-in', HOLDS_IT, 403], ['/messages', '{}', 401]] as const) {
      const back = await ask(path, { origin, authorization: bearer }, body)
      expect([back.status, back.said, back.headers.get('access-control-allow-origin')]).toEqual([status, refusal('another site'), null])
    }
    expect((await ask('/messages', { origin }, undefined, 'OPTIONS')).headers.get('access-control-allow-origin')).toBeNull()
    expect((await socket({ origin }, [bearer, 'first', 'end'])).map(text => JSON.parse(text))).toEqual([refusal('another site')])
  }
})

test('asked whether a page may ask, the Host says yes to a listed site alone, at these two addresses alone', async () => {
  const asks = { 'access-control-request-method': 'POST', 'access-control-request-headers': 'authorization,content-type' }
  for (const path of ['/letting-in', '/messages']) {
    const { status, headers } = await ask(path, { origin: LISTED, ...asks }, undefined, 'OPTIONS')
    expect(status).toBe(204)
    expect(['origin', 'methods', 'headers'].map(name => headers.get(`access-control-allow-${name}`))).toEqual([LISTED, 'POST', 'authorization, content-type'])
  }
  for (const path of ['/letting-in/ai', '/scenarios/', '/views/one/']) expect((await ask(path, { origin: LISTED, ...asks }, undefined, 'OPTIONS')).headers.get('access-control-allow-origin')).toBeNull()
})

test('a page of the Host in a frame elsewhere has no cookie to send, and comes with a proof it holds in the same way', async () => {
  const own = { origin: OWN, 'sec-fetch-site': 'same-origin' }, { said, headers } = await ask('/letting-in', own, HOLDS_IT), bearer = `Bearer ${said.proof}`
  expect(headers.get('set-cookie')).toBeNull()
  expect((await ask('/messages', { ...own, authorization: bearer }, '{}')).said).toEqual({ done: true, name: said.name })
  expect(await socket({ origin: OWN }, [bearer, 'first', 'end'])).toEqual([`${said.name}: first`])
  // The proof in the cookie is never told to a script; and what is not understood is taken for neither.
  const cookie = await cookieOf('one')
  expect((await ask('/letting-in', { ...own, cookie }, HOLDS_IT)).said.name).not.toBe('one')
  expect((await ask('/letting-in', { ...own, cookie })).said).toEqual({ done: true, name: 'one', sort: 'person', until: expect.any(Number) })
  for (const body of ['{}', 'proof', '{"proof": true}']) expect((await ask('/letting-in', own, body)).status).toBe(400)
})

test('a proof a page holds is good for a day, and brings the same name until thirty days after it was made', async () => {
  const DAY = 86_400_000, START = Date.UTC(2027, 0, 1)
  let now = START
  const lettingIn = createLettingIn({ who: createWhoComes({ checking: keys.checking, now: () => now, sites: [LISTED] }), signing: keys.signing, now: () => now })
  const come = async (headers: Record<string, string>, body = HOLDS_IT) => {
    const back = (await lettingIn(new Request('http://127.0.0.1/letting-in', { method: 'POST', headers, body })))!
    return { status: back.status, set: back.headers.get('set-cookie'), said: await back.json() as { name: string; until: number; proof: string } }
  }
  const { said } = await come({ origin: LISTED }), authorization = `Bearer ${said.proof}`, held = new Request('http://127.0.0.1/', { headers: { authorization } })
  expect(said.until).toBe(START + DAY)
  expect(await whoIs(held, keys.checking, START + DAY - 1)).toEqual({ name: said.name, sort: 'person' })
  expect(await whoIs(held, keys.checking, START + DAY)).toMatchObject({ done: false, because: 'agent' })
  now = START + 30 * DAY - 1
  expect((await come({ origin: LISTED, authorization })).said).toMatchObject({ name: said.name, until: now + DAY })
  now = START + 30 * DAY
  expect((await come({ origin: LISTED, authorization })).said.name).not.toBe(said.name)
  // Put into a cookie it does not come to hold a year.
  now = START
  for (const more of [{ cookie: `agent=${said.proof}` }, { authorization }] as Record<string, string>[]) {
    const back = await come(more, '')
    expect([back.set !== null, back.said.name === said.name]).toEqual([true, false])
  }
})

test('a page of the Host is given a proof of its own person for a frame of a listed site, and nobody else is', async () => {
  const frame = (site: string) => JSON.stringify({ proof: 'for a frame', site }), own = { origin: OWN, cookie: await cookieOf('one') }
  const { status, said, headers } = await ask('/letting-in', own, frame(LISTED)), authorization = `Bearer ${said.proof}`
  expect([status, said.name, headers.get('set-cookie')]).toEqual([200, 'one', null])
  expect((said.until as number) - Date.now()).toBeLessThanOrEqual(86_400_000)
  // The page in the frame is the same person, over both ways.
  expect((await ask('/messages', { origin: LISTED, authorization }, '{}')).said).toEqual({ done: true, name: 'one' })
  expect(await socket({ origin: LISTED }, [authorization, 'first', 'end'])).toEqual(['one: first'])
  // It cannot be made anew there, nor made into another: not as it is, not in a cookie, not for one more frame.
  expect(await ask('/letting-in', { origin: LISTED, authorization }, HOLDS_IT)).toMatchObject({ status: 403, said: refusal('handed over') })
  expect(await ask('/letting-in', { cookie: `agent=${said.proof}` })).toMatchObject({ status: 403, said: refusal('handed over') })
  for (const more of [{ authorization }, { cookie: `agent=${said.proof}` }, { cookie: `agent=${(await letIn(OWN)).bearer.slice(7)}` }, {}, { ...own, authorization }] as Record<string, string>[]) {
    expect(await ask('/letting-in', more, frame(LISTED))).toMatchObject({ status: 401, said: refusal('with its cookie') })
  }
  for (const site of [OTHER, OWN, '*', `${LISTED}/`]) expect(await ask('/letting-in', own, frame(site))).toMatchObject({ status: 403, said: refusal('not on the list') })
  for (const origin of [LISTED, OTHER]) expect((await ask('/letting-in', { ...own, origin }, frame(LISTED))).status).toBe(403)
  for (const body of ['{"proof":"for a frame"}', `{"proof":"in the answer","site":"${LISTED}"}`]) expect((await ask('/letting-in', own, body)).status).toBe(400)
})

test('the first text on a socket is the proof: it is not answered, and what follows goes on in its order', async () => {
  const { name, bearer } = await letIn(LISTED)
  expect(await socket({ origin: LISTED }, [bearer, 'first', 'second', 'end'])).toEqual([`${name}: first`, `${name}: second`])
  // Also where a cookie came with it: the page says who it is.
  expect(await socket({ origin: OWN, cookie: await cookieOf('one') }, [bearer, 'first', 'end'])).toEqual([`${name}: first`])
})

test('a socket whose first text proves nobody is told so once, and nothing on it goes on', async () => {
  const over = await makeProof({ name: 'one', sort: 'person' }, Date.now() - 1, keys.signing), { bearer } = await letIn(LISTED)
  for (const [first, why] of [['{"do": "look"}', 'No proof'], [bearer.slice('Bearer '.length), 'No proof'], ['Bearer no.proof', 'not made here'], [`Bearer ${over}`, 'no longer']] as const) {
    expect((await socket({ origin: LISTED }, [first, bearer, 'first', 'end'])).map(text => JSON.parse(text))).toEqual([refusal(why)])
  }
  expect((await socket({ origin: LISTED }, [], hasty)).map(text => JSON.parse(text))).toEqual([refusal('No proof')])
})

test('the new pages say who may frame them: the Host, and the sites on the list', async () => {
  const alone = await switchOn({ signing, sessions: sessions.url.origin, page: join(folder, 'page'), views: join(folder, 'views') })
  for (const path of ['/scenarios/', '/views/one/', '/views/none/', '/views/map/style.json']) {
    expect((await ask(path, {}, undefined, 'GET')).headers.get('content-security-policy')).toBe(`frame-ancestors 'self' ${LISTED}`)
    expect((await alone.answers(new Request(OWN + path), site))!.headers.get('content-security-policy')).toBe("frame-ancestors 'self'")
  }
})
