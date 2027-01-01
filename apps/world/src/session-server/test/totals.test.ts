// What protects the memory of this server: totals over all of it. Nobody is counted, by address or by name. Real
// time and the memory in use are numbers the test sets.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import type { Answer, Done } from '@leitbild/scenario'
import { SERVER_LIMITS } from '../limits.ts'
import { type Running, one, start, temporary } from './room.ts'

let running: Running, place: Awaited<ReturnType<typeof temporary>>, used = 0
/** Time passes here only where a test says so, so a start would wait in vain for a session to give way: it has less time than that takes. */
const begin = async (limits: Parameters<typeof start>[1] = {}): Promise<void> => { used = 0; running = await start(place.folder, { waitsForRoom: 2, ...limits }, undefined, false, () => used) }
beforeEach(async () => { place = await temporary() })
afterEach(async () => { await running.close(); await place.clean() })
const person = (name: string): typeof one => ({ name, sort: 'person' })
const starts = (name: string, scenario = 'try/room'): Promise<Answer> => running.send(person(name), { do: 'start', scenario })
const ends = async (name: string, session: string): Promise<void> => {
  await running.send(person(name), { do: 'request', session, component: '/desk', action: 'take' })
  expect((await running.send(person(name), { do: 'request', session, from: '/desk', component: '/', action: 'end' })).done).toBe(true)
}
const FULL = { done: false, because: 'limit', why: expect.stringContaining('What runs on this server now leaves no room for this scenario: '), instead: 'Close a session that you do not need: one that nobody looks at makes room after 10 seconds. Or try again in a while, or start a smaller scenario. Whoever runs this server can change the limit.' }

test('thirty people at one address each start a session in two tabs, and none is refused', async () => {
  await begin()
  const all = await Promise.all(Array.from({ length: 60 }, (_, i) => starts(`person ${i % 30}`)))
  expect(all.filter(answer => !answer.done)).toEqual([])
})

test('one agent alone has as many sessions, looks and sockets as there is room for: three pages of forty frames go on', async () => {
  await begin()
  const all: Answer[] = []
  for (let i = 0; i < 101; i += 1) all.push(await starts('a'))
  for (let i = 0; i < 2_001; i += 1) all.push(await running.sessions.send(person('a'), { do: 'look at definitions', name: 'try/lamp' }))
  expect(all.filter(answer => !answer.done)).toEqual([])
  // One page's after the other's: this PC takes no more than about 200 new connections in one moment.
  const session = (all[0] as Done).session!, sockets: Awaited<ReturnType<Running['socket']>>[] = []
  for (let page = 0; page < 3; page += 1) sockets.push(...await Promise.all(Array.from({ length: 80 }, () => running.socket(person('a')))))
  await running.send(person('a'), { do: 'request', session, component: '/desk', action: 'take' })
  for (const socket of sockets) socket.send({ do: 'look', session, from: '/desk', component: '/lamp', open: true })
  expect((await Promise.all(sockets.map(socket => socket.next()))).filter(answer => !answer.done)).toEqual([])
})

test('the server holds so many sessions in all, running and resting; one that is ended makes room for anybody', async () => {
  await begin({ sessions: 2 })
  const session = (await starts('a') as Done).session!
  await running.send(person('a'), { do: 'request', session, component: '/desk', action: 'take' })
  await running.pass(4)
  expect((await starts('a')).done).toBe(true)
  expect(await starts('b')).toMatchObject({ done: false, because: 'limit', why: expect.stringContaining('2 run or rest'), instead: expect.any(String) })
  await running.send(person('a'), { do: 'request', session, component: '/', action: 'end' })
  expect((await starts('b')).done).toBe(true)
})

test('so many sessions run at once in all; then the refusal says what to do, and what it says is so', async () => {
  await begin({ running: 2 })
  const session = (await starts('a') as Done).session!
  // Sent at once, one of the two has the last place: whichever comes first, and over HTTP nobody says which.
  const both = await Promise.all([starts('b'), starts('c')])
  expect(both.filter(answer => answer.done)).toHaveLength(1)
  expect(both.filter(answer => !answer.done) as Answer[]).toEqual([FULL as Answer])
  // One that runs is open to everybody all the while.
  expect((await running.send(person('c'), { do: 'look', session })).done).toBe(true)
  await running.pass(4)
  for (const name of ['c', 'd']) expect((await starts(name)).done).toBe(true)
  expect(await running.send(person('a'), { do: 'look', session })).toEqual(FULL as Answer)
})

test('a kept session that cannot go on gives way to one that is started, also while a page looks at it, and to none that only wakes', async () => {
  // An engine as after a change of it: it begins anew, and not from what was kept.
  await place.write('engines/changed/engine.ts', "export const engine = read => (read.computedTo > 0 ? { done: false, why: 'it was kept by an earlier version' } : { compute: () => ({}) })")
  await place.write('said/try/changed.json', JSON.stringify({ form: 'definition/1', name: 'try/changed', means: 'An engine that was changed.', engine: { code: 'changed', moves: [] } }))
  await place.write('said/try/changed room.json', JSON.stringify({ form: 'definition/1', name: 'try/changed room', means: 'A room with it.', session: { 'when left': { it: 'rests', after: 2 } }, contains: { changed: { of: 'try/changed' }, desk: { of: 'try/desk' } } }))
  await begin({ running: 1 })
  const old = (await starts('a', 'try/changed room') as Done).session!
  await running.send(person('a'), { do: 'request', session: old, component: '/desk', action: 'take' })
  await running.pass(4)
  const other = (await starts('b') as Done).session!
  await running.pass(4)
  const page = await running.socket(person('a'))
  page.send({ do: 'look', session: old, from: '/desk', component: '/', open: true })
  expect(await page.next()).toMatchObject({ done: true, seen: { session: { 'goes on': false } } })
  // One that wakes has to wait for its place as before.
  expect(await running.send(person('b'), { do: 'look', session: other })).toEqual(FULL as Answer)
  const started = await starts('a', 'try/changed room') as Done
  expect(started.done).toBe(true)
  expect(await page.next()).toMatchObject({ done: false, why: expect.stringContaining('rests') })
  // The new one goes on, and gives way to nobody; the old one is there still, and waits.
  expect(await running.send(person('a'), { do: 'look', session: old })).toEqual(FULL as Answer)
  expect(await starts('c')).toEqual(FULL as Answer)
  await running.send(person('a'), { do: 'request', session: started.session!, component: '/desk', action: 'take' })
  const fresh = await running.send(person('a'), { do: 'look', session: started.session!, from: '/desk', component: '/' }) as Done
  expect(fresh.seen).toMatchObject({ session: { 'started by': 'person a' } }); expect(fresh.seen).not.toMatchObject({ session: { 'goes on': false } })
  await running.pass(4)
  expect(await running.send(person('a'), { do: 'look', session: old, from: '/desk', component: '/' })).toMatchObject({ done: true, seen: { session: { 'goes on': false } } })
  await page.close()
})

test('where the memory is used up no session starts or wakes, those that run go on, and there is room again when it is free', async () => {
  await begin()
  const rests = (await starts('a') as Done).session!
  await running.pass(4)
  const runs = (await starts('a') as Done).session!
  used = SERVER_LIMITS.memory
  expect(await starts('b')).toEqual(FULL as Answer)
  expect(await running.send(person('a'), { do: 'look', session: rests })).toEqual(FULL as Answer)
  expect((await running.send(person('a'), { do: 'look', session: runs })).done).toBe(true)
  used = SERVER_LIMITS.memory - 1
  expect((await starts('b')).done).toBe(true)
  // One that wakes takes at least what reading its file takes.
  expect(await running.send(person('a'), { do: 'look', session: rests })).toEqual(FULL as Answer)
  used = SERVER_LIMITS.memory - 100_000
  expect((await running.send(person('a'), { do: 'look', session: rests })).done).toBe(true)
})

test('the server collects before a session starts or wakes, and once some ended or rest, never again within a few seconds: the memory is read after it', async () => {
  let garbage = 0, known = 0
  await begin()
  await running.close()
  running = await start(place.folder, { collectsAgain: 5, waitsForRoom: 2 }, undefined, false, () => (running.collected.length > known ? 0 : garbage))
  // Two that start one after the other are one collection, and so are two that end before it may collect again.
  const a = (await starts('a') as Done).session!, b = (await starts('b') as Done).session!
  expect(running.collected).toEqual([0])
  await running.pass(1); await ends('a', a); await ends('b', b); await running.pass(3)
  expect(running.collected).toEqual([0])
  await running.pass(3); await running.pass(20)
  expect(running.collected.length).toBe(2)
  // One that nobody looks at rests, and it wakes for whoever looks.
  const c = (await starts('c') as Done).session!
  expect(running.collected.length).toBe(3)
  await running.pass(20)
  expect(running.collected.length).toBe(4)
  // What is held no more makes no session wait, neither one that wakes nor one that starts.
  known = running.collected.length, garbage = SERVER_LIMITS.memory
  expect((await running.send(person('c'), { do: 'look', session: c })).done).toBe(true)
  expect(running.collected.length).toBe(5)
  // What is held does, and those who ask again and again hold up nobody.
  known = Infinity
  for (let i = 0; i < 3; i += 1) expect(await starts('d')).toEqual(FULL as Answer)
  expect(running.collected.length).toBe(5)
})

test('what the runtime keeps to be quick goes only when no session is held: not while one of two still runs', async () => {
  await begin({ collectsAgain: 0 })
  const a = (await starts('a') as Done).session!, b = (await starts('b') as Done).session!
  await running.pass(1); await ends('a', a); await running.pass(1)
  expect(running.wasEmpty.at(-1)).toBe(false)
  const before = running.wasEmpty.length
  await ends('b', b); await running.pass(1)
  expect(running.wasEmpty.length).toBeGreaterThan(before)
  expect(running.wasEmpty.at(-1)).toBe(true)
})

test('a scenario starts beside others only where there is room for what it took before: no second large one, a small one is let in, and after an end there is room again', async () => {
  for (const name of ['try/large', 'try/small']) await place.write(`said/${name}.json`, JSON.stringify({ form: 'definition/1', name, means: 'It runs on.', of: 'try/room', session: { 'when left': { it: 'runs on' } } }))
  await begin({ memory: 1000, startCounts: { any: 100, component: 0, worker: 0, listed: 0 } })
  const large = (await starts('a', 'try/large') as Done).session!
  used = 840
  await running.pass(12)
  const small = await starts('b', 'try/small') as Done
  expect(small.done).toBe(true)
  used = 890
  // Somebody looks at it: else it would give way.
  await running.send(person('a'), { do: 'look', session: large })
  expect(await starts('c', 'try/large')).toEqual(FULL as Answer)
  await ends('a', large)
  used = 50
  const again = (await starts('c', 'try/large') as Done).session!
  used = 890
  // One that wakes takes what its scenario takes.
  await running.pass(70)
  await ends('b', small.session!)
  used = 200
  expect((await starts('b', 'try/small')).done).toBe(true)
  expect(await running.send(person('c'), { do: 'look', session: again })).toEqual(FULL as Answer)
})

test('beside those that were measured one starts only where all of them at their highest fit, however little is in use now, or where exactly these were measured together', async () => {
  for (const [name, of] of [['heavy', 'try/room'], ['half', 'try/room'], ['light', 'try/room'], ['own', 'try/half']]) await place.write(`said/${name}.json`, JSON.stringify({ form: 'definition/1', name: `try/${name}`, means: 'It runs on.', of, session: { 'when left': { it: 'runs on' } } }))
  const limits = { memory: 1000, empty: 50, measured: { 'try/heavy': 600, 'try/half': 400, 'try/light': 30 } }
  await begin(limits)
  expect((await starts('a', 'try/heavy')).done).toBe(true)
  used = 100
  expect(await starts('b', 'try/half')).toEqual(FULL as Answer)
  // Nor what is of it, as a copy that was kept.
  expect(await starts('b', 'try/own')).toEqual(FULL as Answer)
  expect((await starts('b', 'try/light')).done).toBe(true)
  await running.close()
  await begin({ ...limits, together: [['try/half', 'try/heavy']] })
  expect((await starts('a', 'try/heavy')).done).toBe(true)
  used = 700
  expect((await starts('b', 'try/half')).done).toBe(true)
  // Nothing beside the two, however small, and however little is in use.
  used = 100
  expect(await starts('c', 'try/light')).toEqual(FULL as Answer)
})

test('what a start took for a moment only counts too: a second one like it is not let in beside the first', async () => {
  // Its engine waits half a second before it is there, and lets the server go on meanwhile.
  await place.write('engines/waits/engine.ts', 'export const engine = async () => { await Bun.sleep(500); return { compute: () => ({}) } }')
  await place.write('said/try/town.json', JSON.stringify({ form: 'definition/1', name: 'try/town', means: 'It takes much for a moment.', of: 'try/room', session: { 'when left': { it: 'runs on' } }, contains: { waits: { of: 'try/waits' } } }))
  await place.write('said/try/waits.json', JSON.stringify({ form: 'definition/1', name: 'try/waits', means: 'It waits when it starts.', engine: { code: 'waits', moves: [] } }))
  await begin({ memory: 1000, startCounts: { any: 100, component: 0, worker: 0, listed: 0 } })
  const started = starts('a', 'try/town')
  await Bun.sleep(150)
  used = 700; await running.pass(0.1)
  used = 400; await running.pass(0.1)
  const first = await started as Done
  expect(first.done).toBe(true)
  await running.pass(12)
  await running.send(person('a'), { do: 'look', session: first.session! })
  expect(await starts('b', 'try/town')).toEqual(FULL as Answer)
  expect((await starts('b', 'try/room')).done).toBe(true)
})

test('a second session of a scenario is let in where only what they do not share would not fit, and one of another is not', async () => {
  const list = { file: 'town/list.json', checksum: `sha256:${new Bun.CryptoHasher('sha256').update('{"files":{}}').digest('hex')}`, list: true }
  await place.write('engines/town/list.json', '{"files":{}}')
  await place.write('engines/town/engine.ts', 'export const engine = () => ({ compute: () => ({}) })')
  await place.write('engines/town/one-for-all-sessions.md', 'So that it is tried.')
  await place.write('said/try/roads.json', JSON.stringify({ form: 'definition/1', name: 'try/roads', means: 'Roads.', engine: { code: 'town', moves: [], files: [list] } }))
  for (const name of ['town', 'other town']) await place.write(`said/try/${name}.json`, JSON.stringify({ form: 'definition/1', name: `try/${name}`, means: 'A town.', of: 'try/room', session: { 'when left': { it: 'runs on' } }, contains: { roads: { of: 'try/roads' } } }))
  await begin({ memory: 1000, startCounts: { any: 100, component: 0, worker: 0, listed: 500 } })
  const first = (await starts('a', 'try/town') as Done).session!
  used = 700
  expect(await starts('b', 'try/other town')).toEqual(FULL as Answer)
  const second = await starts('b', 'try/town') as Done
  expect(second.done).toBe(true)
  // The first has ended, and the second one is one like it.
  await ends('a', first)
  expect((await starts('c', 'try/town')).done).toBe(true)
  used = 900
  expect(await starts('d', 'try/town')).toEqual(FULL as Answer)
})

test('one that takes more than there is room for starts where it is alone', async () => {
  await begin({ memory: 1000, startCounts: { any: 2000, component: 0, worker: 0, listed: 0 } })
  used = 300
  expect((await starts('a')).done).toBe(true)
  expect(await starts('b')).toEqual(FULL as Answer)
})

test('where there is no room, one that nobody has looked at for ten seconds rests at once, whatever its scenario says; one that somebody looks at does not', async () => {
  expect(SERVER_LIMITS.givesWay).toBe(10)
  await place.write('said/try/long.json', JSON.stringify({ form: 'definition/1', name: 'try/long', means: 'It runs on.', of: 'try/room', session: { 'when left': { it: 'runs on' } } }))
  await begin({ running: 1 })
  const is = async (name: string): Promise<unknown> => ((await running.send(person(name), { do: 'look' })) as unknown as { seen: { is: string }[] }).seen[0]!.is
  const a = (await starts('a', 'try/long') as Done).session!
  await running.send(person('a'), { do: 'request', session: a, component: '/desk', action: 'take' })
  await running.pass(9)
  expect(await starts('b', 'try/long')).toEqual(FULL as Answer)
  await running.pass(2)
  // Two that come at once: one has the place, and neither waits for the other for ever.
  const both = await Promise.all([starts('b', 'try/long'), starts('b', 'try/long')]), b = (both.find(answer => answer.done) as Done).session!
  expect(both.filter(answer => !answer.done) as Answer[]).toEqual([FULL as Answer])
  expect(await is('a')).toBe('resting')
  // It wakes in the same way, where it was, and whoever had a role has it still.
  expect(await running.send(person('a'), { do: 'look', session: a })).toEqual(FULL as Answer)
  await running.pass(11)
  const back = await running.send(person('a'), { do: 'look', session: a, from: '/desk', component: '/' })
  expect(back).toMatchObject({ done: true }); expect(back.time).toBeCloseTo(11, 0)
  expect(await is('b')).toBe('resting')
  // While a page looks at it, it gives way to nobody.
  const page = await running.socket(person('a'))
  page.send({ do: 'look', session: a, from: '/desk', component: '/lamp', open: true })
  expect(await page.next()).toMatchObject({ done: true })
  await running.pass(15)
  expect(await running.send(person('b'), { do: 'look', session: b })).toEqual(FULL as Answer)
  await page.close()
  await running.pass(11)
  expect((await running.send(person('b'), { do: 'look', session: b })).done).toBe(true)
})

test('what a session held that gave way is collected before the memory is read again, however short ago the server collected', async () => {
  await place.write('said/try/long.json', JSON.stringify({ form: 'definition/1', name: 'try/long', means: 'It runs on.', of: 'try/room', session: { 'when left': { it: 'runs on' } } }))
  let known = 0
  await begin()
  await running.close()
  running = await start(place.folder, { collectsAgain: 5, waitsForRoom: 2 }, undefined, false, () => (running.collected.length > known ? 0 : SERVER_LIMITS.memory))
  await starts('a', 'try/long')
  await running.pass(12)
  // What the start itself collects is not enough: only once the first has gone.
  known = running.collected.length + 1
  expect((await starts('b')).done).toBe(true)
  expect(running.collected).toHaveLength(known + 1)
})

test('a session whose scenario says that it runs on rests once nobody was in it for 60 seconds, and goes on where it was', async () => {
  expect(SERVER_LIMITS.runsOnAlone).toBe(60)
  await place.write('said/try/long.json', JSON.stringify({ form: 'definition/1', name: 'try/long', means: 'It runs on.', of: 'try/room', session: { 'when left': { it: 'runs on' } } }))
  await begin()
  const session = (await starts('one', 'try/long') as Done).session!
  const is = async (): Promise<unknown> => ((await running.send(one, { do: 'look' })) as unknown as { seen: { is: string }[] }).seen[0]!.is
  await running.pass(55)
  expect(await is()).toBe('running')
  await running.send(one, { do: 'request', session, component: '/desk', action: 'take' })
  const socket = await running.socket(one)
  socket.send({ do: 'look', session, from: '/desk', component: '/lamp', open: true })
  expect(await socket.next()).toMatchObject({ done: true })
  await running.pass(70)
  expect(await is()).toBe('running')
  await socket.close()
  await running.pass(62)
  expect(await is()).toBe('resting')
  const back = await running.send(one, { do: 'look', session })
  expect(back.done).toBe(true)
  // The 55 and 70 seconds, and the 60 alone.
  expect(back.time).toBeCloseTo(185, 0)
})

test('a session with slow engines rests after 60 seconds by the clock too, and not when its own count is full', async () => {
  await place.write('said/try/thirty.json', JSON.stringify({ form: 'definition/1', name: 'try/thirty', means: 'It rests after 30 seconds.', of: 'try/room', session: { 'when left': { it: 'rests', after: 30 } } }))
  await begin()
  const session = (await starts('one', 'try/thirty') as Done).session!
  const is = async (): Promise<unknown> => ((await running.send(person('one'), { do: 'look' })) as unknown as { seen: { is: string }[] }).seen[0]!.is
  // Of each two seconds that a turn takes, the session counts a quarter of one: by its own count it would run on for four minutes.
  await running.pass(56, 2)
  expect(await is()).toBe('running')
  await running.pass(8, 2)
  expect(await is()).toBe('resting')
  expect((await running.send(person('one'), { do: 'look', session })).done).toBe(true)
  expect(await is()).toBe('running')
})

test('whoever finds no room is told which limit it is, how much is missing and how much there is', async () => {
  await begin({ running: 1 })
  await starts('a')
  expect(await starts('b')).toMatchObject({ why: 'What runs on this server now leaves no room for this scenario: 1 run, and 1 is the most at once.' })
  await running.close()
  await begin({ memory: 1_000e6, startCounts: { any: 300e6, component: 0, worker: 0, listed: 0 } })
  used = 200e6
  await starts('a')
  used = 800e6
  expect(await starts('b')).toMatchObject({ because: 'limit', why: 'What runs on this server now leaves no room for this scenario: it needs up to 300 MB of memory, and of 1000 MB that sessions may have 800 MB are in use or kept for what runs.' })
  await running.close()
  await begin({ memory: 1_000e6 })
  used = 1_100e6
  expect(await starts('a')).toMatchObject({ because: 'limit', why: expect.stringContaining('1100 MB of memory are in use, and from 1000 MB on none starts') })
})

test('a start waits for a session that was just left, until that gives way, and is not refused for it; not where somebody looks at it, nor where it would not be enough', async () => {
  const begins = async (limits: Parameters<typeof start>[1]): Promise<void> => { await running.close(); running = await start(place.folder, { givesWay: 0.4, waitsForRoom: 3, ...limits }, undefined, true, () => used) }
  await begin()
  await begins({ running: 1 })
  await starts('a')
  // Sent at once after it: the first has not been alone for long enough to give way.
  expect((await starts('b')).done).toBe(true)
  const session = (await starts('c') as Done).session!, page = await running.socket(person('c'))
  await running.send(person('c'), { do: 'request', session, component: '/desk', action: 'take' })
  page.send({ do: 'look', session, from: '/desk', component: '/lamp', open: true })
  expect((await page.next()).done).toBe(true)
  const sent = performance.now()
  expect(await starts('d')).toMatchObject({ done: false, because: 'limit', why: expect.stringContaining('1 run, and 1 is the most at once') })
  expect(performance.now() - sent).toBeLessThan(300)
  await page.close()
  // One that is small is left, and one that is large is looked at: waiting would be in vain.
  await begins({ memory: 1_000e6, measured: { 'try/room': 100e6, 'try/slow room': 500e6, 'try/apart room': 600e6 } })
  const large = (await starts('a', 'try/slow room') as Done).session!, its = await running.socket(person('a'))
  await running.send(person('a'), { do: 'request', session: large, component: '/desk', action: 'take' })
  its.send({ do: 'look', session: large, from: '/desk', component: '/count', open: true })
  await its.next()
  expect((await starts('b')).done).toBe(true)
  const again = performance.now()
  expect((await starts('c', 'try/apart room')).done).toBe(false)
  expect(performance.now() - again).toBeLessThan(300)
  await its.close()
})
