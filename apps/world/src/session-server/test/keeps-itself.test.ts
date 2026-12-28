// A session keeps itself while it runs, and is set back to that (76): when, how many, and how much of it lies on the disk of this server.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { cp } from 'node:fs/promises'
import { join } from 'node:path'
import { type Answer, type Data, type Definition, type Done, type Line, type Named, type Seen, keptTime } from '@leitbild/scenario'
import { definitionsOnDisk } from '../../scenarios/store.ts'
import { happenedIn } from '../../engines/lead-plant/panels/lead-events.ts'
import { alone, start as startPlant, store } from '../../engines/lead-plant/test/definitions.ts'
import { type Running, one, start, temporary, two } from './room.ts'

let running: Running | undefined, place: Awaited<ReturnType<typeof temporary>>
beforeEach(async () => { place = await temporary() })
afterEach(async () => { await running?.close(); running = undefined; await place.clean() })

const from = '/desk'
const request = (session: string, component: string, action: string, sent?: Named<Data>, on = running!): Promise<Answer> =>
  on.send(one, { do: 'request', session, component, action, ...(action === 'take' ? {} : { from }), ...(sent && { with: sent }) })
/** A session with somebody at the desk who looks, so that it runs on. */
const begun = async (scenario = 'try/engine room', speed = 1): Promise<string> => {
  const { session } = await running!.send(one, { do: 'start', scenario }) as Done
  await request(session!, from, 'take')
  if (speed !== 1) await request(session!, '/', 'set', { session: { speed } })
  const socket = await running!.socket(one)
  socket.send({ do: 'look', session: session!, from, component: '/', open: true })
  await socket.next()
  return session!
}
const seen = async (session: string, component = '/', on = running!): Promise<Seen> => (await on.send(one, { do: 'look', session, from, component }) as Done).seen as Seen
const backTo = async (session: string, on = running!): Promise<readonly number[] | undefined> => (await seen(session, '/', on)).session!['goes back to']
const setBack = (session: string, time: number, on = running!): Promise<Answer> => request(session, '/', 'set', { of: `session/${session}/time ${time}` }, on)
const ofItself = (on: { names: Running['definitions']['names'] } = running!.definitions): string[] => on.names('session', true).filter(name => keptTime(name) !== undefined)

test('it keeps itself for each minute, and is written with it once a minute; after a hard end it goes back all the same', async () => {
  running = await start(place.folder)
  const session = await begun()
  await running.pass(200)
  expect(await backTo(session)).toEqual([60, 120, 180])
  // Both at once: it is written as often as before, and no more.
  expect(running.definitions.names(`session/${session}`)[0]).toBe(`session/${session}#3`)
  const folder = join(place.folder, 'after')
  await cp(join(place.folder, 'data'), join(folder, 'data'), { recursive: true })
  const after = await start(folder)
  expect(await backTo(session, after)).toEqual([60, 120, 180])
  expect(await setBack(session, 120, after)).toMatchObject({ done: true, now: { session: { time: expect.closeTo(120, 0) } } })
  expect(Math.floor((await seen(session, '/count', after)).variables!.counted as number)).toBe(120)
  await after.close()
  await request(session, '/', 'end')
  expect(running.definitions.names('session', true)).toEqual([])
  expect(running.told).toEqual([])
}, 30_000)

test('at sixty times the speed it keeps itself once in ten real seconds, and eleven are held', async () => {
  running = await start(place.folder)
  const session = await begun(undefined, 60)
  await running.pass(150)
  const times = (await backTo(session))!
  expect(times).toHaveLength(11)
  for (const [i, time] of times.entries()) if (i > 0) { expect(time - times[i - 1]!).toBeGreaterThanOrEqual(590); expect(time - times[i - 1]!).toBeLessThan(680) }
  expect(ofItself()).toHaveLength(11)
}, 30_000)

test('set back at sixty times the speed, it goes forward again for ten real seconds', async () => {
  running = await start(place.folder)
  const session = await begun(undefined, 60)
  await running.pass(39)
  const times = (await backTo(session))!, [first, last] = [times[0]!, times.at(-1)!]
  expect(times).toHaveLength(3)
  // It was at 2,340 seconds, which no minute kept: it keeps itself there first, and lets go of none it may be set to.
  const later = async (): Promise<number | undefined> => (await seen(session)).session!['goes forward to'], was = Math.floor((await seen(session)).session!.time!)
  expect(was - last).toBeGreaterThan(400)
  expect((await setBack(session, first)).done).toBe(true)
  expect([await backTo(session), await later()]).toEqual([[first], was])
  await running.pass(9)
  expect(await later()).toBe(was)
  // Back once more, and it goes forward to where it was all the same; and from then on it has ten seconds again.
  expect((await setBack(session, first)).done).toBe(true)
  await running.pass(9)
  expect(await later()).toBe(was)
  await running.pass(2)
  // It kept itself, and of the times it left none is among those it goes back to.
  expect([await backTo(session), await later()]).toEqual([[first, expect.closeTo(first + 600, -2)], undefined])
}, 30_000)

test('of as many as it holds it is set back to the first of them too, and only who may set it back makes it keep itself', async () => {
  running = await start(place.folder, { keptHeld: 3 })
  const session = await begun()
  await running.pass(200)
  const before = ofItself()
  expect(await request(session, '/', 'set', { of: `session/${session}/time 60` }, { ...running, send: (_, message) => running!.send(two, message) } as Running)).toMatchObject({ done: false })
  expect(ofItself()).toEqual(before)
  expect((await setBack(session, 60)).done).toBe(true)
  expect(await backTo(session)).toEqual([60])
  const was = (await seen(session)).session!['goes forward to']!
  expect(was).toBeGreaterThan(198)
  expect((await setBack(session, was)).done).toBe(true)
  expect(await backTo(session)).toEqual([60, 120, 180, was])
}, 30_000)

test('while its time stands it does not keep itself, and one that was set back is written as what it is of', async () => {
  running = await start(place.folder)
  const session = await begun()
  await running.pass(65)
  await request(session, '/', 'set', { session: { speed: 0 } })
  await running.pass(130)
  expect(await backTo(session)).toEqual([60])
  expect((await setBack(session, 60)).done).toBe(true)
  // It stood still, and does so till somebody lets it run.
  expect((await seen(session)).session!.speed).toBe(0)
  await request(session, '/', 'set', { session: { speed: 1 } })
  await running.pass(70)
  const written = await running.definitions.read(`session/${session}`)
  expect([written!.of, written!.session!.time]).toEqual(['try/engine room#1', expect.any(Number)])
  expect(written!.session!.time!).toBeLessThan(125)
}, 30_000)

test('past the total of the server the oldest go first, whosever they are, and a session is told that they are gone', async () => {
  running = await start(place.folder)
  const size = async (): Promise<number> => { const [name] = ofItself(); return Bun.file(join(place.folder, 'data', 'definitions', `${name}.json`)).size }
  const first = await begun()
  await running.pass(61)
  const bytes = await size()
  await running.close(); await place.clean(); place = await temporary()
  // Room for three and a half.
  running = await start(place.folder, { keptBytes: Math.floor(3.5 * bytes) })
  expect(first).toBeString()
  const [a, b] = [await begun(), await begun()]
  await running.pass(200)
  expect(ofItself()).toHaveLength(3)
  const [ofA, ofB] = [await backTo(a) ?? [], await backTo(b) ?? []]
  expect([...ofA, ...ofB].sort()).toEqual([120, 180, 180])
  expect(await setBack(a, 60)).toMatchObject({ done: false, because: 'name' })
  expect(running.told).toEqual([])
}, 30_000)

test('what is taken out is kept too, and goes with the oldest, also while the time stands; the end of the session takes it along', async () => {
  running = await start(place.folder)
  const session = await begun(), outs = () => running!.definitions.names(`session/${session}`, true).filter(name => name.includes('taken out'))
  await request(session, '/', 'set', { session: { speed: 0 } })
  const out = await request(session, '/count', 'take out') as Done
  expect((out.was as { of: string }).of).toStartWith(`session/${session}/taken out `)
  expect(outs()).toHaveLength(1)
  expect(await request(session, '/', 'take in', out.was as Named<Data>)).toMatchObject({ done: true })
  const bytes = Bun.file(join(place.folder, 'data', 'definitions', `${outs()[0]}.json`)).size
  await request(session, '/', 'end')
  expect(outs()).toEqual([])
  await running.close(); await place.clean(); place = await temporary()
  running = await start(place.folder, { keptBytes: Math.floor(2.5 * bytes) })
  const again = await begun()
  await request(again, '/', 'set', { session: { speed: 0 } })
  const all: Done[] = []
  for (let i = 0; i < 4; i += 1) { const one = await request(again, '/count', 'take out') as Done; all.push(one); expect((await request(again, '/', 'take in', one.was as Named<Data>)).done).toBe(true) }
  expect(running.definitions.names(`session/${again}`, true).filter(name => name.includes('taken out'))).toHaveLength(2)
  await request(again, '/count', 'take out')
  expect(await request(again, '/', 'take in', all[0]!.was as Named<Data>)).toMatchObject({ done: false, because: 'name', why: expect.stringContaining('kept for a while') })
}, 30_000)

test('on disk: how much there is, and which is the oldest, is known again after a start; one that is read may be written anew under its time', async () => {
  const people = join(place.folder, 'said'), at = join(place.folder, 'data')
  await place.write('said/try/lamp.json', JSON.stringify({ form: 'definition/1', name: 'try/lamp', means: 'A lamp.' }))
  const kept = (name: string, means: string): Definition => ({ form: 'definition/1', name, means, of: 'try/lamp#1', kept: true })
  const before = await definitionsOnDisk(at, [people])
  for (const [i, name] of ['session/a/time 60', 'session/b/time 60', 'session/a/time 120', 'session/a/before'].entries()) { await before.write(kept(name, `${i}`)); await Bun.sleep(5) }
  const after = await definitionsOnDisk(at, [people]), bytes = Bun.file(join(at, 'definitions/session/a/time 60#1.json')).size
  for (const store of [before, after]) expect([store.above(4 * bytes), store.above(2 * bytes + 20), store.above(0)])
    .toEqual([[], ['session/a/time 60#1'], ['session/a/time 60#1', 'session/b/time 60#1', 'session/a/time 120#1']])
  await after.takeAway('session/a/time 60#1')
  expect([after.above(2 * bytes + 20), await after.read('session/a/time 60')]).toEqual([[], undefined])
  await after.write(kept('session/a/time 60', 'anew'))
  expect((await after.read('session/a/time 60'))!.means).toBe('anew')
  await after.takeAway('session/a')
  expect(ofItself(after)).toEqual(['session/b/time 60#1'])
  // What it names is held for as long as it is there (74).
  await after.clear(0)
  expect(await Bun.file(join(at, 'held/try/lamp#1.json')).exists()).toBe(true)
})

test('a lead-cooled unit is set back a minute: its variables are those of that minute, and it runs on from there as it did', async () => {
  const { definitions, clear } = await store(alone)
  try {
    const { session, look, act } = await startPlant(definitions)
    const all = async (): Promise<unknown> => (await look('/')).seen.contains, units = async (): Promise<unknown> => (await look('/unit')).seen
    await session.pass(20)
    expect(session.isToKeepItself(20)).toBe(true)
    expect(await session.keepItself(11)).toEqual([])
    const [then, unitThen] = [await all(), await units()]
    await session.pass(5)
    const later = [await all(), await units()]
    expect(await act('/events', 'all-lead-pumps-stop')).toMatchObject({ done: true })
    await session.pass(14)
    expect(await units()).not.toEqual(later[1])
    expect(await act('/', 'set', { of: 'session/try-1/time 20' })).toMatchObject({ done: true, now: { session: { time: 20 } }, was: { session: { time: 39 } } })
    expect([await all(), await units()]).toEqual([then, unitThen])
    // What was let happen after that minute never happened now: the panel's list has it not, and a look that wants to know is told it, marked.
    const lines = async (more: object): Promise<readonly Line[]> => (await session.look('person one', { from, component: '/events', ...more }) as Done).written ?? []
    const undone = (await lines({ undone: true })).filter(line => line.action === 'all-lead-pumps-stop')
    expect([happenedIn(await lines({}), '/events'), undone.map(line => typeof line.undone), (await lines({ since: 0 })).map(line => line.undone)]).toEqual([[], ['number'], [undone[0]!.undone]])
    await session.pass(5)
    expect([await all(), await units()]).toEqual(later)
  } finally { await clear() }
}, 60_000)
