// The bin and the list of one's own, over HTTP as the pages use them: what is taken away is there for nobody, comes back as it was, and is gone in its time.

import { afterEach, expect, test } from 'bun:test'
import { utimes } from 'node:fs/promises'
import { join } from 'node:path'
import { type Answer, type ListedBin, type ListedLimit, type ListedOwn, type Named, type Data, type Proven, checkAnswer, onlyFor, openTo } from '@leitbild/scenario'
import { howLong } from '../own-things.ts'
import { rightsOnDisk } from '../rights-on-disk.ts'
import { type Running, ada, one, start, temporary, two } from './room.ts'

const ends: (() => Promise<unknown>)[] = []
afterEach(async () => { for (const end of ends.splice(0).reverse()) await end() })
let free = Infinity
const server = async (limits = {}, folder?: string): Promise<Running & { readonly folder: string }> => {
  const place = folder === undefined ? await temporary() : undefined, at = folder ?? place!.folder, running = await start(at, limits, undefined, false, undefined, undefined, undefined, undefined, async () => free)
  free = Infinity
  if (place !== undefined) ends.push(place.clean)
  ends.push(running.close)
  return { ...running, folder: at }
}
const done = (answer: Answer): Extract<Answer, { done: true }> => { expect(answer).toMatchObject({ done: true }); expect(checkAnswer(answer).faults).toBeUndefined(); return answer as Extract<Answer, { done: true }> }
const refused = (answer: Answer, because: string, why: string): void => { expect(answer).toMatchObject({ done: false, because }); expect(answer.done ? '' : answer.why).toContain(why) }
const take = (session: string, role = '/desk'): Named<Data> => ({ do: 'request', session, component: role, action: 'take' }), look = (session: string): Named<Data> => ({ do: 'look', session })
const bright = (session: string, is: number): Named<Data> => ({ do: 'request', session, from: '/desk', component: '/lamp', action: 'set', with: { parameters: { bright: is } } })
const keep = (session: string, name: string): Named<Data> => ({ do: 'request', session, from: '/desk', component: '/', action: 'keep', with: { as: `agent/one/${name}`, means: `The room ${name}.` } })
const bin = (action: string, name: string, more: Named<Data> = {}): Named<Data> => ({ do: 'request', name, action, ...more })
const begun = async (on: Running, who = one): Promise<string> => done(await on.send(who, { do: 'start', scenario: 'try/room' })).session!
const all = async <T>(on: Running, which: string, who: Proven = one): Promise<readonly T[]> => done(await on.send(who, { do: 'look', all: which })).seen as unknown as readonly T[]
const mine = (on: Running, who?: Proven) => all<ListedOwn>(on, 'mine', who), inBin = (on: Running, who?: Proven) => all<ListedBin>(on, 'bin', who)

test('a session in the bin is there for nobody, and comes back as it was, with everybody who had a role', async () => {
  const on = await server(), session = await begun(on), named = `session/${session}`
  done(await on.send(two, take(session))), done(await on.send(two, bright(session, 70)))
  const socket = await on.socket(two)
  socket.send({ do: 'look', session, from: '/desk', component: '/lamp', open: true })
  done(await socket.next())
  // Tried, it says who is put out, and nothing is so.
  expect(done(await on.send(one, bin('take out', named, { tried: true }))).told).toContain('two has a role in it')
  done(await on.send(two, look(session)))
  refused(await on.send(two, bin('take out', named)), 'role', 'a person who is in charge')
  done(await on.send(one, bin('take out', named)))
  expect(await socket.next()).toMatchObject({ done: false })
  await socket.close()
  refused(await on.send(two, look(session)), 'name', `There is no session ${session}`)
  refused(await on.send(two, bin('bring back', named)), 'name', 'There is no session')
  refused(await on.send(one, look(session)), 'name', 'lies in the bin')
  refused(await on.send(one, bin('take out', named)), 'name', 'in the bin already')
  expect([await mine(on), await mine(on, two), await inBin(on, two), done(await on.send(one, { do: 'look' })).seen]).toEqual([[], [], [], []])
  expect(await inBin(on)).toMatchObject([{ name: named, scenario: 'try/room', by: 'person one', bytes: expect.any(Number), since: expect.any(String), 'gone at': expect.any(String) }])
  await on.pass(5)
  done(await on.send(one, bin('bring back', named)))
  expect(await on.send(two, { do: 'look', session, from: '/desk', component: '/lamp' })).toMatchObject({ done: true, seen: { parameters: { bright: 70 } } })
  expect(await inBin(on)).toEqual([])
})

test('it stays in the bin after the server began again, and whoever is in charge ends it for good', async () => {
  const before = await server(), session = await begun(before), named = `session/${session}`
  done(await before.send(one, { do: 'request', name: `session/${session}`, action: 'let in', with: { who: 'link', may: 'use' } }))
  done(await before.send(one, bin('take out', named)))
  await before.sessions.stop()
  const on = await server({}, before.folder)
  refused(await on.send(two, look(session)), 'name', 'There is no session')
  refused(await on.send(ada, bin('end', named)), 'name', 'There is no session')
  expect(await inBin(on)).toHaveLength(1)
  done(await on.send(one, bin('end', named)))
  expect([await inBin(on), on.definitions.names('session', true)]).toEqual([[], []])
  expect(await Bun.file(join(before.folder, 'data', 'rights', 'session', `${session}.json`)).exists()).toBe(false)
  refused(await on.send(one, bin('bring back', named)), 'name', 'There is no session')
})

test('the rights of a session and its place in the bin are kept beside each other, and neither is lost by the other', async () => {
  const place = await temporary(), tell = (): void => undefined, open = () => rightsOnDisk(place.folder, tell)
  ends.push(place.clean)
  const at = '2026-12-31T12:00:00Z', rights = onlyFor('one', at), first = await open(), one = 'session/a', other = 'session/b'
  await first.write(one, rights), await first.lay(one, { at, by: 'person one' }), await first.lay(other, { at })
  const again = await open()
  expect([again.of(one), again.binOf(one), again.of(other), again.binOf(other)]).toEqual([rights, { at, by: 'person one' }, undefined, { at }])
  await again.write(one, openTo('one', at))
  expect(again.binOf(one)).toEqual({ at, by: 'person one' })
  await again.lay(one, undefined), await again.lay(other, undefined)
  // One with nothing to say has no file, as before.
  const last = await open()
  expect([last.names(), last.of(one), last.binOf(one)]).toEqual([[one], openTo('one', at), undefined])
  await place.write('rights/session/a.json', '{"form": "rights/1", "bin": {"at": "yesterday"}}')
  const unread = await open()
  expect([unread.of(one), unread.binOf(one)]).toEqual(['unread', undefined])
  expect(unread.lay(one, { at })).rejects.toThrow('cannot be read')
})

test('what rested for too long goes into the bin and not away, is gone when its time there is over, and rests anew when it is brought back', async () => {
  const on = await server({ restsFor: 100, binsFor: 50 }), session = await begun(on), named = `session/${session}`
  await on.pass(70)
  expect(await mine(on)).toMatchObject([{ name: session, is: 'resting', others: 0, 'bin at': expect.any(String) }])
  on.later(150), await on.sessions.sweep()
  const [lies] = await inBin(on)
  expect(lies).toMatchObject({ name: named })
  expect(lies).not.toHaveProperty('by')
  on.later(40), await on.sessions.sweep()
  done(await on.send(one, bin('bring back', named)))
  on.later(90), await on.sessions.sweep()
  expect(await inBin(on)).toEqual([])
  on.later(20), await on.sessions.sweep()
  expect(await inBin(on)).toHaveLength(1)
  on.later(60), await on.sessions.sweep()
  expect([await inBin(on), on.definitions.names('session', true)]).toEqual([[], []])
})

test('one that was used after it was laid in the bin, in a release that knows no bin, is not gone with the days of before', async () => {
  const on = await server({ binsFor: 50 }), session = await begun(on), named = `session/${session}`
  done(await on.send(one, bin('take out', named)))
  on.later(100)
  const used = new Date(Date.now() + 90_000)
  for (const full of on.definitions.names(named, true)) await utimes(join(on.folder, 'data', 'definitions', `${full}.json`), used, used)
  await on.sessions.sweep()
  expect(await inBin(on)).toHaveLength(1)
  on.later(60), await on.sessions.sweep()
  expect(on.definitions.names('session', true)).toEqual([])
})

test('with the limit switched off nothing goes by itself, and nothing says that it will', async () => {
  const on = await server({ restsFor: Infinity, binsFor: Infinity }), session = await begun(on), other = await begun(on)
  await on.pass(70)
  done(await on.send(one, bin('take out', `session/${other}`)))
  on.later(10 * 365 * 86_400), await on.sessions.sweep()
  const [[own], [lies]] = [await mine(on), await inBin(on)]
  expect(own).toMatchObject({ name: session }), expect(lies).toMatchObject({ name: `session/${other}` })
  expect(own).not.toHaveProperty('bin at'), expect(lies).not.toHaveProperty('gone at')
  expect((await all<ListedLimit>(on, 'limits')).filter(({ is }) => is === 'off').map(({ name }) => name).sort()).toEqual(['binsFor', 'restsFor'])
})

test('an AI takes away what it started while nobody else has a role in it, brings it back, and ends nothing', async () => {
  const on = await server(), its = await begun(on, ada), theirs = await begun(on)
  refused(await on.send(ada, bin('take out', `session/${theirs}`)), 'role', 'only a session it started itself')
  done(await on.send(one, take(its)))
  refused(await on.send(ada, bin('take out', `session/${its}`)), 'role', 'somebody else has a role')
  done(await on.send(one, { do: 'request', session: its, component: '/desk', action: 'leave' }))
  done(await on.send(ada, take(its, '/chair')))
  done(await on.send(ada, bin('take out', `session/${its}`)))
  expect((await inBin(on, ada)).map(({ name, by }) => [name, by])).toEqual([[`session/${its}`, 'ai ada']])
  refused(await on.send(ada, bin('end', `session/${its}`)), 'role', 'An AI ends no session')
  done(await on.send(ada, bin('bring back', `session/${its}`)))
  // Their person is in charge of it too.
  done(await on.send(one, bin('take out', `session/${its}`)))
})

test('what was kept goes into the bin with all its numbers, comes back with them, and what is of it goes on meanwhile', async () => {
  const on = await server(), session = await begun(on)
  done(await on.send(one, take(session)))
  done(await on.send(one, keep(session, 'a')))
  const second = await on.send(one, { ...keep(session, 'a'), with: { as: 'agent/one/a', means: 'The room again.', 'begun from': 1 } })
  done(second), done(await on.send(one, keep(session, 'b')))
  const own = (await mine(on)).filter(each => each.means !== undefined)
  expect(own).toMatchObject([{ name: 'agent/one/a#2', means: 'The room again.' }, { name: 'agent/one/b#1' }])
  const made = done(await on.send(one, { do: 'start', scenario: 'agent/one/a' })).session!
  refused(await on.send(two, bin('take out', 'agent/one/a')), 'name', 'There is no definition agent/one/a under your name')
  done(await on.send(one, bin('take out', 'agent/one/a')))
  refused(await on.send(one, { do: 'start', scenario: 'agent/one/a' }), 'name', 'There is no definition')
  expect((await inBin(on)).map(({ name, means }) => [name, means])).toEqual([['agent/one/a', 'The room again.']])
  expect(await inBin(on, two)).toEqual([])
  await on.pass(5)
  done(await on.send(one, look(made)))
  // Kept again under the name meanwhile: that stays the newest.
  done(await on.send(one, keep(session, 'a')))
  expect(done(await on.send(one, bin('bring back', 'agent/one/a'))).told).toContain('agent/one/a#3 was kept under this name since')
  expect(on.definitions.names('agent/one/a', true)).toEqual(['agent/one/a#1', 'agent/one/a#2', 'agent/one/a#3'])
  refused(await on.send(one, bin('bring back', 'agent/one/a')), 'name', 'nothing called agent/one/a in your bin')
})

test('a list that is long is cut, and goes on after the last name', async () => {
  const on = await server({ listed: 2 }), names = (await Promise.all(Array.from({ length: 5 }, () => begun(on)))).sort(), told: string[] = []
  for (let after: string | undefined; ;) {
    const { seen, cut } = done(await on.send(one, { do: 'look', all: 'mine', ...(after === undefined ? {} : { after }) }))
    told.push(...(seen as readonly { readonly name: string }[]).map(({ name }) => name))
    if (cut === undefined) break
    after = cut.after
  }
  expect(told).toEqual(names)
})

test('what lies in the bin takes nobody\'s place, and with no room left nothing comes back', async () => {
  const on = await server({ sessions: 1 }), first = await begun(on)
  refused(await on.send(one, { do: 'start', scenario: 'try/room' }), 'limit', 'holds no more sessions: 1')
  done(await on.send(one, bin('take out', `session/${first}`)))
  const second = await begun(on)
  refused(await on.send(one, bin('bring back', `session/${first}`)), 'limit', 'holds no more sessions')
  done(await on.send(one, bin('take out', `session/${second}`))), done(await on.send(one, bin('bring back', `session/${first}`)))
})

test('with the disk nearly full nothing starts and nothing is kept, and what runs goes on and is taken away', async () => {
  const on = await server({ diskFree: 1_000 }), session = await begun(on)
  done(await on.send(one, take(session)))
  free = 999
  refused(await on.send(one, { do: 'start', scenario: 'try/room' }), 'limit', 'disk of this server is nearly full')
  // What is laid in the bin keeps its room: the way out is said that frees some.
  expect(await on.send(one, { do: 'start', scenario: 'try/room' })).toMatchObject({ instead: expect.stringContaining('End for good, in the bin') })
  refused(await on.send(one, keep(session, 'a')), 'limit', 'nearly full')
  done(await on.send(one, bright(session, 10)))
  done(await on.send(one, bin('take out', `session/${session}`)))
})

test('an AI takes away and brings back what it started for a person only as long as they are in charge of it', async () => {
  const on = await server(), session = await begun(on, ada), named = `session/${session}`, says = (action: string, given: Named<Data>): Named<Data> => ({ do: 'request', name: named, action, with: given })
  done(await on.send(two, take(session)))
  done(await on.send(one, says('let in', { who: 'person two', may: 'in charge' })))
  done(await on.send(two, says('let out', { who: 'person one' })))
  done(await on.send(two, { do: 'request', session, component: '/desk', action: 'leave' }))
  refused(await on.send(ada, bin('take out', named)), 'name', 'There is no session')
  done(await on.send(two, bin('take out', named)))
  expect(await inBin(on, ada)).toEqual([])
  refused(await on.send(ada, bin('bring back', named)), 'name', 'There is no session')
})

test('one that was laid in the bin while it came to go on for somebody is not woken there', async () => {
  const before = await server(), session = await begun(before), named = `session/${session}`
  done(await before.send(two, take(session)))
  await before.sessions.stop()
  const on = await server({}, before.folder), { read } = on.definitions, { lay } = on.rights, socket = await on.socket(two)
  let goesOn = (): void => undefined
  const isLaid = new Promise<void>(open => { goesOn = open })
  Object.assign(on.definitions, { read: async (name: string) => { if (name.startsWith('session/')) await isLaid; return read(name) } })
  // They come while its place in the bin is written: the door is open still, and shut before the session is awake.
  Object.assign(on.rights, { lay: async (name: string, its: undefined) => {
    if (its !== undefined) socket.send({ do: 'look', session, from: '/desk', component: '/lamp', open: true }), await Bun.sleep(100)
    await lay(name, its), goesOn()
  } })
  done(await on.send(one, bin('take out', named)))
  refused(await socket.next(), 'name', 'There is no session')
  // It rests, and comes back at once.
  done(await on.send(one, bin('bring back', named)))
  expect(await mine(on)).toMatchObject([{ is: 'resting' }])
  await socket.close()
})

test('one that somebody comes to while the sweep lays it in the bin stays', async () => {
  const on = await server({ restsFor: 100 }), session = await begun(on), named = `session/${session}`, { lay } = on.rights
  await on.pass(70)
  on.later(150)
  Object.assign(on.rights, { lay: async (name: string, its: undefined) => { if (its !== undefined) done(await on.send(two, look(session))); await lay(name, its) } })
  await on.sessions.sweep()
  expect(await inBin(on)).toEqual([])
  done(await on.send(two, look(session)))
})

test('what was kept is in the bin no longer than it says, though a session goes on with it', async () => {
  const on = await server({ binsFor: 100 }), session = await begun(on)
  done(await on.send(one, take(session)))
  done(await on.send(one, keep(session, 'a')))
  const made = done(await on.send(one, { do: 'start', scenario: 'agent/one/a' })).session!
  done(await on.send(one, bin('take out', 'agent/one/a')))
  // Of two numbers that came there one after the other it is said when the first goes.
  const long = new Date(Date.now() - 50_000)
  await utimes(join(on.folder, 'data', 'held', 'agent/one/a#1.json'), long, long)
  done(await on.send(one, keep(session, 'a')))
  done(await on.send(one, bin('take out', 'agent/one/a')))
  const [lies] = await inBin(on), left = Date.parse(lies!['gone at']!) - Date.now()
  expect([lies!.name, left > 40_000 && left < 51_000]).toEqual(['agent/one/a', true])
  on.later(200)
  expect(await inBin(on)).toEqual([])
  refused(await on.send(one, bin('bring back', 'agent/one/a')), 'name', 'nothing called agent/one/a in your bin')
  done(await on.send(one, look(made)))
})

test('one whose rights cannot be read is taken away once it is said anew who comes in', async () => {
  const before = await server(), session = await begun(before), named = `session/${session}`
  await before.sessions.stop()
  await Bun.write(join(before.folder, 'data', 'rights', 'session', `${session}.json`), '{')
  const on = await server({}, before.folder)
  expect(await on.send(one, bin('take out', named))).toMatchObject({ done: false, because: 'server', instead: expect.stringContaining('Say anew who may come in') })
  done(await on.send(one, { do: 'request', name: named, action: 'let in', with: { who: 'everybody', may: 'use' } }))
  done(await on.send(one, bin('take out', named)))
})

test('a length of time is never told as more than it is', () => {
  expect([1, 60, 90, 3_600, 5_400, 36 * 3_600, 86_400, 60 * 3_600, 7 * 86_400].map(howLong)).toEqual(['1 second', '1 minute', '90 seconds', '1 hour', '90 minutes', '36 hours', '1 day', '2 days', '7 days'])
})
