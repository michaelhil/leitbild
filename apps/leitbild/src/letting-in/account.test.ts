// Signing in, against a small service on this machine: who somebody is afterwards, what counts no longer, and that nothing is lost or let in where it goes wrong.
import { afterAll, afterEach, beforeEach, expect, test } from 'bun:test'
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeProof, proofKeys, whoIs } from '@leitbild/scenario'
import { backOf } from './account.ts'
import { looksAfter } from './look-after-people.ts'
import { makeKeys } from './make-keys.ts'
import { type People, openPeople } from './people.ts'
import { copyOfToday, signingInBy } from './signing-in.ts'
import { newKey, smallService } from './small-service.ts'
import { type SwitchedOn, switchedOnBy } from './switched-on.ts'

const { signing } = await makeKeys(), keys = await proofKeys(signing), service = await smallService(), folders: string[] = [], ends: (() => unknown)[] = [], DAY = 24 * 60 * 60 * 1000
/** Stands in for the server of the sessions, and for the assistant's: it says who came. */
const behind = Bun.serve<object>({ hostname: '127.0.0.1', port: 0, fetch: async (request, server) => {
  if (server.upgrade(request, { data: {} })) return undefined
  const proof = request.headers.get('authorization')!.slice('Bearer '.length)
  return Response.json({ who: await whoIs(request, keys.checking, Date.now()), said: JSON.parse(Buffer.from(proof.split('.')[0]!, 'base64url').toString()), proof })
}, websocket: { message: (socket, text) => { if (text !== '') socket.send('{"done":true}') } } })
afterAll(async () => { await service.stop(); await behind.stop(true) })
afterEach(async () => { for (const end of ends.splice(0).reverse()) await end(); for (const folder of folders.splice(0)) await rm(folder, { recursive: true, force: true }) })
beforeEach(() => { for (const name of Object.keys(service.changes)) delete service.changes[name as keyof typeof service.changes] })

const newFolder = async (): Promise<string> => { const folder = await mkdtemp(join(tmpdir(), 'people-')); folders.push(folder); return folder }
const BASE = { LETTING_IN_SIGNING_KEY: signing, SESSION_SERVER: behind.url.origin, AIS_SERVER: behind.url.origin, ASK_AIS_IN: 'yes' }
const site = async (home: string, more: Record<string, string> = service.env) => {
  const on = await switchedOnBy({ ...BASE, WORKSPACE_HOST_HOME: home, ...more }) as SwitchedOn
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, websocket: on.websocket, fetch: (request, server) => on.answers(request, server) })
  const stop = async (): Promise<void> => { await server.stop(true); on.stop() }
  ends.push(stop)
  return { at: server.url.origin, stop: async () => { ends.splice(ends.indexOf(stop), 1); await stop() } }
}
type Site = Awaited<ReturnType<typeof site>>
/** A browser: it holds cookies, and goes where it is sent. */
const browser = ({ at }: Pick<Site, 'at'>) => {
  const jar = new Map<string, string>()
  const ask = async (path: string, { body, headers = {}, ...how }: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<Response> => {
    const address = new URL(path, at), isHere = address.origin === at
    const back = await fetch(address, { redirect: 'manual', ...how, ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }), headers: { ...(isHere ? { cookie: [...jar].map(([name, is]) => `${name}=${is}`).join('; ') } : {}), ...headers } })
    if (isHere) for (const set of back.headers.getSetCookie()) { const cookie = Bun.Cookie.parse(set); if (cookie.maxAge === 0) jar.delete(cookie.name); else jar.set(cookie.name, cookie.value) }
    return back
  }
  const said = async (path: string, how: Parameters<typeof ask>[1] = {}): Promise<{ readonly [name: string]: any }> => { const back = await ask(path, how); return { status: back.status, ...await back.json() as object } }
  const signsIn = async (more = ''): Promise<{ readonly status: number; readonly to: string; readonly words: string }> => {
    const there = await ask(`/letting-in/with/other?back=/scenarios/%3Fmine${more}`), go = await ask(there.headers.get('location')!), back = await ask(go.headers.get('location')!)
    return { status: back.status, to: back.headers.get('location') ?? '', words: await back.text() }
  }
  const come = () => said('/letting-in', { method: 'POST' })
  return { jar, ask, said, signsIn, come, message: () => said('/messages', { body: { do: 'look' } }), copy: () => { const other = browser({ at }); for (const [name, is] of jar) other.jar.set(name, is); return other } }
}

test('whoever comes back as somebody new keeps the name of the visitor, and from then on only the sign-in counts', async () => {
  const on = await site(await newFolder()), kari = browser(on), { name } = await kari.come()
  await kari.said('/letting-in/me', { body: { called: 'Kari' } })
  expect(await kari.said('/letting-in/me')).toEqual({ status: 200, done: true, name, sort: 'person', called: 'Kari', 'signed in': false, 'sign in with': [{ name: 'other', called: 'A small service' }] })
  const old = kari.copy(), ai = (await kari.said('/letting-in/ai', { body: { name: 'ada' } })).proof as string
  expect(await kari.signsIn()).toMatchObject({ status: 303, to: '/scenarios/?mine#signed-in=new' })
  expect([...kari.jar.keys()]).toEqual(['agent'])
  expect(await kari.said('/letting-in/me')).toMatchObject({ name, called: 'Kari', 'signed in': true })
  expect(await kari.come()).toMatchObject({ status: 200, name, called: 'Kari' })
  // The server of the sessions is told the name and what they are called, and not by which sign-in they come.
  expect(await kari.message()).toMatchObject({ who: { name, sort: 'person', called: 'Kari' } })
  expect((await kari.message()).said).toHaveProperty('signed', 'yes')
  // What was good before counts no longer: the visitor's cookie, wherever a copy of it is, and the AIs that came with it.
  expect(await old.message()).toMatchObject({ status: 401, because: 'agent' })
  expect(await browser(on).said('/messages', { body: {}, headers: { authorization: `Bearer ${ai}` } })).toMatchObject({ status: 401 })
  const again = await old.come()
  expect(again).toMatchObject({ status: 200, 'signed out': true }); expect(again.name).not.toBe(name)
})
test('on a second computer it is the same person, and what the visitor there has made waits until they sign out', async () => {
  const on = await site(await newFolder()), home = browser(on), phone = browser(on), { name } = await home.come(), { name: visitor } = await phone.come()
  await home.signsIn(); await home.said('/letting-in/me', { body: { called: 'Kari' } })
  expect((await phone.signsIn()).to).toEndWith('#signed-in=known')
  expect(await phone.said('/letting-in/me')).toMatchObject({ name, called: 'Kari' })
  expect(await phone.said('/letting-in/out', { method: 'POST' })).toEqual({ status: 200, done: true })
  expect((await phone.come()).name).toBe(visitor)
  expect([...phone.jar.keys()]).toEqual(['agent'])
  expect((await home.message()).status).toBe(200)
  // The same where it was ended from elsewhere: then it is said.
  await phone.signsIn()
  await home.said('/letting-in/out', { body: { all: true } })
  expect((await phone.message()).status).toBe(401)
  expect(await phone.come()).toMatchObject({ name: visitor, 'signed out': true })
})
test('signing out where the sign-in has ended already does not lose the visitor that waits', async () => {
  const on = await site(await newFolder()), home = browser(on), phone = browser(on), { name: visitor } = await phone.come()
  await home.come(); await home.signsIn(); await phone.signsIn()
  // It is made anew with every visit, so it does not end before the sign-in does.
  const waited = phone.jar.get('visitor-waits')
  await Bun.sleep(5); await phone.come()
  expect([phone.jar.has('visitor-waits'), phone.jar.get('visitor-waits') === waited]).toEqual([true, false])
  await home.said('/letting-in/out', { body: { all: true } })
  expect(await phone.said('/letting-in/out', { body: { all: true } })).toMatchObject({ done: true, told: expect.stringContaining('already') })
  expect((await phone.come()).name).toBe(visitor)
})
test('"not mine": somebody new gets a name of their own, and the visitor waits', async () => {
  const on = await site(await newFolder()), one = browser(on), { name: visitor } = await one.come()
  expect((await one.signsIn('&not-mine')).to).toEndWith('#signed-in=new')
  expect((await one.said('/letting-in/me')).name).not.toBe(visitor)
  await one.said('/letting-in/out', { method: 'POST' })
  expect((await one.come()).name).toBe(visitor)
})
test('two browsers that sign in for the first time at the same moment are one person', async () => {
  const on = await site(await newFolder()), both = [browser(on), browser(on)]
  for (const each of both) await each.come()
  expect((await Promise.all(both.map(each => each.signsIn()))).map(({ to }) => to.split('=')[1]).sort()).toEqual(['known', 'new'])
  const names = await Promise.all(both.map(async each => (await each.said('/letting-in/me')).name))
  expect(names[0]).toBe(names[1])
})
test('an AI stands and falls with the sign-in of its person in the browser that let it in', async () => {
  const on = await site(await newFolder()), kari = browser(on), phone = browser(on), sends = (proof: string) => browser(on).said('/messages', { body: {}, headers: { authorization: `Bearer ${proof}` } })
  for (const each of [kari, phone]) { await each.come(); await each.signsIn() }
  const [ada, bo] = [await kari.said('/letting-in/ai', { body: { name: 'ada' } }), await phone.said('/letting-in/ai', { body: { name: 'bo' } })]
  expect(Object.keys(ada)).not.toContain('signed')
  // Our own AIs are let in with a proof that goes to their program for one request.
  const { proof } = await kari.said('/ais'), third = await browser(on).said('/letting-in/ai', { body: { name: 'cy' }, headers: { authorization: `Bearer ${proof as string}` } })
  for (const each of [ada, bo, third]) expect((await sends(each.proof)).status).toBe(200)
  await kari.said('/letting-in/out', { method: 'POST' })
  expect([await sends(ada.proof), await sends(third.proof), await sends(bo.proof)].map(({ status }) => status)).toEqual([401, 401, 200])
})
test('the tools stand at a door of their own, and an AI is refused there too once its person has signed out', async () => {
  const on = await site(await newFolder(), { ...service.env, AIS_COME_WITH_TOOLS: 'yes' }), kari = browser(on), phone = browser(on)
  for (const each of [kari, phone]) { await each.come(); await each.signsIn() }
  const [ada, bo] = [await kari.said('/letting-in/ai', { body: { name: 'ada' } }), await phone.said('/letting-in/ai', { body: { name: 'bo' } })]
  const looks = (proof: string) => browser(on).said('/mcp', { body: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'look', arguments: { session: 's' } } }, headers: { authorization: `Bearer ${proof}`, 'content-type': 'application/json' } })
  for (const each of [ada, bo]) expect(JSON.parse((await looks(each.proof)).result.content[0].text).who).toMatchObject({ name: each.name, sort: 'ai' })
  await kari.said('/letting-in/out', { method: 'POST' })
  expect(await looks(ada.proof)).toMatchObject({ status: 401, done: false, why: expect.stringContaining('signed out'), instead: expect.stringContaining('Ask the person you come for') })
  expect((await looks(bo.proof)).status).toBe(200)
})
test('an open connection of somebody who signed out, or was stopped by the script, is closed', async () => {
  const home = await newFolder(), on = await site(home), kari = browser(on), ola = browser(on)
  await kari.come(); await kari.signsIn(); await ola.come()
  const open = ({ jar }: ReturnType<typeof browser>): Promise<WebSocket> => new Promise(opened => { const socket = new WebSocket(`${on.at.replace('http', 'ws')}/messages`, { headers: { cookie: `agent=${jar.get('agent')}` } } as never); socket.onmessage = () => opened(socket); socket.onopen = () => socket.send('{}') })
  const hers = await open(kari), his = await open(ola), { name } = await kari.said('/letting-in/me'), beside = openPeople(join(home, 'people.sqlite'))
  try { expect(beside.stops(name, true)).toBe(true) } finally { beside.close() }
  await new Promise(closed => { hers.onclose = closed })
  expect(his.readyState).toBe(WebSocket.OPEN)
  his.close()
  expect((await kari.message()).status).toBe(401)
  expect(await kari.signsIn()).toMatchObject({ status: 403, words: expect.stringContaining('was stopped') })
}, 20_000)
test('an account that is deleted leaves its name and nothing else, and nobody comes under that name again', async () => {
  const home = await newFolder(), on = await site(home), kari = browser(on), { name } = await kari.come()
  await kari.said('/letting-in/me', { body: { called: 'Kari' } })
  const visitor = kari.copy()
  await kari.signsIn()
  const signed = kari.copy()
  expect((await kari.said('/letting-in/forget', { body: {} })).status).toBe(400)
  expect((await kari.said('/letting-in/forget', { body: { account: 'all of it' }, headers: { origin: 'https://b.test' } })).status).toBe(403)
  // The cookie alone does not do: they show once more who they are.
  expect((await kari.said('/letting-in/forget', { body: { account: 'all of it' } })).status).toBe(403)
  expect((await kari.signsIn('&for=confirm')).to).toEndWith('#way=confirmed')
  expect(await kari.said('/letting-in/forget', { body: { account: 'all of it' } })).toEqual({ status: 200, done: true })
  for (const each of [visitor, signed]) expect((await each.message()).status).toBe(401)
  await kari.come(); await kari.signsIn()
  expect((await kari.said('/letting-in/me')).name).not.toBe(name)
  const { Database } = await import('bun:sqlite'), db = new Database(join(home, 'people.sqlite'), { readonly: true })
  try { expect(db.query('SELECT * FROM person WHERE name = ?').get(name)).toEqual({ name, called: '', made: 0, stopped: null, gone: expect.any(Number) }) } finally { db.close() }
})

test('each thing that is wrong with the answer of the service, by itself, signs nobody in', async () => {
  const on = await site(await newFolder()), one = browser(on), { name } = await one.come(), { changes } = service, now = Math.floor(Date.now() / 1000)
  const wrong: Record<string, () => unknown> = {
    'another question': () => { changes.says = { nonce: 'another' } }, 'another site': () => { changes.says = { aud: 'another-site' } }, 'two sites, and made for the other': () => { changes.says = { aud: ['a-site', 'b'], azp: 'b' } },
    'another service': () => { changes.says = { iss: 'https://b.test' } }, 'too old': () => { changes.says = { exp: now - 120 } }, 'no time': () => { changes.says = { exp: undefined } }, 'nobody': () => { changes.says = { sub: '' } },
    'a key it does not have': async () => { changes.signedBy = await newKey('second') }, 'another key under the same name': async () => { changes.signedBy = await newKey('first') },
    'no signature': () => { changes.bare = true }, 'it says that it is not signed': () => { changes.head = { alg: 'none' }; changes.bare = true }, 'a way its key is not for': () => { changes.head = { alg: 'HS256' } }, 'no key named': () => { changes.head = { kid: undefined } },
  }
  for (const [what, does] of Object.entries(wrong)) {
    for (const each of Object.keys(changes)) delete changes[each as keyof typeof changes]
    await does()
    expect([what, (await one.signsIn()).status]).toEqual([what, 502])
    expect(await one.said('/letting-in/me')).toMatchObject({ name, 'signed in': false })
  }
  expect([...one.jar.keys()]).toEqual(['agent'])
})
test('an answer that this browser did not ask for signs nobody in, nor one that comes twice, nor a link from another site', async () => {
  const on = await site(await newFolder()), one = browser(on), other = browser(on)
  await one.come(); const { name } = await other.come()
  const go = await one.ask((await one.ask('/letting-in/with/other')).headers.get('location')!), back = go.headers.get('location')!
  expect((await other.ask(back)).status).toBe(403)
  expect((await one.ask(back.replace(/state=[^&]+/, `state=${'x'.repeat(43)}`))).status).toBe(403)
  expect((await one.ask(back)).status).toBe(303)
  expect((await one.ask(back)).status).toBe(403)
  expect(await other.said('/letting-in/me')).toMatchObject({ name, 'signed in': false })
  expect((await other.ask('/letting-in/with/other', { headers: { 'sec-fetch-site': 'cross-site' } })).status).toBe(403)
  expect((await other.ask('/letting-in/with/another')).status).toBe(404)
  // Two pages may go there at once.
  const both = [await other.ask('/letting-in/with/other'), await other.ask('/letting-in/with/other')]
  for (const each of both) expect((await other.ask((await other.ask(each.headers.get('location')!)).headers.get('location')!)).status).toBe(303)
})
test('afterwards the page goes on at an address of this site, and nowhere else', () => {
  const HERE = 'https://a.test'
  expect(backOf('/scenarios/?session=x&role=/desk#in=secret', HERE)).toBe('/scenarios/?session=x&role=/desk')
  for (const said of [null, '', 'https://b.test/', '//b.test/', '/\\b.test', '\\\\b.test', 'scenarios', '/.//b.test/']) expect(backOf(said, HERE)).toBe('/scenarios/')
})

test('with no service named nothing is there that was not there before, and no file is made', async () => {
  const home = await newFolder(), on = await site(home, {}), one = browser(on), { name } = await one.come()
  expect(await one.said('/letting-in/me')).toEqual({ status: 200, done: true, name, sort: 'person' })
  expect((await one.message()).status).toBe(200)
  expect(await readdir(home)).toEqual([])
  // A proof that says a sign-in proves nobody where no file says that it stands.
  const signed = await makeProof({ name: 'one', sort: 'person', signed: 'x' }, Date.now() + 60_000, keys.signing)
  expect((await browser(on).said('/messages', { body: {}, headers: { authorization: `Bearer ${signed}` } })).status).toBe(401)
})
test('where something of signing in is broken the site runs, visitors come, and it is said that nobody can sign in', async () => {
  const damaged = await newFolder(), later = await newFolder()
  await writeFile(join(damaged, 'people.sqlite'), 'this is no such file'.repeat(500))
  const people = openPeople(join(later, 'people.sqlite')); people.close()
  const { Database } = await import('bun:sqlite'), db = new Database(join(later, 'people.sqlite')); db.exec('PRAGMA user_version = 99'); db.close()
  for (const [home, more] of [[damaged, service.env], [later, service.env], [await newFolder(), { GOOGLE_CLIENT_ID: 'x' }], [await newFolder(), { ...service.env, SIGNED_IN_DAYS: 'ninety' }]] as const) {
    const on = await site(home, more), one = browser(on), { name } = await one.come()
    expect(await one.said('/letting-in/me')).toMatchObject({ name, 'signed in': false, 'sign in with': [], broken: expect.stringContaining('does not work now') })
    expect((await one.message()).status).toBe(200)
    expect((await one.ask('/letting-in/with/other')).status).toBe(404)
  }
})
test('whoever signed in stays so when the site starts again, also with no service any more', async () => {
  const home = await newFolder(), before = await site(home), kari = browser(before), { name } = await kari.come(), old = kari.copy()
  await kari.signsIn()
  await before.stop()
  const after = await site(home, {}), again = browser(after), visitor = browser(after)
  again.jar.set('agent', kari.jar.get('agent')!), visitor.jar.set('agent', old.jar.get('agent')!)
  expect(await again.said('/letting-in/me')).toEqual({ status: 200, done: true, name, sort: 'person', called: '', 'signed in': true, 'sign in with': [] })
  expect((await visitor.message()).status).toBe(401)
})
test('a sign-in stands for so long after the last visit, and is written at most once a day', async () => {
  const home = await newFolder(); let now = Date.UTC(2026, 11, 31)
  const people: People = openPeople(join(home, 'people.sqlite'), () => now), its = people.signIn({ service: 's', number: '1', until: now + 10 * DAY }) as { name: string; signed: string }, agent = { name: its.name, sort: 'person', signed: its.signed } as const
  try {
    people.stays(its.signed, now + 10 * DAY + 1000)
    now += 10 * DAY; expect(people.knows(agent)).toBeUndefined()
    now -= DAY / 2; expect(people.knows(agent)).toBeDefined()
    people.stays(its.signed, now + 10 * DAY); now += 9 * DAY; expect(people.knows(agent)).toBeDefined()
    // Somebody else's sign-in under this name is none.
    expect(people.knows({ ...agent, name: 'another' })).toBeUndefined()
  } finally { people.close() }
})
test('a copy is made for each day, so many are held, and it is a whole file by itself', async () => {
  const home = await newFolder(), copies = join(home, 'copies'), people = openPeople(join(home, 'people.sqlite'))
  try {
    people.signIn({ service: 's', number: '1', until: Date.now() + DAY, called: 'Kari' })
    for (let day = 1; day <= 5; day += 1) for (const _ of [1, 2]) copyOfToday(people, copies, 3, Date.UTC(2026, 11, day))
  } finally { people.close() }
  expect((await readdir(copies)).sort()).toEqual(['people-2026-12-03.sqlite', 'people-2026-12-04.sqlite', 'people-2026-12-05.sqlite'])
  const copy = openPeople(join(copies, 'people-2026-12-05.sqlite'))
  try { expect(copy.all()).toMatchObject([{ called: 'Kari', signed: 1 }]); copy.endsEverySignIn(); expect(copy.all()).toMatchObject([{ signed: 0 }]) } finally { copy.close() }
})
test('whoever looks after the site sees who signed in, stops them and lets them in again, and puts a copy in the place of a damaged file', async () => {
  const home = await newFolder(), file = join(home, 'people.sqlite'), people = openPeople(file), copy = join(home, 'copy.sqlite')
  let name = ''
  try { ({ name } = people.signIn({ service: 's', number: '1', until: Date.now() + DAY, called: 'Kari' }) as { name: string }); people.copyTo(copy) } finally { people.close() }
  expect(looksAfter([home, 'list'])).toEqual([expect.stringMatching(new RegExp(`^${name} · Kari · since .+ · signed in in 1 browsers$`)), '1 in all'])
  looksAfter([home, 'stop', name]); expect(looksAfter([home, 'list'])[0]).toEndWith('0 browsers · STOPPED')
  looksAfter([home, 'let-in', name]); expect(looksAfter([home, 'list'])[0]).not.toContain('STOPPED')
  for (const wrong of [[], [home], [home, 'stop'], [home, 'stop', 'nobody'], [home, 'burn', name], [home, 'bring-back', copy], [home, 'bring-back', join(home, 'none')]]) expect(() => looksAfter(wrong)).toThrow()
  await writeFile(file, 'damaged '.repeat(1000))
  expect(looksAfter([home, 'bring-back', copy]).at(-1)).toContain('Restart the Host')
  expect(looksAfter([home, 'list'])[0]).toEndWith('Kari · since ' + new Date().toISOString().slice(0, 10) + ' · signed in in 0 browsers')
})
test('that somebody looks after the site stands in the proof of their own messages alone, from the word of the script until it is over', async () => {
  const home = await newFolder(), on = await site(home), kari = browser(on), other = { origin: 'https://b.test' }
  const { name } = await kari.come(), word = async () => [(await kari.message()).said.administers, (await kari.said('/letting-in/me')).administers]
  // A visitor is known by a cookie alone: nobody is put in charge who did not sign in.
  expect(() => looksAfter([home, 'administers', name])).toThrow()
  await kari.signsIn()
  expect(await word()).toEqual([undefined, undefined])
  expect(looksAfter([home, 'administers', name])).toEqual([`${name} looks after the site`])
  expect(await word()).toEqual(['always', 'always'])
  expect(looksAfter([home, 'list'])[0]).toEndWith('LOOKS AFTER THE SITE')
  // Not in the cookie, in no proof a page or an AI holds, and not from another site.
  await kari.come()
  const inText = (proof: string): object => JSON.parse(Buffer.from(proof.split('.')[0]!, 'base64url').toString()) as object, ai = (await kari.said('/letting-in/ai', { body: { name: 'ada' } })).proof as string
  const held = (await kari.said('/letting-in', { body: { proof: 'in the answer' }, headers: { authorization: `Bearer ${kari.jar.get('agent')}` } })).proof as string
  for (const proof of [kari.jar.get('agent')!, ai, held]) {
    expect(inText(proof)).not.toHaveProperty('administers')
    expect((await browser(on).said('/messages', { body: { do: 'look' }, headers: { authorization: `Bearer ${proof}` } })).said).not.toHaveProperty('administers')
  }
  expect((await kari.said('/messages', { body: { do: 'look' }, headers: other })).status).toBe(401)
  // For a time, then no more; and a time that is over is none.
  const soon = new Date(Date.now() + 1_500).toISOString()
  looksAfter([home, 'administers', name, 'until', soon])
  expect(await word()).toEqual(['for a time', 'for a time'])
  await Bun.sleep(1_600)
  expect(await word()).toEqual([undefined, undefined])
  for (const wrong of [[name, 'until', soon], [name, 'until', 'noon'], ['nobody']]) expect(() => looksAfter([home, 'administers', ...wrong])).toThrow()
  looksAfter([home, 'administers', name]); looksAfter([home, 'administers-no-more', name])
  expect(await word()).toEqual([undefined, undefined])
  // Whoever is stopped does nothing here, whatever they look after.
  looksAfter([home, 'administers', name]); looksAfter([home, 'stop', name])
  expect((await kari.message()).status).toBe(401)
}, 20_000)
test('its limits stand in the list that everybody can read, and each can be switched off', async () => {
  const home = await newFolder(), told: string[] = [], its = signingInBy({ ...service.env, WORKSPACE_HOST_HOME: home, SIGNED_IN_DAYS: 'off', COPIES_OF_PEOPLE: 'off' }, words => told.push(words))!
  its.stop()
  expect(its.limits.map(({ name, is }) => [name, is])).toEqual([['signedIn', 'off'], ['signingIn', 600], ['copiesOfPeople', 'off'], ['signedInAgain', 600]])
  expect([told, (await readdir(home)).includes('copies')]).toEqual([[], false])
  const on = await site(await newFolder()), listed = await (await fetch(`${on.at}/letting-in/limits`)).json() as { name: string }[]
  expect(listed.map(({ name }) => name)).toEqual(expect.arrayContaining(['signedIn', 'lookedAt', 'sockets']))
})
