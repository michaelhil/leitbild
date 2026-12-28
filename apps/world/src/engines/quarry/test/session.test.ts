// The quarry in a session in memory, with its prepared scenario as it lies on disk: two at the machines and one at the desk.
import { afterAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Answer, checkEngine, type Data, type Definition, type EngineCode, type Named, type Session, startSession } from '@leitbild/scenario'
import { metresBetween } from '../../../plugins/shared-place/task.ts'
import { definitionsOnDisk } from '../../../scenarios/store.ts'
import { engine as guide } from '../../guide/engine.ts'
import { engine as quarry } from '../engine.ts'

const WORLD = join(import.meta.dir, '../../..'), data = await mkdtemp(join(tmpdir(), 'quarry-'))
afterAll(() => rm(data, { recursive: true, force: true }))
const definitions = await definitionsOnDisk(data, [join(WORLD, 'scenarios'), ...['guide', 'moment', 'quarry'].map(name => join(WORLD, 'engines', name, 'definitions'))])
const code: Named<EngineCode> = { guide, quarry }
type Place = { readonly lon: number; readonly lat: number; readonly turn: number }
const between = (a: Place, b: Place): number => metresBetween([a.lon, a.lat], [b.lon, b.lat])

let sessions = 0
const begin = async (scenario = 'halden-quarry') => {
  const { session, answer } = await startSession({ definitions, code, name: `quarry-${++sessions}`, by: 'person desk', scenario })
  if (session === undefined) throw new Error(JSON.stringify(answer))
  expect(answer).not.toHaveProperty('faults')
  await session.request('person desk', { component: '/desk', action: 'take' })
  return withHands(session)
}
/** What the three in the quarry do and see. */
const withHands = (session: Session) => {
  const seen = async (component: string): Promise<Named<Data>> => (await session.look('person desk', { from: '/desk', component }) as { seen: { variables: Named<Data> } }).seen.variables
  const take = (machine: string): Promise<Answer> => session.request(`person ${machine}`, { component: `/${machine}/driver`, action: 'take' })
  const does = (machine: string, action: string, sent?: Named<Data>, open?: true): Promise<Answer> =>
    session.request(`person ${machine}`, { from: `/${machine}/driver`, component: action === 'move the levers' ? `/${machine}` : `/${machine}/stone-work`, action, ...(sent && { with: sent }), ...(open && { open, once: 'levers' }) })
  /** Time passes, and nobody leaves: each looks now and then. */
  const pass = async (seconds: number): Promise<void> => {
    for (let left = seconds; left > 0; left -= 10) {
      await session.pass(Math.min(10, left)); await seen('/task')
      for (const machine of ['loader', 'truck']) await session.look(`person ${machine}`, { from: `/${machine}/driver`, component: `/${machine}` })
    }
  }
  /** Drives a machine to within so many metres of a place, one look and one word of the levers a second, and stops. */
  const drive = async (machine: string, to: Place, near: number): Promise<void> => {
    for (let second = 0; second < 120; second++) {
      const at = (await seen(`/${machine}`)).at as Place
      if (between(at, to) <= near) break
      const way = Math.atan2(-(to.lon - at.lon) * Math.cos(at.lat * Math.PI / 180), to.lat - at.lat) * 180 / Math.PI, off = ((way - at.turn) % 360 + 540) % 360 - 180
      expect(await does(machine, 'move the levers', { go: 0.5, turn: Math.max(-1, Math.min(1, off / 20)) })).toMatchObject({ done: true })
      await pass(1)
    }
    await does(machine, 'move the levers', { go: 0, turn: 0 })
    await pass(4)
    expect(between((await seen(`/${machine}`)).at as Place, to)).toBeLessThan(near + 1)
  }
  /** One that is moved says its place itself, and then no `where` is told. */
  const at = async (component: string): Promise<Place> => {
    const { seen: { where, variables } } = await session.look('person desk', { from: '/desk', component }) as { seen: { where?: Place; variables?: { at?: Place } } }
    return variables?.at ?? where!
  }
  /** All the stone there is. */
  const stone = async (): Promise<number> => ((await seen('/heap')).stone as number) + ((await seen('/loader')).load as number) + ((await seen('/truck')).load as number) + ((await seen('/work'))['on the ground'] as number)
  return { session, seen, take, does, pass, drive, at, stone }
}
type Hands = ReturnType<typeof withHands>
const bucket = async ({ does, pass, drive, at, seen }: Hands): Promise<void> => {
  const before = (await seen('/heap')).stone as number
  await drive('loader', await at('/heap'), 19)
  expect(await does('loader', 'dig')).toMatchObject({ done: true })
  expect(await does('loader', 'empty')).toMatchObject({ done: false, because: 'engine' })
  await pass(9)
  expect((await seen('/heap')).stone).toBeLessThan(before)
}

test('two drive, dig, fill and tip, and the 12 tonnes are there in time; no stone is lost', async () => {
  const all = await begin(), { seen, take, does, pass, drive, at, stone } = all, before = await stone()
  await pass(20)
  expect(await seen('/task')).toMatchObject({ does: 'waits', spent: 0 })
  for (const machine of ['loader', 'truck']) expect(await take(machine)).toMatchObject({ done: true })
  for (const load of [8.7, 16.8]) {
    await bucket(all)
    await drive('loader', await at('/truck'), 8)
    expect(await does('loader', 'empty')).toMatchObject({ done: true, told: 'It empties into /truck.' })
    await pass(12)
    expect(await seen('/truck')).toMatchObject({ load })
  }
  expect(await seen('/loader')).toMatchObject({ load: 0.6 })
  await drive('truck', await at('/task'), 8)
  expect(await does('truck', 'empty')).toMatchObject({ done: true })
  await pass(29)
  expect(await seen('/task')).toMatchObject({ does: 'runs', brought: 0, loaded: 16.8 })
  await pass(25)
  const task = await seen('/task')
  expect(task).toMatchObject({ does: 'done', elsewhere: 0 })
  expect(task.brought).toBeCloseTo(16.8)
  expect(task.spent).toBeLessThan(600)
  const { moved, stood, nobody } = (task.work as Named<{ moved: number; stood: number; nobody: number }>)['/truck']!
  expect(moved).toBeGreaterThan(5)
  expect(moved + stood + nobody).toBeCloseTo(task.spent as number, 6)
  expect(await seen('/work')).toMatchObject({ 'on the ground': 16.8 })
  expect(await stone()).toBeCloseTo(before, 6)
  await pass(30)
  expect(await seen('/task')).toEqual(task)
})

test('stone tipped elsewhere does not count, and the time runs out', async () => {
  const { seen, take, does, pass, session } = await begin()
  await session.request('person desk', { from: '/desk', component: '/truck', action: 'set', with: { variables: { load: 5 } } })
  await take('truck')
  await pass(5)
  await does('truck', 'empty')
  await pass(600)
  expect(await seen('/task')).toMatchObject({ does: 'late', spent: 600, brought: 0, elsewhere: 5 })
})

test('a machine is moved by its driver only, by one, by a request held open, and stands when the driver leaves', async () => {
  const { session, seen, take, does, pass, at } = await begin()
  expect(await session.request('person desk', { from: '/desk', component: '/truck', action: 'move the levers', with: { go: 1 } })).toMatchObject({ done: false, because: 'engine', instead: expect.stringContaining('/truck/driver') })
  await take('truck')
  expect(await session.request('ai ada', { component: '/truck/driver', action: 'take' })).toMatchObject({ done: false, because: 'role' })
  const first = (await at('/truck')).turn
  for (const turn of [0, 0.5, 1]) { expect(await does('truck', 'move the levers', { go: 1, turn }, true)).toMatchObject({ done: true }); await pass(2) }
  const turning = await seen('/truck')
  expect(turning).toMatchObject({ gear: 1, go: 1, turn: 1 })
  expect(await seen('/truck/stone-work')).toMatchObject({ does: 'drives' })
  // Left is counter-clockwise, as `turn` counts.
  expect((turning.at as Place).turn).toBeGreaterThan(first)
  expect(await does('truck', 'empty')).toMatchObject({ done: false, why: 'The engine /work refuses: It drives.' })
  await does('truck', 'move the levers', { go: -1, turn: 0 }, true); await pass(8)
  expect(await seen('/truck')).toMatchObject({ gear: -1 })
  const { written } = await session.look('person desk', { from: '/desk', component: '/truck' }) as unknown as { written: readonly { readonly action: string; readonly by: string }[] }
  expect(written.filter(line => line.action === 'move the levers' && line.by === 'person truck')).toHaveLength(0)
  // The way to the server is lost while a lever is held: nobody holds it any more, and the machine stands.
  const way = new AbortController()
  await does('truck', 'move the levers', { go: 0, turn: 0 }); await pass(4)
  await session.request('person truck', { from: '/truck/driver', component: '/truck', action: 'move the levers', with: { go: 1 }, open: true, once: 'lost' }, way.signal); await pass(3)
  expect(await seen('/truck')).toMatchObject({ go: 1 })
  way.abort(); await pass(8)
  expect(await seen('/truck')).toMatchObject({ speed: 0, go: 0 })
  await does('truck', 'move the levers', { go: 1 }); await pass(3)
  await session.request('person truck', { component: '/truck/driver', action: 'leave' })
  await pass(15)
  expect(await seen('/truck')).toMatchObject({ speed: 0, go: 0 })
})

test('what cannot be done is refused in words', async () => {
  const { session, take, does } = await begin()
  await take('loader'); await take('truck')
  expect(await does('loader', 'dig')).toMatchObject({ done: false, why: 'The engine /work refuses: It stands at no heap.' })
  expect(await does('loader', 'empty')).toMatchObject({ done: false, why: 'The engine /work refuses: It is empty.' })
  expect(await does('loader', 'move the levers', { lift: 1 })).toMatchObject({ done: false, why: expect.stringContaining('lift') })
  expect(await does('loader', 'move the levers', { lift: 0, go: 0 })).toMatchObject({ done: true })
  expect(await session.request('person desk', { from: '/desk', component: '/work', action: 'leaves out' })).toMatchObject({ done: true, tells: { assumed: expect.any(Array) } })
  expect(await session.request('person desk', { from: '/desk', component: '/task', action: 'set', with: { parameters: { carrier: '/heap' } } })).toMatchObject({ done: false, because: 'engine' })
})

test('kept while one digs and one drives, and started from what was kept, every variable equals a session that went on', async () => {
  const one = await begin()
  await one.take('loader'); await one.take('truck')
  await one.drive('loader', await one.at('/heap'), 19)
  await one.does('truck', 'move the levers', { go: 0.3, turn: 0.7 })
  await one.pass(3.7)
  await one.does('loader', 'dig')
  await one.pass(2.3)
  expect(await one.session.request('person desk', { from: '/desk', component: '/', action: 'keep', with: { as: 'agent/desk/half way', means: 'While one digs.' } })).toMatchObject({ done: true })
  const other = await begin('agent/desk/half way')
  // What is kept under an agent's name does not say who drove (forms 7): they take it again before time passes.
  await other.take('loader'); await other.take('truck')
  for (const seconds of [0.1, 7.3, 30, 200]) {
    await one.pass(seconds); await other.pass(seconds)
    for (const component of ['/loader', '/loader/stone-work', '/truck', '/truck/stone-work', '/heap', '/task', '/work']) expect(await other.seen(component)).toEqual(await one.seen(component))
  }
})

test('the standard check of an engine finds nothing: kept while a truck empties with nobody in it', async () => {
  const said = await definitions.read('halden-quarry') as Definition, { truck, ...others } = said.contains!
  const port = { ...definitions, read: async (name: string) => (name.split('#')[0] === 'quarry-check' ? { ...said, name: 'quarry-check#1', contains: { ...others, truck: { ...truck!, variables: { load: 9 }, contains: { 'stone-work': { of: 'quarry/stone-work', variables: { does: 'empties', 'does for': 4 } } } } } } as Definition : definitions.read(name)) }
  expect(await checkEngine({ definitions: port, code, scenario: 'quarry-check', 'kept at': 10.35, further: 50 })).toEqual([])
})

test('the step of the session changes nothing', async () => {
  const run = async (parts: readonly number[]) => {
    const { take, does, session, seen } = await begin()
    await take('truck'); await does('truck', 'move the levers', { go: 1, turn: 0.4 })
    for (const part of parts) await session.pass(part)
    return [await seen('/truck'), await seen('/task')]
  }
  expect(await run([20])).toEqual(await run(Array.from({ length: 80 }, () => 0.25)))
})
