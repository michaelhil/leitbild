// An engine in a worker of its own gives what it gives here, holds up no other session, and is stopped where it never ends.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { type Answer, type Done, type EngineCode, type Engine, type Named, type Session, readOf, startSession } from '@leitbild/scenario'
import { definitionsOnDisk } from '../../scenarios/store.ts'
import { definitionsBeside, engineCodeIn } from '../engine-code.ts'
import { codeInWorker, forOneSession } from '../in-worker.ts'
import { SERVER_LIMITS } from '../limits.ts'
import { REAL, type Running, one, start, temporary, two } from './room.ts'

let running: Running, place: Awaited<ReturnType<typeof temporary>>
beforeEach(async () => { place = await temporary(), running = await start(place.folder) })
afterEach(async () => { await running.close(); await place.clean() })

test('the ferry with every engine in a worker sails as with none, kept and gone on with too', async () => {
  const here = await engineCodeIn(join(REAL, 'engines'), SERVER_LIMITS, () => {}, running.work, running.own), definitions = await definitionsOnDisk(join(place.folder, 'ferries'), definitionsBeside(REAL, here))
  const there: Named<EngineCode> = Object.fromEntries(Object.keys(here).map(name => [name, codeInWorker(pathToFileURL(join(REAL, 'engines', name, 'engine.ts')).href, 10)]))
  const sail = async (code: Named<EngineCode>, name: string): Promise<unknown> => {
    const by = 'person one', { session, answer } = await startSession({ definitions, code, name, by, scenario: 'horten-moss-ferry' })
    expect(answer).not.toHaveProperty('faults')
    const ask = (of: Session, component: string, action: string, sent = {}): Promise<Answer> => of.request(by, { from: '/desk', component, action, with: sent })
    const all = async (of: Session): Promise<unknown> => Promise.all(['/ferry', '/guide', '/log'].map(component => of.look(by, { from: '/desk', component, since: 0 })))
    await session!.request(by, { component: '/desk', action: 'take' })
    await ask(session!, '/', 'set', { session: { speed: 60 } })
    await session!.pass(4)
    // An engine that stands is named here, and does not only show as lines that are missing.
    expect((await session!.look(by, { from: '/desk', component: '/' }) as Done).faults).toBeUndefined()
    const orders = [await ask(session!, '/ferry', 'wait'), await ask(session!, '/ferry', 'no such'), await all(session!)]
    await session!.rest()
    return [...orders, await all(session!)]
  }
  const same = (x: unknown, name: string): string => JSON.stringify(x).replaceAll(name, 'it')
  expect(same(await sail(there, 'q-1'), 'q-1')).toBe(same(await sail(here, 'q-2'), 'q-2'))
}, 30_000)

const begun = async (scenario: string, seconds: number): Promise<string> => {
  const { session } = await running.send(one, { do: 'start', scenario }) as Done
  await running.send(one, { do: 'request', session: session!, component: '/desk', action: 'take' })
  expect(await running.send(one, { do: 'request', session: session!, component: '/slow', action: 'set', from: '/desk', with: { parameters: { seconds, holds: true } } })).toMatchObject({ done: true })
  return session!
}
test('while it works in a worker, everything else is answered', async () => {
  await begun('try/apart room', 0.5)
  const done: string[] = [], passed = running.pass(0.1).then(() => done.push('the time'))
  await Bun.sleep(20)
  expect(await running.send(two, { do: 'start', scenario: 'try/room' })).toMatchObject({ done: true })
  done.push('the other')
  await passed
  expect(done).toEqual(['the other', 'the time'])
  expect(running.told).toEqual([])
})

test('one that is not done in time stands, is stopped, and the fast one beside it goes on', async () => {
  const { session } = await running.send(one, { do: 'start', scenario: 'try/apart room' }) as Done
  await running.send(one, { do: 'request', session: session!, component: '/desk', action: 'take' })
  // A server in a test gives an engine 3 seconds in its worker.
  await running.send(one, { do: 'request', session: session!, component: '/slow', action: 'set', from: '/desk', with: { parameters: { seconds: 0.01, holds: true } } })
  await running.pass(1)
  const set = running.send(one, { do: 'request', session: session!, component: '/slow', action: 'set', from: '/desk', with: { parameters: { seconds: 3600 } } })
  expect(await set).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('its worker was stopped') })
  await running.pass(1)
  const look = async (component: string): Promise<{ readonly seen: { readonly engine: object; readonly variables: { readonly counted: number } } }> =>
    await running.send(one, { do: 'look', session: session!, from: '/desk', component }) as never
  expect((await look('/slow')).seen.engine).toHaveProperty('stands')
  expect((await look('/count')).seen.variables.counted).toBeGreaterThan(1.5)
  expect(await running.send(one, { do: 'request', session: session!, component: '/', action: 'end' })).toMatchObject({ done: true })
}, 15_000)

test('a look at its session is answered at once with the last finished time, and after its own request waits', async () => {
  const session = await begun('try/apart room', 0.5), look = (): Promise<Done> => running.send(one, { do: 'look', session, from: '/desk', component: '/count' }) as Promise<Done>
  const before = (await look()).time!, passed = running.pass(0.1)
  await Bun.sleep(30)
  const during = await look()
  expect(during.time).toBe(before)
  // Two messages of one agent over HTTP may arrive in either order: the first is handed to the sessions here, so it is there.
  const set = running.sessions.send(one, { do: 'request', session, component: '/', action: 'set', from: '/desk', with: { session: { speed: 2 } } })
  const after = await look()
  expect(await set).toMatchObject({ done: true })
  expect(after.time!).toBeGreaterThan(before)
  await passed
})

/** An engine that says how many of its code were started in its worker, and hangs when it is told to. */
const COUNTING = `let made = 0
export const engine = started => {
  if (started.engine === '/none') return { done: false, why: 'it does not want to' }
  const mine = ++made
  return {
    compute: (to, read) => { while (read.component('/x').parameters.hangs) {} return { variables: { '/x': { mine, made, engine: read.engine, bright: read.component('/x').parameters.bright } } } },
    ...(started.engine === '/a' ? { end: () => {} } : {}),
  }
}`
const reads = (engine: string, more = {}): ReturnType<typeof readOf> => readOf(engine, { '/x': { parameters: { bright: engine, ...more }, variables: {} } }, {})
const gives = (engine: string, mine: number, made: number) => ({ variables: { '/x': { mine, made, engine, bright: engine } } })

test('the engines of one session with the same code share a worker, each reads its own, and those of another session have another', async () => {
  await place.write('counting.ts', COUNTING)
  const all = { counting: codeInWorker(pathToFileURL(join(place.folder, 'counting.ts')).href, 5) }, { counting } = forOneSession(all), { counting: other } = forOneSession(all)
  const names = ['/a', '/b', '/c', '/d'], engines = await Promise.all(names.map(async name => await counting!(reads(name)) as Engine))
  expect(await counting!(reads('/none'))).toMatchObject({ done: false, why: 'it does not want to' })
  // They were started at once, so the worker does not say which of them it started first: each has a number of its own.
  const first = await Promise.all(engines.map((engine, i) => engine.compute(1, reads(names[i]!)))) as unknown as readonly { readonly variables: { readonly '/x': { readonly mine: number } } }[]
  const mine = first.map(gave => gave.variables['/x'].mine)
  expect([...mine].sort()).toEqual([1, 2, 3, 4])
  expect(first as unknown).toEqual(names.map((name, i) => gives(name, mine[i]!, 4)))
  const apart = await other!(reads('/a')) as Engine
  expect(await apart.compute(1, reads('/a'))).toEqual(gives('/a', 1, 1))
  // Two of them end, one with something to end and one with nothing: the others go on in the same worker.
  await engines[0]!.end!(); await engines[1]!.end!()
  expect(await engines[2]!.compute(2, reads('/c'))).toEqual(gives('/c', mine[2]!, 4))
  await expect((async () => engines[0]!.compute(2, reads('/a')))()).rejects.toThrow('it has ended')
  await Promise.all([engines[2]!, engines[3]!, apart].map(engine => engine.end!()))
  // The last one took the worker with it; what is started after that has a new one.
  const again = await counting!(reads('/a')) as Engine
  expect(await again.compute(1, reads('/a'))).toEqual(gives('/a', 1, 1))
  await again.end!()
})

test('one that never ends takes the others in its worker with it, each is told why, and another session goes on', async () => {
  await place.write('counting.ts', COUNTING)
  const all = { counting: codeInWorker(pathToFileURL(join(place.folder, 'counting.ts')).href, 1) }, { counting } = forOneSession(all), { counting: other } = forOneSession(all)
  const [first, second, apart] = [await counting!(reads('/a')) as Engine, await counting!(reads('/b')) as Engine, await other!(reads('/c')) as Engine]
  const said = (engine: Engine, name: string, more = {}): Promise<unknown> => (async () => engine.compute(1, reads(name, more)))().catch((failure: Error) => failure.message)
  expect(await Promise.all([said(first, '/a', { hangs: true }), said(second, '/b')])).toEqual([
    'it was not done within 1 seconds, the most it has here for one step; its worker was stopped', 'an engine that shares its worker held it up: it was not done within 1 seconds, the most it has here for one step; its worker was stopped',
  ])
  expect(await said(apart, '/c')).toEqual(gives('/c', 1, 1))
  const again = await counting!(reads('/b')) as Engine
  expect(await said(again, '/b')).toEqual(gives('/b', 1, 1))
  await Promise.all([first, second, apart, again].map(engine => engine.end!()))
})

test('it reads all that it reads here, and what is the same data stays the same', async () => {
  await place.write('reads.ts', `let last
export const engine = () => ({ compute: async (to, read) => {
  const one = read.component('/x'), was = last
  last = one
  return { variables: { '/x': { all: [read.date, [...read.files], new TextDecoder().decode(await read.file('a')), new TextDecoder().decode(await read.file('a', 1, 3)), read.written.length, read.requested.length, read.component('/none') === undefined],
    same: [was?.parameters === one.parameters, was?.variables === one.variables], twice: read.component('/x') === one, bright: one.parameters.bright } } }
} })`)
  const parameters = { bright: 1 }, more = { date: '2026-01-01T00:00:00Z', files: { a: new TextEncoder().encode('of a') } }
  const read = (n: number, said = parameters): ReturnType<typeof readOf> => readOf('/e', { '/x': { parameters: said, variables: { n } } }, more)
  const engine = await codeInWorker(pathToFileURL(join(place.folder, 'reads.ts')).href, 5)(read(0)) as Engine
  const all = [more.date, ['a'], 'of a', 'f ', 0, 0, true]
  expect(await engine.compute(1, read(1))).toEqual({ variables: { '/x': { all, same: [false, false], twice: true, bright: 1 } } })
  expect(await engine.compute(2, read(2))).toEqual({ variables: { '/x': { all, same: [true, false], twice: true, bright: 1 } } })
  expect(await engine.compute(3, read(3, { bright: 2 }))).toEqual({ variables: { '/x': { all, same: [false, false], twice: true, bright: 2 } } })
  await engine.end!()
})

test('woken before its answer is there, it waits on: the sign of the answer before may come late', async () => {
  await place.write('reading.ts', `export const engine = () => ({ compute: async (to, read) => {
    const { bright } = read.component('/x').parameters
    return { variables: { '/x': { bright, bytes: (await read.file('late')).length } } }
  } })`)
  const real = Atomics.notify, notify = (flag: Int32Array, many?: number): number => real.call(Atomics, flag as never, 0, many), flags = new Set<Int32Array>()
  Atomics.notify = ((flag: Int32Array, _at: number, many?: number) => { flags.add(flag); return notify(flag, many) }) as typeof real
  try {
    const engine = await codeInWorker(pathToFileURL(join(place.folder, 'reading.ts')).href, 5)(reads('/a')) as Engine
    // It has asked for its component, and now waits for a file: the flag is known, and is touched with nothing there.
    const file = async (): Promise<Uint8Array> => { for (let i = 0; i < 10; i += 1) { await Bun.sleep(5); for (const flag of flags) notify(flag) } return new Uint8Array(3) }
    expect(await engine.compute(1, { ...reads('/a'), file })).toEqual({ variables: { '/x': { bright: '/a', bytes: 3 } } })
    expect(flags.size).toBe(1)
    await engine.end!()
  } finally { Atomics.notify = real }
})
