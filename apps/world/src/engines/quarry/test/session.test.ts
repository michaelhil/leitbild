// The quarry in a session in memory, with its prepared scenario as it lies on disk: two at the machines and one at the desk. The
// machines and the stone go by the laws, so the hands here drive as a person would: by what they see, a word of the levers a second.
import { afterAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Answer, checkData, checkEngine, type Data, type Definition, definitionOver, definitionsInMemory, type EngineCode, isRefusal, type Line, type Named, type Seen, type Session, startSession } from '@leitbild/scenario'
import { anchorAt, lonLat, mercator, toGrid } from '@leitbild/workplace'
import { metresBetween } from '../laws/task.ts'
import { KEYBOARD, type Held, SHIPPED, helpOf, inSentence } from '@leitbild/view'
import { CHECKS, LINES, standsOf } from '@leitbild/view/checklist'
import { inHandOf, listsOf, standsIn } from '../../../views/in-hand.ts'
import { definitionsOnDisk } from '../../../scenarios/store.ts'
import { filesIn } from '../../../session-server/engine-code.ts'
import { engine as guide } from '../../guide/engine.ts'
import { droveIn } from '../driven.ts'
import { engine as quarry } from '../engine.ts'

const WORLD = join(import.meta.dir, '../../..'), data = await mkdtemp(join(tmpdir(), 'quarry-'))
afterAll(() => rm(data, { recursive: true, force: true }))
const definitions = await definitionsOnDisk(data, [join(WORLD, 'scenarios'), ...['guide', 'moment', 'quarry'].map(name => join(WORLD, 'engines', name, 'definitions'))])
const code: Named<EngineCode> = { guide, quarry }, files = filesIn([join(WORLD, 'engines')])
type Place = { readonly lon: number; readonly lat: number; readonly up: number; readonly turn: number }
type Tile = { readonly of: string; readonly at: Pick<Place, 'lon' | 'lat' | 'turn'>; readonly variables: { readonly heights: readonly number[] } }
const between = (a: Pick<Place, 'lon' | 'lat'>, b: Pick<Place, 'lon' | 'lat'>): number => metresBetween([a.lon, a.lat], [b.lon, b.lat])
/** A point of the place, in its own metres east and north, on the earth. */
const ANCHOR = anchorAt(11.4740999, 59.0042432)
const point = (x: number, y: number): Pick<Place, 'lon' | 'lat'> => { const [lon, lat] = lonLat(...mercator(...toGrid(ANCHOR, x, y))); return { lon, lat } }
/** Places a driver goes by: the truck as the scenario puts it, and the point before its left side; the middle of the heap's near side,
 *  and where the loader turns round to face it; where the loader waits out of the way; and the truck's way round the heap. */
const TRUCK = point(7, 13), BESIDE = [point(10.5, 25), point(13, 23)], HEAP = point(24, 24), ROUND = point(10.7, 36), ASIDE = point(4, 35), WAY = [point(14, 24), point(16, 38), point(33, 46)]
const TIPPING = { lon: 11.474726, lat: 59.004665 }
/** The same definitions, and one scenario more under a name. */
const withOne = (name: string, one: Definition): typeof definitions => ({ ...definitions, read: async (asked: string) => (asked.split('#')[0] === name ? { ...one, name: `${name}#1` } : definitions.read(asked)) }) as typeof definitions
/** The quarry with something else in it than its scenario says. */
const otherwise = async (name: string, change: (contains: NonNullable<Definition['contains']>) => Definition['contains']): Promise<typeof definitions> => {
  const said = await definitions.read('halden-quarry') as Definition
  return withOne(name, { ...said, contains: change(said.contains!)! })
}

let sessions = 0
const begin = async (scenario = 'halden-quarry', from = definitions) => {
  const { session, answer } = await startSession({ definitions: from, code, files, name: `quarry-${++sessions}`, by: 'person desk', scenario })
  if (session === undefined) throw new Error(JSON.stringify(answer))
  expect(answer).not.toHaveProperty('faults')
  await session.request('person desk', { component: '/desk', action: 'take' })
  return withHands(session)
}
/** What the three in the quarry do and see. */
const withHands = (session: Session) => {
  const seen = async (component: string): Promise<Named<Data>> => (await session.look('person desk', { from: '/desk', component }) as { seen: { variables: Named<Data> } }).seen.variables
  /** The tiles of the ground that the work has taken in, by name: where the stone lies otherwise than the place's file lays it. */
  const tiles = async (): Promise<Named<Tile>> => Object.fromEntries(Object.entries((await session.look('person desk', { from: '/desk', component: '/work' }) as unknown as { seen: { contains?: Named<Tile> } }).seen.contains ?? {})
    .filter(([name]) => name.startsWith('tile-')))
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
  /** Drives a machine to within so many metres of a place, one look and one word of the levers a second, and stops. A wheel loader
   *  bends in the middle, and is steered by where its front half points. */
  const drive = async (machine: string, to: Pick<Place, 'lon' | 'lat'>, near: number, go = 0.5): Promise<void> => {
    for (let second = 0; second < 120; second++) {
      const now = await seen(`/${machine}`), at = now.at as Place
      // it stands on the ground, as the ground lies under it now
      expect(Math.abs(at.up)).toBeLessThan(0.15)
      if (between(at, to) <= near) break
      const way = Math.atan2(-(to.lon - at.lon) * Math.cos(at.lat * Math.PI / 180), to.lat - at.lat) * 180 / Math.PI
      const off = ((way - at.turn - ((now.bend as number | undefined) ?? 0)) % 360 + 540) % 360 - 180
      expect(await does(machine, 'move the levers', { go, turn: Math.max(-1, Math.min(1, off / 40)) })).toMatchObject({ done: true })
      await pass(1)
    }
    await does(machine, 'move the levers', { go: 0, turn: 0 })
    await pass(4)
    expect(between((await seen(`/${machine}`)).at as Place, to)).toBeLessThan(near + 2)
  }
  /** Straight back for so many seconds, and stands. */
  const back = async (machine: string, seconds: number): Promise<void> => {
    await does(machine, 'move the levers', { go: -0.6, turn: 0 }); await pass(seconds)
    // it tells how fast it goes ahead, in metres a second: under nought as it backs, and as fast as its reading says
    const backs = await seen(`/${machine}`); expect(backs.ahead as number).toBeLessThan(-0.3); expect(Math.abs(backs.ahead as number) * 3.6).toBeCloseTo(backs.speed as number, 2)
    await does(machine, 'move the levers', { go: 0 }); await pass(3)
  }
  /** Lets a machine dig or empty by itself, and waits until that has ended; gives what it came to. */
  const lets = async (machine: string, action: 'dig' | 'empty', most = 90): Promise<string> => {
    expect(await does(machine, action)).toMatchObject({ done: true })
    for (let second = 0; second < most; second++) {
      await pass(1)
      const work = await seen(`/${machine}/stone-work`)
      if (work.does !== 'digs' && work.does !== 'empties') return work['came to'] as string
    }
    throw new Error(`${machine} did not end its ${action} in ${most} seconds`)
  }
  /** Lets it empty, and looks at it after every step of the session: gives what left it by its own `falls`, t, and the most that fell, kg a second. */
  const pours = async (machine: string, most = 90): Promise<{ readonly fell: number; readonly most: number }> => {
    expect(await does(machine, 'empty')).toMatchObject({ done: true })
    let fell = 0, top = 0
    for (let step = 0; step < most * 10; step++) {
      await pass(0.1)
      const falls = (await seen(`/${machine}`)).falls as number
      expect(Number.isInteger(falls) && falls >= 0).toBe(true)
      fell += falls * 0.1 / 1000; top = Math.max(top, falls)
      if (step % 10 === 9 && (await seen(`/${machine}/stone-work`)).does !== 'empties') return { fell, most: top }
    }
    throw new Error(`${machine} did not end its emptying in ${most} seconds`)
  }
  /** All the stone there is. */
  const stone = async (): Promise<number> => ((await seen('/heap')).stone as number) + ((await seen('/loader')).load as number) + ((await seen('/truck')).load as number)
    + ((await seen('/work'))['on the ground'] as number) + ((await seen('/work'))['in the air'] as number)
  return { session, seen, tiles, take, does, pass, drive, back, lets, pours, stone }
}

test('two drive, dig, fill and tip by the laws, and the 12 tonnes are there in time; no stone is lost', async () => {
  const { seen, tiles, take, does, pass, drive, back, lets, pours, stone } = await begin(), before = await stone()
  expect(before).toBeGreaterThan(3000)
  await pass(20)
  // nothing has moved: the ground lies as the place's file lays it, and no tile says otherwise
  expect(await tiles()).toEqual({})
  expect(await seen('/task')).toMatchObject({ does: 'waits', spent: 0 })
  // both machines say where the stone goes, before the first driver too
  const goal = { ...TIPPING, to: 'Tipping place', within: 12, there: 'Tip here' }
  for (const machine of ['/loader', '/truck']) expect((await seen(machine))['goes to']).toEqual(goal)
  for (const machine of ['loader', 'truck']) expect(await take(machine)).toMatchObject({ done: true })
  // Two buckets fill it where the second is tipped beside the first: stone tipped on stone that lies in the body runs off over its side.
  let rounds = 0, loaded = 0
  while (loaded <= 12) {
    expect(++rounds).toBeLessThanOrEqual(3)
    // from the second time on it backs away from the truck, turns, and stops before the foot of the heap: it runs in from there
    if (rounds > 1) { await back('loader', 5); await drive('loader', ROUND, 3); await drive('loader', HEAP, 15) }
    expect(await lets('loader', 'dig')).toMatch(/^It dug \d+\.\d t/)
    // a bucket of stone, as full as hands with no skill fill it
    const dug = await seen('/loader')
    expect(dug.load).toBeGreaterThan(6)
    // and it says how full that is, of the 5.2 cubic metres its bucket holds of this stone (8.32 t), and that nothing falls from it
    expect(dug.full as number).toBeCloseTo(Math.min(1, (dug.load as number) / 8.32), 3); expect(dug.full as number).toBeGreaterThan(0.7); expect(dug.full as number).toBeLessThanOrEqual(1)
    expect(dug.falls).toBe(0)
    await back('loader', 9)
    await drive('loader', BESIDE[(rounds - 1) % 2]!, 2); await drive('loader', TRUCK, 9.5, 0.3)
    // while it empties it says what falls over the lip of its bucket: all that it still held (a heaped bucket loses some on the way), and not
    // what was cut free in the heap before
    const held = (await seen('/loader')).load as number, poured = await pours('loader'), emptied = await seen('/loader')
    // and it says what the truck got of it: all of it in the short sentence, else the tonnes the truck's load grew by
    const got = ((await seen('/truck')).load as number) - loaded, said = (await seen('/loader/stone-work'))['came to'] as string
    const told = /^It emptied (\d+\.\d) t(?: over the truck\.|: (\d+\.\d) t on the truck, the rest beside it\.)$/.exec(said)
    expect(told).not.toBeNull(); expect(Math.abs(Number(told![1]) - (held - (emptied.load as number)))).toBeLessThan(0.051)
    expect(Math.abs(Number(told![2] ?? told![1]) - got)).toBeLessThan(0.101); expect(got).toBeGreaterThan(1)
    expect(emptied.load).toBeLessThan(0.05)
    expect(held).toBeGreaterThan(6); expect(poured.fell).toBeCloseTo(held - (emptied.load as number), 1); expect(poured.most).toBeGreaterThan(1000)
    expect(emptied.falls).toBe(0); expect(emptied.full as number).toBeLessThan(0.01)
    expect(await stone()).toBeCloseTo(before, 2)
    loaded = (await seen('/truck')).load as number
  }
  // some fell beside the truck
  expect((await seen('/work'))['on the ground'] as number).toBeGreaterThan(0.5)
  // the loader out of the way, and the truck round the heap
  await back('loader', 5); await drive('loader', ASIDE, 3)
  for (const [i, to] of WAY.entries()) await drive('truck', to, i === 2 ? 4 : 3, 0.6)
  expect(between((await seen('/truck')).at as Place, TIPPING)).toBeLessThan(12)
  expect((await seen('/truck'))['goes to']).toEqual(goal)
  // the truck says the same of its body, which holds 13.8 cubic metres up to its sides (22.08 t): how full, and what runs out over its tail
  const carried = await seen('/truck')
  expect(carried.full as number).toBeCloseTo((carried.load as number) / 22.08, 3); expect(carried.full as number).toBeGreaterThan(0.5); expect(carried.falls).toBe(0)
  const tipped = await pours('truck'), after = await seen('/truck')
  expect(tipped.fell).toBeCloseTo((carried.load as number) - (after.load as number), 1); expect(tipped.most).toBeGreaterThan(500)
  // a heap behind a truck holds stone back in its body: it drives on a little and empties again
  if ((await seen('/truck')).load as number > 0.5) {
    await does('truck', 'move the levers', { go: 0.5 }); await pass(3)
    await does('truck', 'move the levers', { go: 0 }); await pass(3)
    await lets('truck', 'empty')
  }
  await pass(5)
  const task = await seen('/task')
  expect(task).toMatchObject({ does: 'done' })
  for (const machine of ['/loader', '/truck']) expect((await seen(machine))['goes to'] ?? null).toBeNull()
  // what it came to, in a sentence for a view to show
  expect(task['came to']).toMatch(/^The task is done: 1\d\.\d t were brought in \d min \d+ s\.$/)
  // all that came into the body, second by second: a little of it ran off over the side again, and a change under a tenth of a tonne is not counted
  expect(task.loaded as number).toBeGreaterThan(loaded - 0.1); expect(task.loaded as number).toBeLessThan(loaded + 0.2)
  expect(task.brought).toBeGreaterThanOrEqual(12)
  expect(task.elsewhere).toBeLessThan(0.5)
  expect(task.spent).toBeLessThan(600)
  const { moved, stood, nobody } = (task.work as Named<{ moved: number; stood: number; nobody: number }>)['/truck']!
  expect(moved).toBeGreaterThan(5)
  expect(moved + stood + nobody).toBeCloseTo(task.spent as number, 6)
  // what was tipped lies on the ground, and no stone is lost: to the kilogram
  expect((await seen('/work'))['on the ground'] as number).toBeGreaterThan(12)
  expect(await stone()).toBeCloseTo(before, 2)
  await pass(30)
  expect(await seen('/task')).toEqual(task)
  // all has come to rest: nothing falls from either, and the truck's body is as good as empty
  expect((await seen('/truck')).falls).toBe(0); expect((await seen('/loader')).falls).toBe(0); expect((await seen('/truck')).full as number).toBeLessThan(0.05)
  // The ground says where the stone lies now: all of it, heap by heap, and what the truck brought is a heap by the tipping place.
  const ground = await seen('/ground'), lies = (ground['stone lies'] as unknown as { list: readonly { at: Pick<Place, 'lon' | 'lat'>; tonnes: number; high: number }[] }).list
  expect(ground.loose as number).toBeCloseTo(((await seen('/heap')).stone as number) + ((await seen('/work'))['on the ground'] as number), 1)
  expect(Math.abs(lies.reduce((sum, one) => sum + one.tonnes, 0) - (ground.loose as number))).toBeLessThan(1)
  // the heap, lighter by what was dug out of it
  expect(lies[0]!.tonnes).toBeGreaterThan(2900); expect(lies[0]!.tonnes).toBeLessThan(3000)
  expect(lies.filter(one => one.tonnes > 8 && one.tonnes < 20 && one.high > 0.3 && between(one.at, TIPPING) < 14)).toHaveLength(1)
  // And for a view, over the place's file: a tile wherever the loader dug, stone fell or the truck tipped, each 256 depths of stone.
  const changed = Object.values(await tiles())
  expect(changed.length).toBeGreaterThan(20); expect(changed.length).toBeLessThan(400)
  for (const tile of changed) { expect(tile.of).toMatch(/^quarry\/tile/); expect(tile.variables.heights).toHaveLength(256); expect(tile.at.turn).toBe(270) }
  expect(changed.filter(tile => between(tile.at, TIPPING) < 14 && Math.max(...tile.variables.heights) > 0.3).length).toBeGreaterThan(0)
}, 120_000)

test('stone tipped elsewhere does not count, and the time runs out; nobody gives a machine stone by a word', async () => {
  const { seen, take, lets, pass, session, stone } = await begin('quarry-loaded', await otherwise('quarry-loaded', ({ truck, ...others }) => ({ ...others, truck: { ...truck!, variables: { load: 5 } } })))
  const before = await stone()
  expect((await seen('/truck')).load).toBeCloseTo(5, 2)
  await pass(1)
  expect(await session.request('person desk', { from: '/desk', component: '/truck', action: 'set', with: { variables: { load: 9 } } })).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('worked out by the laws') })
  await take('truck')
  await pass(5)
  await lets('truck', 'empty')
  await pass(600)
  const task = await seen('/task')
  // it was taken at time 1, and the ten minutes began then
  expect(task).toMatchObject({ does: 'late', spent: 600, brought: 0, 'ended at': 601 })
  // who drove stands in what was written down of the driver's role, and nowhere in the task
  const drove = async (machine: string): Promise<readonly string[] | undefined> => {
    const { written } = await session.look('person desk', { from: '/desk', component: `/${machine}/driver`, since: 0 }) as unknown as { readonly written: readonly Line[] }, { moved, stood } = (task.work as Named<{ moved: number; stood: number }>)[`/${machine}`]!
    return droveIn(`/${machine}/driver`, written, { ended: 601, spent: 600, driven: moved + stood })
  }
  expect([await drove('truck'), await drove('loader')]).toEqual([['person truck'], []]); expect(JSON.stringify(task)).not.toContain('person')
  expect(task['came to']).toBe('The time is over: 0.0 of 12 t were brought in 10 min.')
  expect(task.elsewhere as number).toBeGreaterThan(4)
  expect(await stone()).toBeCloseTo(before, 2)
}, 120_000)

test('a machine is moved by its driver only, by one, by a request held open, and stands when the driver leaves', async () => {
  const { session, seen, take, does, pass } = await begin()
  expect(await session.request('person desk', { from: '/desk', component: '/truck', action: 'move the levers', with: { go: 1 } })).toMatchObject({ done: false, because: 'engine', instead: expect.stringContaining('/truck/driver') })
  await take('truck')
  expect(await session.request('ai ada', { component: '/truck/driver', action: 'take' })).toMatchObject({ done: false, because: 'role' })
  const first = ((await seen('/truck')).at as Place).turn
  // the heap lies 12 metres before it: it turns left at once
  for (const turn of [0.6, 0.8, 1]) { expect(await does('truck', 'move the levers', { go: 0.5, turn }, true)).toMatchObject({ done: true }); await pass(2) }
  const turning = await seen('/truck')
  // with a driver its head lamps are lit; the loader, which has none, lights nothing
  expect(turning.lamps).toEqual(['head']); expect((await seen('/loader')).lamps).toEqual([])
  expect(turning).toMatchObject({ go: 0.5, turn: 1 })
  expect(turning.gear).toBeGreaterThan(0)
  expect(turning.speed).toBeGreaterThan(3)
  expect(await seen('/truck/stone-work')).toMatchObject({ does: 'drives' })
  // Left is counter-clockwise, as `turn` counts.
  expect((turning.at as Place).turn).toBeGreaterThan(first)
  expect(await does('truck', 'empty')).toMatchObject({ done: false, why: 'The engine /work refuses: It drives.' })
  await does('truck', 'move the levers', { go: -0.5, turn: 0 }, true); await pass(0.2)
  // it still goes ahead, and the lever that is pulled back brakes it; then it backs
  expect((await seen('/truck')).ahead).toBeGreaterThan(0.3); expect((await seen('/truck')).lamps).toEqual(['head', 'brake'])
  await pass(5.8)
  expect((await seen('/truck')).gear).toBeLessThan(0); expect((await seen('/truck')).lamps).toEqual(['head', 'reverse'])
  const { written } = await session.look('person desk', { from: '/desk', component: '/truck' }) as unknown as { written: readonly { readonly action: string; readonly by: string }[] }
  expect(written.filter(line => line.action === 'move the levers' && line.by === 'person truck')).toHaveLength(0)
  // The way to the server is lost while a lever is held: nobody holds it any more, and the machine stands.
  const way = new AbortController()
  await does('truck', 'move the levers', { go: 0, turn: 0 }); await pass(6)
  await session.request('person truck', { from: '/truck/driver', component: '/truck', action: 'move the levers', with: { go: 0.3 }, open: true, once: 'lost' }, way.signal); await pass(3)
  expect(await seen('/truck')).toMatchObject({ go: 0.3 })
  expect((await seen('/truck')).speed).toBeGreaterThan(1)
  // nobody holds the lever any more: it rolls out, and no lever brakes it
  way.abort(); await pass(0.1)
  expect((await seen('/truck')).speed).toBeGreaterThan(0.5); expect((await seen('/truck')).lamps).toEqual(['head'])
  await pass(7.9)
  expect(await seen('/truck')).toMatchObject({ speed: 0, go: 0 })
  await does('truck', 'move the levers', { go: -0.5 }); await pass(3)
  expect((await seen('/truck')).speed).toBeGreaterThan(1)
  await session.request('person truck', { component: '/truck/driver', action: 'leave' })
  await pass(15)
  // held by its brake with no driver: no lamp is lit
  expect(await seen('/truck')).toMatchObject({ speed: 0, go: 0, brake: 1, lamps: [] })
})

test('driven by keys, a lever full over or at rest, the loader spills nothing on its way and fills the truck with two buckets', async () => {
  const { seen, take, does, pass, lets } = await begin()
  for (const machine of ['loader', 'truck']) await take(machine)
  const keys = async (go: number, turn: number, seconds: number): Promise<void> => { await does('loader', 'move the levers', { go, turn }); await pass(seconds) }
  const drive = async (to: Pick<Place, 'lon' | 'lat'>, near: number, fast: number): Promise<void> => {
    for (let i = 0; ; i++) {
      const now = await seen('/loader'), at = now.at as Place, left = between(at, to)
      if (left <= near) break
      expect(i).toBeLessThan(300)
      const way = Math.atan2(-(to.lon - at.lon) * Math.cos(at.lat * Math.PI / 180), to.lat - at.lat) * 180 / Math.PI, off = ((way - at.turn - (now.bend as number)) % 360 + 540) % 360 - 180
      await keys((now.speed as number) < (left < near + 4 ? Math.min(4, fast) : fast) ? 1 : 0, off > 5 ? 1 : off < -5 ? -1 : 0, 0.2)
    }
    await keys(0, 0, 2.5)
  }
  for (const round of [0, 1]) {
    if (round > 0) { await keys(-1, 0, 4); await keys(0, 0, 2.5); await drive(ROUND, 3, 8); await drive(HEAP, 15, 8) }
    await lets('loader', 'dig'); const dug = (await seen('/loader')).load as number
    expect(dug).toBeGreaterThan(6)
    await keys(-1, 0, 6); await keys(0, 0, 2.5); await drive(BESIDE[round]!, 2.2, 7); await drive(TRUCK, 9.5, 4)
    expect((await seen('/loader')).load as number).toBeGreaterThan(dug - 0.2)
    await lets('loader', 'empty')
  }
  expect((await seen('/truck')).load as number).toBeGreaterThan(12)
}, 60_000)

test('a loader driven up until its bucket touches the truck backs off before it lifts, and the truck gets the stone', async () => {
  const { seen, take, does, pass, drive, back, lets } = await begin()
  for (const machine of ['loader', 'truck']) await take(machine)
  await lets('loader', 'dig'); await back('loader', 9); await drive('loader', BESIDE[0]!, 2); await drive('loader', TRUCK, 9.5, 0.3)
  // on and on ahead, as somebody does who drives until it goes no further: it says that it is held
  await does('loader', 'move the levers', { go: 1, turn: 0 }); await pass(15)
  expect((await seen('/loader')).speed as number).toBeLessThan(0.1)
  expect((await seen('/loader/stone-work'))['came to']).toMatch(/^It does not move: something holds it/)
  await does('loader', 'move the levers', { go: 0 }); await pass(2)
  const held = (await seen('/loader')).load as number; expect(held).toBeGreaterThan(6)
  expect(await lets('loader', 'empty')).toMatch(/^It emptied \d+\.\d t(?: over the truck\.|: \d+\.\d t on the truck, the rest beside it\.)$/)
  expect((await seen('/truck')).load as number).toBeGreaterThan(held * 0.75)
}, 60_000)

test('the wheel loader tells its brake lamps while a lever brakes it, ahead and backing, and not while it only rolls out', async () => {
  const { seen, take, does, pass } = await begin()
  await take('loader')
  const goes = async (go: number): Promise<void> => {
    await does('loader', 'move the levers', { go, brake: 0, turn: 0 }, true)
    for (let k = 0; k < 60 && Math.abs((await seen('/loader')).ahead as number) < 2.5; k++) await pass(0.1)
    expect(Math.abs((await seen('/loader')).ahead as number)).toBeGreaterThan(2.4)
  }
  for (const [go, stop, lamps] of [[1, { go: -1 }, ['head', 'brake']], [-1, { go: 0, brake: 1 }, ['head', 'brake', 'reverse']], [1, { go: 0 }, ['head']]] as const) {
    await goes(go); await does('loader', 'move the levers', stop, true); await pass(0.3)
    expect(await seen('/loader')).toMatchObject({ lamps }); expect(Math.abs((await seen('/loader')).ahead as number)).toBeGreaterThan(1)
    await does('loader', 'move the levers', { go: 0, brake: 1 }, true); await pass(4)
  }
})

test('a lever that is moved while a machine digs ends the digging, and says so', async () => {
  const { seen, take, does, pass } = await begin()
  await take('loader')
  expect(await does('loader', 'dig')).toMatchObject({ done: true })
  await pass(4)
  expect(await seen('/loader/stone-work')).toMatchObject({ does: 'digs', 'does for': 4 })
  expect(await does('loader', 'dig')).toMatchObject({ done: false, why: 'The engine /work refuses: It digs now.' })
  expect(await does('loader', 'move the levers', { go: 0, brake: 1 })).toMatchObject({ done: true, told: expect.stringContaining('It was digging: the lever ended that.') })
  await pass(4)
  const work = await seen('/loader/stone-work')
  expect(work).toMatchObject({ does: 'stands', 'does for': 0 })
  expect(work['came to']).toMatch(/A lever was moved, and that ended it\.$/)
})

test('a look tells each role what it may request: the loader digs, the truck does not, and the supervisor requests nothing', async () => {
  const { session, take } = await begin()
  await take('loader'); await take('truck')
  expect(await session.request('person above', { component: '/supervisor', action: 'take' })).toMatchObject({ done: true })
  const ALL = ['/loader', '/loader/stone-work', '/truck', '/truck/stone-work', '/heap', '/ground', '/task', '/work']
  const offered = async (person: string, from: string): Promise<Named<readonly string[]>> => Object.fromEntries((await Promise.all(ALL.map(async component =>
    [component, (await session.look(person, { from, component }) as { seen: { 'may be requested'?: readonly string[] } }).seen['may be requested'] ?? []] as const))).filter(([, all]) => all.length > 0))
  expect(await offered('person loader', '/loader/driver')).toEqual({ '/loader': ['move the levers'], '/loader/stone-work': ['empty', 'dig'] })
  expect(await offered('person truck', '/truck/driver')).toEqual({ '/truck': ['move the levers'], '/truck/stone-work': ['empty'] })
  expect(await offered('person above', '/supervisor')).toEqual({})
  // Neither machine has a lever that only the other one works.
  const levers = async (name: string): Promise<string[]> => Object.keys((await definitions.read(name) as Definition).actions!['move the levers']!.with!)
  expect(await levers('machine/tipper-truck')).not.toContain('lift'); expect(await levers('machine/tipper-truck')).not.toContain('tilt')
  expect(await levers('machine/wheel-loader')).not.toContain('body')
})

test('the driver\'s panel says what each key does with the machine, its bucket or its body among it, and nothing that the machine has not', async () => {
  const { session, take } = await begin()
  await take('loader'); await take('truck')
  /** A definition over those it is of, as the client of the views reads it. */
  const read = async (name: string): Promise<Definition> => { const own = await definitions.read(definitions.find(name) ?? name) as Definition; return own.of === undefined ? own : definitionOver(await read(own.of), own) }
  const says = async (machine: string): Promise<readonly string[]> => {
    const components = new Map(await Promise.all([`/${machine}`, `/${machine}/stone-work`].map(async component => { const held = (await session.look(`person ${machine}`, { from: `/${machine}/driver`, component }) as unknown as { seen: Held }).seen; return [component, { ...held, name: component, contains: component === `/${machine}` ? [`/${machine}/stone-work`] : [] }] as const })))
    const whole = new Map(await Promise.all([...components.values()].map(async ({ of = '' }) => [of, await read(of)] as const)))
    return helpOf(inHandOf(`/${machine}`, components, whole), KEYBOARD, SHIPPED).filter(({ controls }) => controls.length > 0).map(inSentence)
  }
  const loader = await says('loader'), truck = await says('truck')
  for (const all of [loader, truck]) expect(all).toEqual(expect.arrayContaining(['Hold W: Drive forward', 'Hold S: Drive back', 'Hold A: Turn left', 'Hold D: Turn right', 'Hold Space: Brake', 'Hold H: Horn', 'Press 2: Empty']))
  expect(loader).toEqual(expect.arrayContaining(['Hold I: Raise the bucket', 'Hold K: Lower the bucket', 'Hold J: Roll the bucket back', 'Hold L: Tip the bucket out', 'Press 1: Dig']))
  expect(truck).toEqual(expect.arrayContaining(['Hold I: Raise the body', 'Hold K: Lower the body']))
  expect([loader.length, truck.length]).toEqual([12, 9])
  // The lists of the loader come from its component, and what says which lever a line asks for names only lines that are there.
  const ofLoader = await read('quarry/wheel-loader'), lists = listsOf('/loader', new Map([['/loader', { name: '/loader', of: 'quarry/wheel-loader' } as Held]]), new Map([['quarry/wheel-loader', ofLoader]])), lines = lists.flatMap(one => one.lines)
  expect(lists.map(({ label }) => label)).toEqual(['Before it drives off', 'Before it is left alone', 'Before it is driven from a distance'])
  for (const set of LINES.filter(one => one.for?.includes('machine/wheel-loader'))) expect(Object.values(set.works).flat().filter(line => !lines.includes(line))).toEqual([])
  // What it knows of them: each line is there, each variable that a comparison reads is there or is known elsewhere alone, and the bucket's line is told by the engine.
  for (const { ticks, shows } of CHECKS.filter(one => one.for.includes('machine/wheel-loader'))) expect([ticks, shows].flatMap(Object.keys).filter(line => !lines.includes(line))).toEqual([])
  const of = 'quarry/wheel-loader', stands = (variables: Named<Data>, line: string) => standsOf(line, ['machine/wheel-loader'], standsIn('/loader', new Map([['/loader', { name: '/loader', of, variables } as Held]]), new Map([[of, ofLoader]])))
  expect(stands({ edge: 0.031, angle: -0.4 }, 'Bucket flat on the ground')).toEqual({ isSo: true, says: ['Cutting edge above the ground: 0.03\u00a0m', 'Bucket angle: -0.4°'] })
  expect([stands({ edge: 1.2, angle: 0 }, 'Bucket flat on the ground').isSo, stands({}, 'Bucket flat on the ground').isSo, stands({ gear: 0, brake: 1 }, 'Neutral, brake set').isSo]).toEqual([false, null, null])
})

test('a brake that was pressed stays on when whoever pressed it is gone, until somebody drives or moves it; one that is let go is off', async () => {
  const { session, seen, take, does, pass } = await begin(), way = new AbortController()
  await take('loader')
  const holds = (sent: Named<Data>, once: string, until?: AbortSignal): Promise<Answer> => session.request('person loader', { from: '/loader/driver', component: '/loader', action: 'move the levers', with: sent, open: true, once }, until)
  expect(await holds({ brake: 1, lift: 0.5 }, 'lost', way.signal)).toMatchObject({ done: true }); await pass(1)
  way.abort(); await pass(2)
  expect(await seen('/loader')).toMatchObject({ brake: 1, lift: 0 })
  // Its bucket may be moved meanwhile, and the brake holds it.
  await does('loader', 'move the levers', { tilt: 0.2 }); await pass(1)
  expect(await seen('/loader')).toMatchObject({ brake: 1, tilt: 0.2 })
  await does('loader', 'move the levers', { go: -0.5 }); await pass(3)
  expect(await seen('/loader')).toMatchObject({ brake: 0, go: -0.5 }); expect((await seen('/loader')).speed).toBeGreaterThan(0.5)
  await does('loader', 'move the levers', { go: 0, brake: 1 }, true)
  await session.request('person loader', { from: '/loader/driver', component: '/loader', action: 'move the levers', with: { go: 0, brake: 1 }, once: 'levers' }); await pass(1)
  expect(await seen('/loader')).toMatchObject({ brake: 0 })
}, 60_000)

test('a person raises and tips the bucket by hand, and the truck\'s body, and each stays where it is when the lever is let go', async () => {
  const { take, does, seen, pass } = await begin()
  await take('loader'); await take('truck'); await pass(1)
  const now = async () => { const loader = await seen('/loader'), truck = await seen('/truck'); return { lifted: loader.lifted as number, tilted: loader.tilted as number, tips: truck.tips as number } }, was = await now()
  await does('loader', 'move the levers', { lift: 1 }, true); await does('truck', 'move the levers', { body: 1 }, true); await pass(4)
  await does('loader', 'move the levers', { lift: 0 }, true); await does('truck', 'move the levers', { body: 0 }, true); await pass(1)
  const up = await now()
  expect(up.lifted).toBeGreaterThan(was.lifted + 0.1); expect(up.tips).toBeGreaterThan(was.tips + 2)
  await does('loader', 'move the levers', { tilt: -1 }, true); await pass(1); await does('loader', 'move the levers', { tilt: 0 }, true); await pass(1)
  const tipped = await now()
  expect(Math.abs(tipped.tilted - up.tilted)).toBeGreaterThan(0.05); expect(tipped.lifted).toBeCloseTo(up.lifted, 1); expect(Math.abs(tipped.tips - up.tips)).toBeLessThan(1)
})

test('what cannot be done is refused in words', async () => {
  const { session, take, does, pass } = await begin()
  await take('loader'); await take('truck')
  expect(await does('truck', 'dig')).toMatchObject({ done: false, because: 'name', instead: 'It offers: empty.' })
  expect(await does('loader', 'empty')).toMatchObject({ done: false, why: 'The engine /work refuses: It is empty.' })
  expect(await does('truck', 'empty')).toMatchObject({ done: false, why: 'The engine /work refuses: It is empty.' })
  expect(await does('truck', 'move the levers', { lift: 1 })).toMatchObject({ done: false, why: expect.stringContaining('lift') })
  expect(await does('loader', 'move the levers', { lift: 0, go: 0 })).toMatchObject({ done: true })
  expect(await session.request('person desk', { from: '/desk', component: '/work', action: 'leaves out' })).toMatchObject({ done: true, tells: { 'left out': expect.any(Array), assumed: expect.any(Array) } })
  expect(await session.request('person desk', { from: '/desk', component: '/task', action: 'set', with: { parameters: { carrier: '/heap' } } })).toMatchObject({ done: false, because: 'engine' })
  // A machine stands where the laws have it: nobody puts it elsewhere by a word, nor sends it.
  await pass(1)
  expect(await session.request('person desk', { from: '/desk', component: '/loader', action: 'set', with: { variables: { 'goes to': TIPPING } } })).toMatchObject({ done: false, because: 'engine' })
  expect(await session.request('person desk', { from: '/desk', component: '/loader', action: 'set', with: { variables: { at: { ...TRUCK, turn: 0 } } } })).toMatchObject({ done: false, because: 'engine' })
  // With its back to the heap a loader finds nothing to dig.
  const away = await begin('quarry-away', await otherwise('quarry-away', ({ loader, ...others }) => ({ ...others, loader: { ...loader!, at: { ...(loader!.at as Place), turn: (loader!.at as Place).turn + 180 } } })))
  await away.take('loader')
  expect(await away.does('loader', 'dig')).toMatchObject({ done: false, why: 'The engine /work refuses: It stands at no heap.' })
  // A quarry of the laws has one loader: a second one is refused where the scenario starts.
  const two = await startSession({ definitions: await otherwise('quarry-two', contains => ({ ...contains, 'loader-2': contains.loader! })), code, files, name: 'quarry-two', by: 'person desk', scenario: 'quarry-two' })
  expect(JSON.stringify(two.answer)).toContain('This quarry runs one wheel loader')
})

/** A session in which the loader digs and the truck drives, kept under a name while they do. */
const keptHalfWay = async (as: string) => {
  const one = await begin()
  await one.take('loader'); await one.take('truck')
  await one.does('truck', 'move the levers', { go: 0.3, turn: 0.7 })
  await one.pass(3.7)
  expect(await one.does('loader', 'dig')).toMatchObject({ done: true })
  await one.pass(8.3)
  expect(await one.seen('/loader/stone-work')).toMatchObject({ does: 'digs' })
  expect(await one.session.request('person desk', { from: '/desk', component: '/', action: 'keep', with: { as, means: 'While one digs.' } })).toMatchObject({ done: true })
  return one
}

test('kept while one digs and one drives, and started from what was kept, every variable equals a session that went on', async () => {
  const one = await keptHalfWay('agent/desk/half way'), other = await begin('agent/desk/half way')
  // What is kept under an agent's name does not say who drove (forms 7): they take it again before time passes.
  await other.take('loader'); await other.take('truck')
  for (const seconds of [0.1, 7.3, 30, 200]) {
    await one.pass(seconds); await other.pass(seconds)
    for (const component of ['/loader', '/loader/stone-work', '/truck', '/truck/stone-work', '/heap', '/ground', '/task', '/work']) expect(await other.seen(component)).toEqual(await one.seen(component))
    // the ground too: the same tiles, each the same to the last number
    expect(await other.tiles()).toEqual(await one.tiles())
  }
  expect(Object.keys(await one.tiles()).length).toBeGreaterThan(5)
  // the bucket was filled in both, and what is kept of the ground is small
  expect((await one.seen('/loader')).load).toBeGreaterThan(5)
  const kept = JSON.stringify(await definitions.read('agent/desk/half way'))
  expect(kept.length).toBeLessThan(200_000)
}, 120_000)

test('the standard check of an engine finds nothing: kept while the stone still slides, with nobody at the machines', async () => {
  await keptHalfWay('agent/desk/for the check')
  // Nobody takes a machine in the check: both are braked in the middle of what they did, and the stone comes to rest.
  // What an agent kept is for that agent: the check, which is another, is given it under its own name.
  const kept = await definitions.read('agent/desk/for the check') as Definition
  expect(await checkEngine({ definitions: withOne('agent/one/quarry kept', kept), code, files, scenario: 'agent/one/quarry kept', 'kept at': 1.55, further: 50 })).toEqual([])
}, 120_000)

test('the step of the session changes nothing', async () => {
  const run = async (parts: readonly number[]) => {
    const { take, does, session, seen } = await begin()
    await take('truck'); await take('loader'); await does('truck', 'move the levers', { go: 1, turn: 0.4 }); await does('loader', 'dig')
    for (const part of parts) await session.pass(part)
    return [await seen('/truck'), await seen('/loader'), await seen('/heap'), await seen('/task')]
  }
  expect(await run([20])).toEqual(await run(Array.from({ length: 80 }, () => 0.25)))
})

test('the action of both machines says which lever works what, and how they are seen says nothing of it', async () => {
  for (const [kind, own] of [['wheel-loader', { lift: 'lift', tilt: 'tilt' }], ['tipper-truck', { body: 'lift' }]] as const) {
    const { visuals } = await definitions.read(`quarry/${kind}`) as Definition, { actions } = await definitions.read(`machine/${kind}`) as Definition
    expect(Object.keys(visuals!['3d']!)).not.toContain('hands'); expect(Object.keys(visuals!['3d']!)).not.toContain('action')
    expect(Object.fromEntries(Object.entries(actions!['move the levers']!.with!).map(([name, { lever }]) => [name, lever]))).toMatchObject({ go: 'go', turn: 'turn', brake: 'brake', horn: 'horn', ...own })
  }
})

test('what both machines sound like follows variables they have, and a loader at work tells them with two digits', async () => {
  const machines = await Promise.all(['quarry/wheel-loader', 'quarry/tipper-truck'].map(async name => ({ own: await definitions.read(name) as Definition, base: await definitions.read(name.replace('quarry', 'machine')) as Definition })))
  for (const { own, base } of machines) {
    const { hertz, shows } = own.visuals!.sound! as unknown as { readonly hertz?: unknown; readonly shows: Record<string, string> }
    expect(hertz).toBeUndefined()
    expect(Object.keys(shows)).toEqual(['beat', 'effort', 'rolls', 'slips', 'gravel', 'knock', 'horn', 'back'])
    for (const variable of Object.values(shows)) expect({ ...base.variables, ...own.variables }[variable]?.sort).toBe('number')
  }
  const { seen, take, does, pass } = await begin()
  await take('loader'); await does('loader', 'dig'); await pass(3)
  const now = await seen('/loader')
  expect(now.beat as number).toBeGreaterThan(5)
  for (const variable of ['beat', 'effort', 'slip', 'stirs']) expect(now[variable] as number).toBe(+(now[variable] as number).toFixed(2))
  await does('loader', 'move the levers', { go: -1, horn: 1 }, true); await pass(6)
  expect(await seen('/loader')).toMatchObject({ horn: 1 }); expect((await seen('/loader')).gear as number).toBeLessThan(0)
})

test('the lamps of both machines are of six names, and a seventh is refused by the definition', async () => {
  for (const name of ['quarry/wheel-loader', 'quarry/tipper-truck']) {
    const lamps = (await definitions.read(name) as Definition).variables!.lamps!
    expect(checkData(lamps, ['head', 'brake', 'reverse', 'left', 'right', 'blue']).faults).toBeUndefined()
    expect(checkData(lamps, ['head', 'horn']).faults?.map(({ why }) => why)).toEqual([expect.stringContaining('"horn" is none of "head"')])
  }
})

test.each([['goes to', 'quarry/wheel-loader'], ['came to', 'quarry/stone-work']] as const)('a session that rested with an earlier version of this engine, without "%s" of %s, says so when it is woken, and one of this version goes on', async (LATER, of) => {
  const by = 'person desk', now = (await definitions.read(of))!, names = [...definitions.names('')]
  // The earlier version: its definition has not got the variable, and the engine does not tell it. What a session is of stays as it was.
  const { [LATER]: _, ...variables } = now.variables!, earlier: Definition = { ...now, name: of, variables }
  const without = <T>(gave: T): T => JSON.parse(JSON.stringify(gave, (name, x) => (name === LATER ? undefined : x))) as T
  const before: EngineCode = async read => {
    const engine = await quarry(read)
    return isRefusal(engine) ? engine : { ...engine, compute: async (to, seen) => without(await engine.compute(to, seen)) }
  }
  const all = await Promise.all(names.map(async name => ({ ...(await definitions.read(name))!, name: name.split('#')[0]! })))
  const woken = async (isEarlier: boolean) => {
    const held = definitionsInMemory(all.map(one => (isEarlier && one.name === of ? earlier : one)))
    const first = await startSession({ definitions: held, code: isEarlier ? { ...code, quarry: before } : code, files, name: 'one', by, scenario: 'halden-quarry' })
    if (first.session === undefined) throw new Error(JSON.stringify(first.answer))
    await first.session.request(by, { component: '/desk', action: 'take' })
    await first.session.pass(5)
    await first.session.rest()
    if (isEarlier) await held.write({ ...now, name: of })
    const { answer, session } = await startSession({ definitions: held, code, files, name: 'one', by, scenario: 'session/one' })
    if (session === undefined) throw new Error(JSON.stringify(answer))
    // What the page reads to say it at the top, with the button that starts the scenario again.
    expect((await session.look(by, { from: '/desk', component: '/' }) as { readonly seen: Seen }).seen.session?.['goes on']).toBe(isEarlier ? false : undefined)
    return (answer as { readonly faults?: readonly { readonly component: string; readonly why: string }[] }).faults ?? []
  }
  expect(await woken(false)).toEqual([])
  expect(await woken(true)).toEqual([{ component: '/work', why: expect.stringMatching(/^this engine stands since .*: This session was kept by an earlier version of the quarry engine and cannot go on: start the scenario anew$/) }])
}, 60_000)
