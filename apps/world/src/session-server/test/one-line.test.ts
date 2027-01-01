// Nobody holds up the others: messages, and sessions whose engines request much, go on one at a time in one line of the whole server, the quick ones first.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import type { Answer, Done } from '@leitbild/scenario'
import { type Running, one, start, temporary, two } from './room.ts'

let running: Running, place: Awaited<ReturnType<typeof temporary>>
/** An engine that works so long, and holds everything up meanwhile, whenever something is requested of it. */
const long = `export const engine = () => ({ compute: () => ({}), carryOut: () => { const until = performance.now() + 60; while (performance.now() < until) { /* it works */ } return { done: true } } })`
/** An engine that requests of itself again whenever it reads what came of it, so many milliseconds of work each time: also as its session begins. */
const endless = `export const engine = () => {
  const asks = read => [...(read.roles.length === 0 ? [{ component: '/hand', action: 'take' }] : []), { from: '/hand', component: read.engine, action: 'again' }]
  return { compute: (to, read) => ({ requests: asks(read) }), carryOut: (request, read) => { const until = performance.now() + 30; while (performance.now() < until) { /* it works */ } return { done: true, requests: asks(read) } } }
}`
/** Two engines that work so long without a pause, one whenever time passes and one as it begins, and count how often they did. */
const busy = `export const engine = () => ({ compute: (to, read) => { if (to > read.computedTo) { const until = performance.now() + 40; while (performance.now() < until) { /* it works */ } globalThis.workedOnce?.() } return {} } })`
const heavy = `export const engine = () => { const until = performance.now() + 120; while (performance.now() < until) { /* it works */ } globalThis.workedOnce?.(); return { compute: () => ({}) } }`
/** One whose request is quick, and after which something else in the program works long, before anybody has the next turn: as when code was read, or somebody else is answered. */
const beside = `export const engine = () => ({ compute: () => ({}), carryOut: () => { setImmediate(() => { const until = performance.now() + 150; while (performance.now() < until) { /* it works */ } }); return { done: true } } })`
/** One that works long once in a second of its time, with many short turns between. */
const rare = `export const engine = () => ({ compute: (to, read) => { if (Math.floor(to) > Math.floor(read.computedTo)) { const until = performance.now() + 300; while (performance.now() < until) { /* it works */ } globalThis.workedOnce?.() } return {} } })`
const HEAVY = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`heavy ${i}`, { of: 'try/heavy' }]))
const action = { means: 'It works.' }, definition = (name: string, more: object): Promise<number> => Bun.write(`${place.folder}/said/${name}.json`, JSON.stringify({ form: 'definition/1', name, means: 'For a test.', ...more }))
beforeEach(async () => {
  place = await temporary()
  await Promise.all([
    place.write('engines/long/engine.ts', long), place.write('engines/endless/engine.ts', endless), place.write('engines/busy/engine.ts', busy), place.write('engines/heavy/engine.ts', heavy), place.write('engines/rare/engine.ts', rare), place.write('engines/beside/engine.ts', beside),
    definition('try/busy', { engine: { code: 'busy', moves: [] } }), definition('try/rare', { engine: { code: 'rare', moves: [] } }), definition('try/rare room', { contains: { rare: { of: 'try/rare' }, desk: { of: 'try/desk' } } }), definition('try/heavy', { engine: { code: 'heavy', moves: [] } }),
    definition('try/busy room', { contains: { busy: { of: 'try/busy' }, desk: { of: 'try/desk' } } }), definition('try/heavy room', { contains: { ...HEAVY, desk: { of: 'try/desk' } } }),
    definition('try/long', { engine: { code: 'long', moves: [] }, actions: { work: action } }), definition('try/endless', { engine: { code: 'endless', moves: [] }, actions: { again: action } }),
    definition('try/beside', { engine: { code: 'beside', moves: [] }, actions: { work: action } }), definition('try/beside room', { contains: { beside: { of: 'try/beside' }, lamp: { of: 'try/lamp' }, desk: { of: 'try/desk' } } }),
    definition('try/hand', { role: { for: ['engine'], sees: ['/'], requests: ['/'] } }),
    definition('try/long room', { contains: { long: { of: 'try/long' }, desk: { of: 'try/desk' } } }),
    definition('try/endless room', { session: { speed: 0 }, contains: { endless: { of: 'try/endless' }, hand: { of: 'try/hand' }, desk: { of: 'try/desk' } } }),
  ])
  running = await start(place.folder, {}, undefined, true)
})
afterEach(async () => { delete (globalThis as { workedOnce?: () => void }).workedOnce; await running.close(); await place.clean() })
const begun = async (who: typeof one, scenario: string): Promise<string> => {
  const { session } = await running.sessions.send(who, { do: 'start', scenario }) as Done
  await running.sessions.send(who, { do: 'request', session: session!, component: '/desk', action: 'take' })
  return session!
}
/** How often an engine worked while each of so many looks at a quiet session waited for its answer; and the last, how often at most with nothing else of the program between. */
const workedMeanwhile = async (session: string, looks: number): Promise<number[]> => {
  let worked = 0, atOnce = 0, most = 0, other = setImmediate(function turn() { atOnce = 0, other = setImmediate(turn) })
  Object.assign(globalThis, { workedOnce: () => { worked += 1, atOnce += 1, most = Math.max(most, atOnce) } })
  const all: number[] = []
  for (let i = 0; i < looks; i += 1) {
    const before = worked
    expect(await running.sessions.send(two, { do: 'look', session, from: '/desk', component: '/lamp' })).toMatchObject({ done: true })
    all.push(worked - before)
    await Bun.sleep(30)
  }
  clearImmediate(other)
  expect(worked).toBeGreaterThan(2)
  return [...all, most]
}

test('where many wait whose requests take long, one whose requests are quick is answered before them, and each of them is answered', async () => {
  const many = await Promise.all(Array.from({ length: 6 }, () => begun(one, 'try/long room'))), quick = await begun(two, 'try/room'), order: string[] = []
  const works = (): Promise<unknown>[] => many.map(async session => { const { done } = await running.sessions.send(one, { do: 'request', session, from: '/desk', component: '/long', action: 'work' }); order.push(done ? 'long' : 'refused') })
  await Promise.all(works())
  order.length = 0
  const all = works()
  await running.sessions.send(two, { do: 'look', session: quick, from: '/desk', component: '/lamp' }).then(() => order.push('quick'))
  await Promise.all(all)
  // It came last. At most one that had begun was before it.
  expect(order.indexOf('quick')).toBeLessThan(2)
  expect(order.toSorted()).toEqual([...Array.from({ length: 6 }, () => 'long'), 'quick'])
})
test('what one agent sends to one session is carried out in the order it was sent', async () => {
  const session = await begun(one, 'try/room'), all: Promise<Answer>[] = []
  for (let bright = 1; bright <= 20; bright += 1) all.push(running.sessions.send(one, { do: 'request', session, from: '/desk', component: '/lamp', action: 'set', with: { parameters: { bright } } }))
  const lines = (await Promise.all(all)).map(answer => (answer as Done).n!)
  expect(lines).toEqual(lines.toSorted((a, b) => a - b))
  expect(await running.sessions.send(one, { do: 'look', session, from: '/desk', component: '/lamp' })).toMatchObject({ seen: { parameters: { bright: 20 } } })
})
test('a session whose engines request much as it begins holds up the start of no other, and is there in the end', async () => {
  let isThere = false
  const first = running.sessions.send(one, { do: 'start', scenario: 'try/endless room' }).then(answer => { isThere = true; return answer })
  expect(await running.sessions.send(two, { do: 'start', scenario: 'try/room' })).toMatchObject({ done: true })
  expect(isThere).toBe(false)
  expect(await first).toMatchObject({ done: true, faults: [{ component: '/endless', why: expect.stringContaining('engines request at most 100 times at a stretch here') }] })
}, 20_000)
test('sessions whose time runs compute one after the other, and whoever looks is answered between two of them', async () => {
  const quick = await begun(two, 'try/room')
  await Promise.all(Array.from({ length: 8 }, () => begun(one, 'try/busy room')))
  // How long each of them works is known once it had a turn.
  await Bun.sleep(1000)
  for (const worked of await workedMeanwhile(quick, 12)) expect(worked).toBeLessThanOrEqual(2)
}, 20_000)
test('one that works long only now and then is no quick one because of its short turns between', async () => {
  const quick = await begun(two, 'try/room')
  await Promise.all(Array.from({ length: 6 }, () => begun(one, 'try/rare room')))
  await Bun.sleep(4000)
  for (const worked of await workedMeanwhile(quick, 20)) expect(worked).toBeLessThanOrEqual(2)
}, 20_000)
test('a session of many engines that work long as they begin lets others go on between two of them', async () => {
  const quick = await begun(two, 'try/room'), heavy = begun(one, 'try/heavy room')
  for (const worked of await workedMeanwhile(quick, 5)) expect(worked).toBeLessThanOrEqual(2)
  await heavy
}, 20_000)
test('a session is charged with its own work only: what else the program does after its turn puts it behind nobody', async () => {
  const quick = await begun(two, 'try/beside room'), heavy = begun(one, 'try/heavy room')
  for (let i = 0; i < 2; i += 1) {
    await running.sessions.send(two, { do: 'request', session: quick, from: '/desk', component: '/beside', action: 'work' })
    let worked = 0
    Object.assign(globalThis, { workedOnce: () => { worked += 1 } })
    expect(await running.sessions.send(two, { do: 'look', session: quick, from: '/desk', component: '/lamp' })).toMatchObject({ done: true })
    expect(worked).toBeLessThanOrEqual(2)
  }
  await heavy
}, 20_000)
test('one that needs long to begin holds up the start of no other, and what it is to take counts until it is there', async () => {
  await running.close()
  running = await start(place.folder, { beginsAlone: 0.2, memory: 1000, startCounts: { any: 400, component: 0, worker: 0, listed: 0 } }, undefined, true)
  let isThere = false
  /** It is answered once it is there; whoever waits for this goes on when the first of its engines has begun. */
  const heavy = async (): Promise<Promise<Answer>[]> => {
    isThere = false
    const begins = new Promise<void>(goesOn => { Object.assign(globalThis, { workedOnce: goesOn }) }), its = running.sessions.send(one, { do: 'start', scenario: 'try/heavy room' }).then(answer => { isThere = true; return answer })
    await begins
    return [its]
  }
  const [first] = await heavy(), room = (): Promise<Answer> => running.sessions.send(two, { do: 'start', scenario: 'try/room' })
  expect([(await room()).done, isThere, (await first!).done]).toEqual([true, false, true])
  await running.close()
  running = await start(place.folder, { beginsAlone: 0.2, memory: 1000, startCounts: { any: 600, component: 0, worker: 0, listed: 0 } }, undefined, true)
  // Where only what it counts with is in the way, the other waits until it is there: then the memory that it took is read.
  const [again] = await heavy(), waits = room()
  expect([(await waits).done, isThere, (await again!).done]).toEqual([true, true, true])
  await running.close()
  running = await start(place.folder, { beginsAlone: 0.2, waitsForRoom: 0.3, memory: 1000, startCounts: { any: 600, component: 0, worker: 0, listed: 0 } }, undefined, true)
  // Not for ever.
  const [slow] = await heavy()
  expect([await room(), isThere]).toMatchObject([{ done: false, because: 'limit', why: expect.stringContaining('It waited 0.3 seconds for another that starts.') }, false])
  expect([(await slow!).done, (await room()).done]).toEqual([true, true])
}, 20_000)
/** Four scenarios nobody has measured, each counted with 500 of the 1000, started at once. Each really takes `takes`, a tenth with each of its engines. */
const atOnce = async (takes: number): Promise<Answer[]> => {
  await running.close()
  let used = 0
  Object.assign(globalThis, { workedOnce: () => { used += takes / 10 } })
  const names = ['first', 'second', 'third', 'fourth']
  await Promise.all(names.map(name => definition(`try/${name}`, { contains: { ...HEAVY, desk: { of: 'try/desk' } } })))
  // Nobody looks at the first, and it gives way to none of the others here.
  running = await start(place.folder, { givesWay: 60, beginsAlone: 0.2, memory: 1000, startCounts: { any: 500, component: 0, worker: 0, listed: 0 } }, undefined, true, () => used)
  return Promise.all(names.map(name => running.sessions.send(two, { do: 'start', scenario: `try/${name}` })))
}
test('three different scenarios started at once all come up where there is room for what they take, and one too many is refused', async () => {
  const answers = await atOnce(200)
  expect(answers.filter(({ done }) => done)).toHaveLength(3)
  expect(answers.filter(({ done }) => !done)).toMatchObject([{ done: false, because: 'limit' }])
}, 30_000)
test('one that takes more than it was counted with leaves no room for those that waited', async () => {
  const answers = await atOnce(700)
  expect(answers.filter(({ done }) => done)).toHaveLength(1)
}, 30_000)
