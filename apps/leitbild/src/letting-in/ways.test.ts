// Signing in with a passkey, and several ways into one account: against the whole of what the Host answers, a small device and a small service.
import { afterAll, afterEach, expect, setSystemTime, test } from 'bun:test'
import { Database } from 'bun:sqlite'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { looksAfter } from './look-after-people.ts'
import { makeKeys } from './make-keys.ts'
import { openPeople } from './people.ts'
import { smallDevice } from './small-device.ts'
import { smallService } from './small-service.ts'
import { type SwitchedOn, switchedOnBy } from './switched-on.ts'

const SITE = 'https://a.test', { signing } = await makeKeys(), service = await smallService(), folders: string[] = [], ends: (() => void)[] = [], MINUTE = 60_000
afterAll(() => service.stop())
afterEach(async () => { setSystemTime(); delete service.changes.is; for (const end of ends.splice(0)) end(); for (const folder of folders.splice(0)) await rm(folder, { recursive: true, force: true }) })
const newFolder = async (): Promise<string> => { const folder = await mkdtemp(join(tmpdir(), 'ways-')); folders.push(folder); return folder }
const site = async (home: string, more: Record<string, string> = {}): Promise<SwitchedOn> => {
  const on = await switchedOnBy({ LETTING_IN_SIGNING_KEY: signing, SESSION_SERVER: 'http://127.0.0.1:1', WORKSPACE_HOST_HOME: home, SITE_ADDRESS: SITE, ...service.env, ...more }) as SwitchedOn
  ends.push(on.stop)
  return on
}
type Said = { readonly status: number; readonly [name: string]: any }
type Changes = Parameters<ReturnType<typeof smallDevice>['uses']>[1]
/** A browser with a page of the site in it, and the device it runs on. */
const browser = (on: SwitchedOn, device = smallDevice(SITE)) => {
  const jar = new Map<string, string>()
  /** `null`: sent, with nothing in it. */
  const ask = async (path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Response> => {
    const address = new URL(path, SITE)
    if (address.origin !== SITE) return fetch(address, { redirect: 'manual' })
    expect([path, on.has(address.pathname)]).toEqual([path, true])
    const back = (await on.answers(new Request(address, { ...(body === undefined ? {} : { method: 'POST', ...(body === null ? {} : { body: JSON.stringify(body) }) }), headers: { origin: SITE, cookie: [...jar].map(([name, is]) => `${name}=${is}`).join('; '), ...headers } }), { timeout: () => undefined } as never))!
    for (const set of back.headers.getSetCookie()) { const cookie = Bun.Cookie.parse(set); if (cookie.maxAge === 0) jar.delete(cookie.name); else jar.set(cookie.name, cookie.value) }
    return back
  }
  const said = async (path: string, body?: unknown, headers?: Record<string, string>): Promise<Said> => { const back = await ask(path, body, headers); return { status: back.status, ...await back.json() as object } }
  const passkey = async (what: 'new' | 'sign in' | 'confirm' | 'add', changes: Changes = {}, asks: object = {}): Promise<Said> => {
    const question = await said('/letting-in/passkey', { for: what, ...asks })
    if (question.done !== true) return question
    return what === 'new' || what === 'add' ? said('/letting-in/passkey/made', device.makes(question as never, changes)) : said('/letting-in/passkey/used', device.uses(question as never, changes))
  }
  const google = async (more = ''): Promise<{ readonly status: number; readonly to: string; readonly words: string }> => {
    const there = await ask(`/letting-in/with/other?back=/scenarios/%3Faccount${more}`), to = there.headers.get('location')
    if (to === null) return { status: there.status, to: '', words: await there.text() }
    const back = await ask((await ask(to)).headers.get('location')!)
    return { status: back.status, to: back.headers.get('location') ?? '', words: await back.text() }
  }
  const ways = async (): Promise<readonly { readonly id: string; readonly with: string; readonly 'just used'?: true }[]> => (await said('/letting-in/ways')).ways
  return {
    jar, device, ask, said, passkey, google, ways, come: () => said('/letting-in', null), me: () => said('/letting-in/me'),
    takesOff: async (which: string) => said('/letting-in/ways', { 'take off': (await ways()).find(way => way.with === which && !way['just used'])?.id ?? 'none' }),
    copy: () => { const other = browser(on, device); for (const [name, is] of jar) other.jar.set(name, is); return other },
  }
}
type Browser = ReturnType<typeof browser>
/** Somebody who begins with a passkey, and is signed in. */
const begins = async (on: SwitchedOn): Promise<Browser & { readonly name: string }> => { const one = browser(on), { name } = await one.come(); expect(await one.passkey('new')).toMatchObject({ status: 200, 'signed in': 'new' }); return { ...one, name } }

test('somebody new keeps the name of the visitor, and with the same passkey is the same person in another browser, where its visitor waits', async () => {
  for (const kind of ['ES256', 'RS256', 'EdDSA'] as const) {
    const on = await site(await newFolder()), kari = browser(on, smallDevice(SITE, kind)), { name } = await kari.come()
    await kari.said('/letting-in/me', { called: 'Kari' })
    expect(await kari.me()).toMatchObject({ 'signed in': false, 'with a passkey': true, 'sign in with': [{ name: 'other' }] })
    expect(await kari.passkey('new')).toEqual({ status: 200, done: true, 'signed in': 'new' })
    expect(await kari.me()).toMatchObject({ name, called: 'Kari', 'signed in': true })
    expect([...kari.jar.keys()]).toEqual(['agent'])
    const phone = browser(on, kari.device), { name: visitor } = await phone.come()
    expect(await phone.passkey('sign in')).toEqual({ status: 200, done: true, 'signed in': 'known' })
    expect(await phone.me()).toMatchObject({ name, called: 'Kari' })
    await phone.said('/letting-in/out', {})
    expect((await phone.come()).name).toBe(visitor)
  }
}, 20_000)
test('whose answer was lost after the account was made begins no second one without a word, and finds the first', async () => {
  const on = await site(await newFolder()), one = browser(on), { name } = await one.come(), before = one.copy()
  expect((await one.passkey('new')).status).toBe(200)
  // The browser still has the cookie of the visitor, whose name is now that of an account.
  expect(await before.passkey('new')).toMatchObject({ status: 409, instead: expect.stringContaining('I have been here before') })
  expect(await before.passkey('sign in')).toMatchObject({ 'signed in': 'known' }); expect((await before.me()).name).toBe(name)
})
test('"not mine": somebody new gets a name of their own, and the visitor waits', async () => {
  const one = browser(await site(await newFolder())), { name: visitor } = await one.come()
  await one.passkey('new', {}, { 'not mine': true })
  expect(await one.me()).toMatchObject({ 'signed in': true }); expect((await one.me()).name).not.toBe(visitor)
  await one.said('/letting-in/out', {})
  expect((await one.come()).name).toBe(visitor)
})
test('each thing that is wrong with an answer of a device, by itself, lets nobody in and makes nobody', async () => {
  const on = await site(await newFolder()), kari = await begins(on), ola = await begins(on), one = browser(on, kari.device), { name } = await one.come(), [its] = kari.device.passkeys, [his] = ola.device.passkeys
  const wrong: Record<string, Changes> = {
    'another address': { origin: 'https://b.test' }, 'an address that begins like it': { origin: `${SITE}.b.test` }, 'for another site': { site: 'b.test' }, 'the other kind of answer': { kind: 'webauthn.make' }, 'in a frame': { said: { crossOrigin: true } }, 'over a frame': { said: { topOrigin: 'https://b.test' } },
    'nobody there': { flags: 4 }, 'nobody asked': { flags: 1 }, 'a question of their own': { said: { challenge: Buffer.from('mine').toString('base64url') } }, 'no question': { said: { challenge: undefined } },
  }
  for (const [what, changes] of Object.entries(wrong)) for (const how of ['sign in', 'new'] as const) {
    expect([what, how, (await one.passkey(how, changes)).status]).toEqual([what, how, 403])
    expect(await one.me()).toMatchObject({ name, 'signed in': false })
  }
  for (const [what, changes] of Object.entries({ 'signed with the key of another': { by: his! }, 'it names another account': { person: ola.name }, 'it names none': { person: null } })) expect([what, (await one.passkey('sign in', changes)).status]).toEqual([what, 403])
  expect((await one.passkey('new', { publicKey: 'bm8ga2V5' })).status).toBe(403)
  expect(await one.me()).toMatchObject({ name, 'signed in': false })
  // A number that is known here is never written again, for whomever.
  expect((await one.passkey('new', { number: its!.number })).status).toBe(409)
  expect(await one.said('/letting-in/passkey/used', { id: 7 })).toMatchObject({ status: 403 })
  // And as it should be, it is good.
  kari.device.passkeys.splice(1)
  expect(await one.passkey('sign in')).toMatchObject({ 'signed in': 'known' })
})
test('an answer is good once, in its browser, for what was asked', async () => {
  const on = await site(await newFolder()), kari = await begins(on), phone = browser(on, kari.device), other = browser(on)
  await phone.come(); await other.come()
  const question = await phone.said('/letting-in/passkey', { for: 'sign in' }), held = phone.copy(), answer = kari.device.uses(question as never)
  expect(await other.said('/letting-in/passkey/used', answer)).toMatchObject({ status: 403, why: expect.stringContaining('this browser') })
  expect(await phone.said('/letting-in/passkey/made', { ...answer, publicKey: kari.device.passkeys[0]!.publicKey })).toMatchObject({ status: 403 })
  expect(await phone.said('/letting-in/passkey/used', answer)).toMatchObject({ status: 200 })
  // Also by somebody who has all the cookies of before.
  expect(await held.said('/letting-in/passkey/used', answer)).toMatchObject({ status: 403, why: expect.stringContaining('used already') })
  expect(await held.me()).toMatchObject({ 'signed in': false })
  // A question to sign in does not serve to show once more who one is, nor one of before the site started again.
  const late = await phone.said('/letting-in/passkey', { for: 'sign in' })
  setSystemTime(new Date(Date.now() + 5 * MINUTE))
  expect(await phone.said('/letting-in/passkey/used', kari.device.uses(late as never))).toMatchObject({ status: 403, why: expect.stringContaining('5 minutes') })
})
test('two answers to one question at once make one account', async () => {
  const on = await site(await newFolder()), one = browser(on)
  await one.come()
  const question = await one.said('/letting-in/passkey', { for: 'new' }), answers = [one.device.makes(question as never), one.device.makes(question as never)], twin = one.copy()
  expect((await Promise.all([one.said('/letting-in/passkey/made', answers[0]), twin.said('/letting-in/passkey/made', answers[1])])).map(({ status }) => status).sort()).toEqual([200, 403])
})
test('a passkey that is not known begins no account', async () => {
  const on = await site(await newFolder()), kari = await begins(on), elsewhere = browser(on)
  await elsewhere.come()
  elsewhere.device.makes({ challenge: '', site: 'a.test', person: kari.name })
  expect(await elsewhere.passkey('sign in')).toMatchObject({ status: 403, why: expect.stringContaining('does not know this passkey') })
  expect(await elsewhere.me()).toMatchObject({ 'signed in': false })
})
test('only a page of this site in its own browser asks, at the address that the setting names', async () => {
  const home = await newFolder(), on = await site(home), one = browser(on)
  await one.come()
  for (const headers of [{ origin: 'https://b.test' }, { 'sec-fetch-site': 'cross-site' }] as Record<string, string>[]) for (const path of ['/letting-in/passkey', '/letting-in/passkey/used', '/letting-in/ways']) expect((await one.said(path, { for: 'new' }, headers)).status).toBe(403)
  expect((await one.said('/letting-in/passkey', { for: 'new' }, { authorization: `Bearer ${one.jar.get('agent')}` })).status).toBe(401)
  expect((await one.ask('/letting-in/passkey')).status).toBe(405)
  for (const sent of [{}, { for: 'all' }, { for: 'sign in', 'not mine': true }, { for: 'new', more: 1 }]) expect((await one.said('/letting-in/passkey', sent)).status).toBe(400)
  // The same site at another address: what the request says of itself changes nothing.
  const moved = browser(await site(home, { SITE_ADDRESS: 'https://c.test' }))
  await moved.come()
  expect(await moved.said('/letting-in/passkey', { for: 'sign in' })).toMatchObject({ status: 403, why: expect.stringContaining('https://c.test') })
})

test('a way is added, one taken off and the account deleted only by whoever signed in again, for ten minutes, and not by a copy of the cookie', async () => {
  const on = await site(await newFolder()), kari = await begins(on), copied = kari.copy()
  const refused = async (who: Browser): Promise<void> => {
    expect([(await who.passkey('add')).status, (await who.google('&for=add')).status, (await who.takesOff('other')).status, (await who.said('/letting-in/forget', { account: 'all of it' })).status]).toEqual([403, 403, 403, 403])
    expect(await who.said('/letting-in/ways')).not.toHaveProperty('signed in again for')
  }
  await refused(kari)
  expect(await kari.passkey('confirm')).toMatchObject({ status: 200, 'signed in again': true })
  expect((await kari.said('/letting-in/ways'))['signed in again for']).toBeWithin(590, 601)
  // The copy comes by the same sign-in, and has not the cookie of this browser.
  expect((await copied.me()).name).toBe(kari.name); await refused(copied)
  expect((await kari.google('&for=add')).to).toBe('/scenarios/?account#way=added')
  setSystemTime(new Date(Date.now() + 10 * MINUTE))
  await refused(kari)
  setSystemTime()
})
test('with Google as the first way a passkey is added, and both lead to the same person', async () => {
  const on = await site(await newFolder()), kari = browser(on), { name } = await kari.come()
  await kari.google()
  expect(await kari.passkey('confirm')).toMatchObject({ status: 409 })
  expect((await kari.google('&for=confirm')).to).toBe('/scenarios/?account#way=confirmed')
  expect(await kari.passkey('add')).toMatchObject({ status: 200, done: true })
  expect((await kari.said('/letting-in/ways')).ways).toEqual([
    { id: expect.any(String), with: 'other', called: 'A small service', 'works now': true, 'just used': true }, { id: expect.any(String), with: 'passkey', called: 'Passkey', made: expect.any(String), 'works now': true }])
  // The number that the service has for them is not told.
  expect(JSON.stringify(await kari.said('/letting-in/ways'))).not.toContain('"one"')
  const phone = browser(on, kari.device); await phone.come(); await phone.passkey('sign in')
  expect((await phone.me()).name).toBe(name)
})
test('whoever comes back from Google as somebody else, to confirm or to add, changes nothing and is told why', async () => {
  const on = await site(await newFolder()), kari = browser(on), ola = browser(on), { name } = await kari.come()
  await kari.google(); await ola.come(); service.changes.is = 'ola'; await ola.google()
  // Ola's account there, in Kari's browser.
  expect(await kari.google('&for=confirm')).toMatchObject({ status: 403, words: expect.stringContaining('another account') })
  expect(await kari.said('/letting-in/ways')).not.toHaveProperty('signed in again for')
  delete service.changes.is; await kari.google('&for=confirm'); service.changes.is = 'ola'
  expect(await kari.google('&for=add')).toMatchObject({ status: 409, words: expect.stringContaining('never joined') })
  expect([(await kari.me()).name, (await kari.ways()).length, (await ola.ways()).length]).toEqual([name, 1, 1])
  delete service.changes.is
  expect(await kari.google('&for=add')).toMatchObject({ status: 200, words: expect.stringContaining('already') })
  // Somebody who is not signed in has nothing to confirm, and is not signed in by it.
  const nobody = browser(on); await nobody.come()
  expect((await nobody.google('&for=confirm')).status).toBe(401)
  // Whoever signed out meanwhile neither.
  const there = await kari.ask('/letting-in/with/other?for=confirm'), back = await kari.ask(there.headers.get('location')!)
  await kari.said('/letting-in/out', {}); await kari.come()
  expect((await kari.ask(back.headers.get('location')!)).status).toBe(403)
  expect(await kari.me()).toMatchObject({ 'signed in': false })
})
test('a passkey of somebody else confirms nothing and is not added, and a question for one person does not serve another', async () => {
  const on = await site(await newFolder()), kari = await begins(on), ola = await begins(on), [his] = ola.device.passkeys
  const question = await kari.said('/letting-in/passkey', { for: 'confirm' })
  expect(question.among).toEqual([kari.device.passkeys[0]!.number])
  expect(await kari.said('/letting-in/passkey/used', ola.device.uses(question as never, { number: his!.number }))).toMatchObject({ status: 403, why: expect.stringContaining('another account') })
  await kari.passkey('confirm')
  expect(await kari.passkey('add', { number: his!.number })).toMatchObject({ status: 409, why: expect.stringContaining('never joined') })
  expect([(await kari.ways()).length, (await ola.ways()).length]).toEqual([1, 1])
  // Ola signs in, in this browser, between the question and the answer.
  const hers = await kari.said('/letting-in/passkey', { for: 'add' }), answer = kari.device.makes(hers as never), shared = browser(on, ola.device)
  for (const [name, is] of kari.jar) shared.jar.set(name, is)
  await shared.passkey('sign in'); await shared.passkey('confirm')
  expect((await shared.said('/letting-in/passkey/made', answer)).status).toBe(401)
  expect((await ola.ways()).length).toBe(1)
})
test('taking a way off ends every sign-in, also that of a copied cookie, and this browser goes on with a new one', async () => {
  const on = await site(await newFolder()), kari = await begins(on), phone = browser(on, kari.device)
  await kari.passkey('confirm'); await kari.google('&for=add')
  await phone.come(); await phone.passkey('sign in')
  const ai = (await kari.said('/letting-in/ai', { name: 'ada' })).proof as string, copied = kari.copy()
  expect(await kari.takesOff('other')).toEqual({ status: 200, done: true })
  for (const each of [phone, copied]) expect((await each.me()).status).toBe(401)
  expect(await browser(on).said('/letting-in/ai', { name: 'bo' }, { authorization: `Bearer ${ai}` })).toMatchObject({ status: 401 })
  expect(await kari.me()).toMatchObject({ name: kari.name, 'signed in': true })
  expect((await kari.ways()).map(way => way.with)).toEqual(['passkey'])
  // It still counts as signed in again, here alone.
  expect(await kari.passkey('add')).toMatchObject({ status: 200 })
  // With what was taken off one is somebody new.
  const other = browser(on); await other.come(); expect((await other.google()).to).toEndWith('#signed-in=new')
  expect((await other.me()).name).not.toBe(kari.name)
})
test('the way just used stays, so one is always left: also where two browsers at once each take off the way of the other', async () => {
  const on = await site(await newFolder()), kari = await begins(on), phone = browser(on)
  await kari.passkey('confirm'); await kari.google('&for=add')
  const used = (await kari.ways()).find(way => way['just used'])!
  expect(await kari.said('/letting-in/ways', { 'take off': used.id })).toMatchObject({ status: 409, why: expect.stringContaining('just now') })
  await phone.come(); await phone.google(); await phone.google('&for=confirm')
  const both = await Promise.all([kari.takesOff('other'), phone.takesOff('passkey')]), good = both.filter(({ done }) => done === true)
  expect(good).toHaveLength(1)
  const left = both[0]!.done ? kari : phone
  expect(await left.ways()).toHaveLength(1)
  // And it opens the account.
  expect(both[0]!.done ? await left.passkey('confirm') : await left.google('&for=confirm')).toMatchObject(both[0]!.done ? { status: 200 } : { status: 303 })
})
test('the only way in is not taken off, signed in again or not, and it is said what to do instead', async () => {
  const on = await site(await newFolder()), kari = await begins(on), [only] = await kari.ways(), tries = () => kari.said('/letting-in/ways', { 'take off': only!.id })
  const refused = { status: 409, why: expect.stringContaining('only way'), instead: expect.stringContaining('Add another way first') }
  expect(await tries()).toMatchObject(refused)
  await kari.passkey('confirm'); expect(await tries()).toMatchObject(refused)
  expect(await kari.ways()).toHaveLength(1)
})
test('an account that is deleted takes its passkey with it, and nobody gets in by that one again', async () => {
  const home = await newFolder(), on = await site(home), kari = await begins(on)
  await kari.passkey('confirm')
  expect(await kari.said('/letting-in/forget', { account: 'all of it' })).toMatchObject({ status: 200, done: true })
  await kari.come()
  expect((await kari.passkey('sign in')).status).toBe(403)
  const db = new Database(join(home, 'people.sqlite'), { readonly: true })
  try { expect([db.query('SELECT * FROM passkey').all(), db.query('SELECT * FROM service').all()]).toEqual([[], []]) } finally { db.close() }
})
test('somebody who was stopped does not come in with a passkey', async () => {
  const home = await newFolder(), on = await site(home), kari = await begins(on)
  looksAfter([home, 'stop', kari.name]); await kari.come()
  expect(await kari.passkey('sign in')).toMatchObject({ status: 403, why: expect.stringContaining('was stopped') })
})
test('the release of before opens the file with passkeys in it, signs in who came by a service, and deletes an account with its key', async () => {
  const home = await newFolder(), file = join(home, 'people.sqlite'), on = await site(home), kari = await begins(on), ola = browser(on)
  await ola.come(); await ola.google()
  const { name } = await ola.me()
  on.stop(); ends.splice(0)
  // What that release asks of the file, word for word (people.ts at 533eac624).
  const db = new Database(file, { create: true, strict: true })
  try {
    db.exec('PRAGMA busy_timeout = 1000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON')
    expect(db.query('PRAGMA user_version').get()).toEqual({ user_version: 1 })
    expect(db.query('SELECT person FROM service WHERE service = ? AND number = ?').get('other', 'one')).toEqual({ person: name })
    db.query('INSERT INTO service VALUES (?, ?, ?)').run('google', '12', kari.name)
    db.query('DELETE FROM signed WHERE person = ?').run(kari.name)
    db.query('DELETE FROM service WHERE person = ?').run(kari.name)
    db.query("UPDATE person SET called = '', made = 0, stopped = NULL, gone = ? WHERE name = ?").run(Date.now(), kari.name)
    expect(db.query('SELECT * FROM passkey').all()).toEqual([])
  } finally { db.close() }
})
test('a file from before passkeys is opened, and whoever is in it adds one', async () => {
  const home = await newFolder(), file = join(home, 'people.sqlite'), people = openPeople(file)
  people.signIn({ service: 'other', number: 'one', until: Date.now() + MINUTE, called: 'Kari' }); people.close()
  const before = new Database(file); before.exec('DROP TABLE passkey'); before.close()
  const kari = browser(await site(home)); await kari.come(); await kari.google(); await kari.google('&for=confirm')
  expect(await kari.passkey('add')).toMatchObject({ status: 200 })
  expect(await kari.me()).toMatchObject({ called: 'Kari' })
})

test('so many accounts there may be that only a passkey opens, where a number is set; whoever looks after the site reads how many there are', async () => {
  const home = await newFolder(), on = await site(home, { PASSKEY_ACCOUNTS: '2' }), kari = await begins(on), ola = await begins(on), third = browser(on)
  await third.come()
  const before = third.device.passkeys.length
  expect(await third.passkey('new')).toMatchObject({ status: 409, because: 'limit', why: expect.stringContaining('there may be 2') })
  // The device was not even asked.
  expect(third.device.passkeys.length).toBe(before)
  // Nobody else is kept out: who is known, and who comes by another way. And whoever has another way too does not count.
  const phone = browser(on, ola.device); await phone.come(); expect((await phone.passkey('sign in')).status).toBe(200)
  await kari.passkey('confirm'); await kari.google('&for=add')
  expect((await third.passkey('new')).status).toBe(200)
  expect(await ola.me()).not.toHaveProperty('accounts with a passkey alone')
  looksAfter([home, 'administers', ola.name])
  expect(await ola.me()).toMatchObject({ 'accounts with a passkey alone': 2 })
  expect(looksAfter([home, 'list']).at(-1)).toBe('3 in all, 2 of them with a passkey alone')
  const limits = async (of: SwitchedOn) => Object.fromEntries((await (await browser(of).ask('/letting-in/limits')).json() as { name: string; is: unknown }[]).map(({ name, is }) => [name, is]))
  expect(await limits(on)).toMatchObject({ passkeyAccounts: 2, passkeyTakes: 300, signedInAgain: 600 })
  expect(await limits(await site(await newFolder()))).toMatchObject({ passkeyAccounts: 'off' })
  expect(await limits(await site(await newFolder(), { SITE_ADDRESS: '' }))).not.toHaveProperty('passkeyAccounts')
})
test('a total of 0 takes no new ones, and all other ways go on', async () => {
  const one = browser(await site(await newFolder(), { PASSKEY_ACCOUNTS: '0' })); await one.come()
  expect(await one.passkey('new')).toMatchObject({ status: 409, because: 'limit' }); expect((await one.google()).status).toBe(303)
})
test('with no address set there are no passkeys and all else is as it was; with one that is none the log says so, and the services go on', async () => {
  const none = browser(await site(await newFolder(), { SITE_ADDRESS: '' })); await none.come()
  expect(await none.me()).not.toHaveProperty('with a passkey')
  expect((await none.passkey('new')).status).toBe(404)
  expect((await none.google()).status).toBe(303)
  const wrong = browser(await site(await newFolder(), { SITE_ADDRESS: 'a.test' })); await wrong.come()
  expect(await wrong.me()).toMatchObject({ 'sign in with': [{ name: 'other' }] }); expect(await wrong.me()).not.toHaveProperty('with a passkey')
  // Passkeys alone, with no service beside them.
  const alone = browser(await site(await newFolder(), { OPENID_SITE: '', OPENID_CALLED: '', OPENID_CLIENT_ID: '', OPENID_CLIENT_SECRET: '' })); await alone.come()
  expect(await alone.me()).toMatchObject({ 'signed in': false, 'sign in with': [], 'with a passkey': true })
  expect((await alone.passkey('new')).status).toBe(200)
})
test('a copy that is brought back brings back what was taken off since, and the script says whom to tell', async () => {
  const home = await newFolder(), file = join(home, 'people.sqlite'), copy = join(home, 'copy.sqlite'), people = openPeople(file)
  people.signIn({ service: 'other', number: 'one', until: Date.now() + MINUTE }); people.copyTo(copy); people.close()
  await writeFile(file, 'damaged '.repeat(1000))
  expect(looksAfter([home, 'bring-back', copy]).join('\n')).toContain('look at their ways of signing in')
})
