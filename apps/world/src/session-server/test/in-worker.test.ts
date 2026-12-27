// An engine in a worker of its own gives what it gives here, holds up no other session, and is stopped where it never ends.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { type Answer, type Done, type EngineCode, type Engine, type Named, type Session, readOf, startSession } from '@leitbild/scenario'
import { definitionsOnDisk } from '../../scenarios/store.ts'
import { definitionsBeside, engineCodeIn } from '../engine-code.ts'
import { codeInWorker } from '../in-worker.ts'
import { REAL, type Running, one, start, temporary, two } from './room.ts'

let running: Running, place: Awaited<ReturnType<typeof temporary>>
beforeEach(async () => { place = await temporary(), running = await start(place.folder) })
afterEach(async () => { await running.close(); await place.clean() })

test('the ferry with every engine in a worker sails as with none, kept and gone on with too', async () => {
  const here = await engineCodeIn(join(REAL, 'engines'), 10, () => {}), definitions = await definitionsOnDisk(join(place.folder, 'ferries'), definitionsBeside(REAL, here))
  const there: Named<EngineCode> = Object.fromEntries(Object.keys(here).map(name => [name, codeInWorker(pathToFileURL(join(REAL, 'engines', name, 'engine.ts')).href, 10)]))
  const sail = async (code: Named<EngineCode>, name: string): Promise<unknown> => {
    const by = 'person one', { session, answer } = await startSession({ definitions, code, name, by, scenario: 'horten-moss-ferry' })
    expect(answer).not.toHaveProperty('faults')
    const ask = (of: Session, component: string, action: string, sent = {}): Promise<Answer> => of.request(by, { from: '/desk', component, action, with: sent })
    const all = async (of: Session): Promise<unknown> => Promise.all(['/ferry', '/guide', '/log'].map(component => of.look(by, { from: '/desk', component, since: 0 })))
    await session!.request(by, { component: '/desk', action: 'take' })
    await ask(session!, '/', 'set', { session: { speed: 60 } })
    await session!.pass(4)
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
  // Its worker is gone: nothing of it uses the processor any more.
  const before = process.cpuUsage()
  await Bun.sleep(300)
  const { user } = process.cpuUsage(before)
  expect(user).toBeLessThan(200_000)
}, 15_000)

test('a look at its session is answered at once with the last finished time, and after its own request waits', async () => {
  const session = await begun('try/apart room', 0.5), look = (): Promise<Done> => running.send(one, { do: 'look', session, from: '/desk', component: '/count' }) as Promise<Done>
  const before = (await look()).time!, passed = running.pass(0.1)
  await Bun.sleep(30)
  const began = performance.now(), during = await look(), took = performance.now() - began
  expect(during.time).toBe(before)
  expect(took).toBeLessThan(50)
  const set = running.send(one, { do: 'request', session, component: '/', action: 'set', from: '/desk', with: { session: { speed: 2 } } }), after = await look()
  expect(await set).toMatchObject({ done: true })
  expect(after.time!).toBeGreaterThan(before)
  await passed
})

test('it reads all that it reads here, and what is the same data stays the same', async () => {
  await place.write('reads.ts', `let last
export const engine = () => ({ compute: async (to, read) => {
  const one = read.component('/x'), was = last
  last = one
  return { variables: { '/x': { all: [read.date, [...read.files], new TextDecoder().decode(await read.file('a')), read.written.length, read.requested.length, read.component('/none') === undefined],
    same: [was?.parameters === one.parameters, was?.variables === one.variables], twice: read.component('/x') === one, bright: one.parameters.bright } } }
} })`)
  const parameters = { bright: 1 }, more = { date: '2026-01-01T00:00:00Z', files: { a: new TextEncoder().encode('of a') } }
  const read = (n: number, said = parameters): ReturnType<typeof readOf> => readOf('/e', { '/x': { parameters: said, variables: { n } } }, more)
  const engine = await codeInWorker(pathToFileURL(join(place.folder, 'reads.ts')).href, 5)(read(0)) as Engine
  const all = [more.date, ['a'], 'of a', 0, 0, true]
  expect(await engine.compute(1, read(1))).toEqual({ variables: { '/x': { all, same: [false, false], twice: true, bright: 1 } } })
  expect(await engine.compute(2, read(2))).toEqual({ variables: { '/x': { all, same: [true, false], twice: true, bright: 1 } } })
  expect(await engine.compute(3, read(3, { bright: 2 }))).toEqual({ variables: { '/x': { all, same: [false, false], twice: true, bright: 2 } } })
  await engine.end!()
})
