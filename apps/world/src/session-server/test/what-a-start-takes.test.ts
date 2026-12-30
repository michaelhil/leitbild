// What a start is taken to need of the server's memory: learned from the start before it, and read from the definitions until then.
import { expect, test } from 'bun:test'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { EngineForm } from '@leitbild/scenario'
import { definitionsOnDisk } from '../../scenarios/store.ts'
import { insideOf } from '../can-run.ts'
import { definitionsBeside, engineCodeIn } from '../engine-code.ts'
import { SERVER_LIMITS } from '../limits.ts'
import { onFiles } from '../on-files.ts'
import { ownProgramsIn } from '../own-programs.ts'
import scenariosTake from '../scenarios-take.json'
import { carefulFigure, whatStartsTake } from '../what-a-start-takes.ts'
import { REAL, temporary } from './room.ts'

test('until a scenario was started its figure is read from what is in it: small ones are small, and what reads the roads of a town or holds four units is not', async () => {
  const place = await temporary(), engines = join(REAL, 'engines')
  const work = onFiles({ folders: [engines], has: 1, held: 1, letGo: 1, tell: () => {} }), code = await engineCodeIn(engines, SERVER_LIMITS, () => {}, work, ownProgramsIn(SERVER_LIMITS, () => 0))
  const inside = insideOf(await definitionsOnDisk(place.folder, definitionsBeside(REAL, code))), figure = carefulFigure(inside, code, SERVER_LIMITS.startCounts)
  const mb = async (scenario: string): Promise<number> => await figure(scenario) / 1e6
  expect((await inside('horten-moss-ferry')).components).toBeGreaterThan(5)
  for (const small of ['horten-moss-ferry', 'halden-quarry', 'two-trains-one-track', 'fire-desk']) expect([small, await mb(small) < 120]).toEqual([small, true])
  expect(await mb('lfr-01')).toBeGreaterThan(200)
  // The most one with a town's roads was seen to take is 725, and a server with nothing on it, at 140, starts it; a second one beside it does not fit.
  for (const town of ['halden-emergency', 'ports-emergency']) { expect(await mb(town)).toBeGreaterThan(725); expect(140 + await mb(town)).toBeLessThan(SERVER_LIMITS.memory / 1e6) }
  // Beside another of the same scenario the roads are there already, and what any start brings; what no engine holds for all sessions counts.
  const again = async (scenario: string): Promise<number> => await figure(scenario, true) / 1e6
  expect(await mb('halden-emergency') - await again('halden-emergency')).toBeGreaterThanOrEqual(500)
  expect(await mb('halden-normal-operation') - await again('halden-normal-operation')).toBeCloseTo(100)
  // The least one takes, as a small one does.
  for (const small of ['fire-desk', 'two-trains-one-track']) expect([small, await again(small)]).toEqual([small, 100])
  // Beside one like it, which stands at 840, there is no room for it.
  expect(await mb('halden-normal-operation')).toBeGreaterThan(400)
  work.end()
  await place.clean()
})

test('each code counts once, and one of which nothing is there counts as one that works here', async () => {
  const engine = (form: EngineForm): EngineForm => form, list = { file: 'a/list.json', checksum: '', list: true } as const
  const inside = async () => ({ components: 7, engines: [engine({ code: 'map', files: [list] }), engine({ code: 'map', files: [{ ...list, file: 'b/list.json' }] }), engine({ code: 'log', files: [{ file: 'c.json', checksum: '' }] }), engine({ code: 'gone' })] })
  expect(await carefulFigure(inside, {}, { any: 1000, component: 1, worker: 100_000, listed: 10_000 })('it')).toBe(11_007)
})

test('the highest that was read counts, not before some seconds, and only of a session that nobody is beside', async () => {
  let now = 0, used = 100
  const takes = whatStartsTake({ careful: async () => 7, memory: async () => used, now: () => now }), read = (held: string[], seconds: number, is: number) => { now += seconds, used = is; return takes.read(held) }
  takes.watch('a', 'large', 100); takes.hasBegun('a')
  await read(['a'], 2, 900); await read(['a'], 2, 700)
  expect(await takes.of('large')).toBe(7)
  await read(['a'], 7, 700)
  expect(await takes.of('large')).toBe(800)
  await read(['a'], 60, 950)
  expect(await takes.of('large')).toBe(850)
  // Where one reading takes long the next is left out.
  const slow = { asked: 0, tells: (_: number): void => {} }, waits = whatStartsTake({ careful: async () => 7, memory: () => { slow.asked += 1; return new Promise<number>(tell => { slow.tells = tell }) }, now: () => now })
  waits.watch('a', 'slow', 0); waits.hasBegun('a')
  now += 11
  const first = waits.read(['a'])
  now += 5
  await waits.read(['a'])
  expect(slow.asked).toBe(1)
  slow.tells(300); await first
  expect(await waits.of('slow')).toBe(300)
  // Another beside it: nothing is learned any more, also when that one is gone.
  await read(['a', 'b'], 2, 2000); await read(['a'], 2, 2000)
  expect(await takes.of('large')).toBe(850)
  // What a later start takes less does not make it less.
  takes.watch('c', 'large', 100); takes.hasBegun('c'); await read(['c'], 11, 200)
  expect([await takes.of('large'), await takes.of('small')]).toEqual([850, 7])
})

test('beside one of the same scenario it takes less, for part of it is there already; never less than half of what the first one took of its own', async () => {
  let now = 0
  const takes = whatStartsTake({ careful: async (name, isThere) => ({ town: isThere ? 200 : 700, plant: 700, grid: 300 })[name]!, memory: async () => 900, now: () => now })
  for (const name of ['town', 'plant', 'grid']) { takes.watch('a', name, 0); takes.hasBegun('a'); now += 11; await takes.read(['a']) }
  expect(await Promise.all([takes.of('town'), takes.of('town', true), takes.of('plant'), takes.of('plant', true), takes.of('grid', true)])).toEqual([900, 200, 900, 700, 450])
})

test('while it starts it is read at every tick, for its highest may last a moment only; nothing counts before it is there', async () => {
  let now = 0, used = 100
  const takes = whatStartsTake({ careful: async () => 7, memory: async () => used, now: () => now }), read = (seconds: number, is: number) => { now += seconds, used = is; return takes.read(['a']) }
  takes.watch('a', 'town', 100)
  await read(0.1, 500); await read(0.1, 900); await read(0.1, 400)
  // A start that takes long is still no session.
  await read(12, 450)
  expect(await takes.of('town')).toBe(7)
  takes.hasBegun('b'); await read(12, 450)
  expect(await takes.of('town')).toBe(7)
  takes.hasBegun('a')
  // From now on once in a second: this one comes too soon and is not read.
  await read(0.1, 5000); await read(11, 450)
  expect(await takes.of('town')).toBe(800)
})

test('a second one of the same scenario counts with what a second one took, once that was learned; and not where others came or went meanwhile', async () => {
  let now = 0, used = 100
  const takes = whatStartsTake({ careful: async () => 7, memory: async () => used, now: () => now }), read = (held: string[], seconds: number, is: number) => { now += seconds, used = is; return takes.read(held) }
  takes.watch('a', 'grid', 100); takes.hasBegun('a')
  await read(['a'], 2, 500); await read(['a'], 9, 500)
  expect(await takes.of('grid', true)).toBe(200)
  takes.watch('b', 'grid', 500, ['a']); takes.hasBegun('b')
  await read(['b', 'a'], 2, 750); await read(['a', 'b'], 9, 700)
  expect([await takes.of('grid', true), await takes.of('grid')]).toEqual([250, 400])
  takes.watch('c', 'grid', 700, ['a', 'b']); takes.hasBegun('c')
  await read(['a', 'b', 'c', 'd'], 2, 2000); await read(['a', 'b', 'c'], 9, 2000)
  expect(await takes.of('grid', true)).toBe(250)
})

test('a scenario that was measured counts at least with that, also right after the server began, and one like it beside it too', async () => {
  let now = 0, used = 0
  const takes = whatStartsTake({ measured: { town: 580 }, careful: async (_, isThere) => (isThere ? 100 : 800), memory: async () => used, now: () => now })
  expect(await Promise.all([takes.of('town'), takes.of('town#3'), takes.of('town', true), takes.of('other'), takes.of('toString')])).toEqual([580, 580, 580, 800, 800])
  const learn = async (is: number): Promise<number> => { takes.watch('a', 'town', 0); takes.hasBegun('a'); now += 11, used = is; await takes.read(['a']); return takes.of('town') }
  expect([await learn(300), await learn(900)]).toEqual([580, 900])
  expect(['town', 'other', 'toString'].map(name => takes.highest(name))).toEqual([900, 0, 0])
})

test('every scenario that comes with the server was measured, and its file names no other: tools/write-scenarios-take.ts writes it', async () => {
  const all = (await readdir(join(REAL, 'scenarios'))).filter(name => name.endsWith('.json')).map(name => name.slice(0, -5))
  expect(Object.keys(SERVER_LIMITS.measured).sort()).toEqual(all.sort())
  for (const [name, bytes] of Object.entries(SERVER_LIMITS.measured)) expect([name, bytes > 1e6 && bytes < SERVER_LIMITS.memory]).toEqual([name, true])
  // A company may stand in the file only where the server with it stayed under the limit.
  for (const { scenarios, reached } of scenariosTake.together as { scenarios: string[]; reached: number }[]) expect([scenarios, scenarios.every(name => all.includes(name)), reached * 1e6 < SERVER_LIMITS.memory]).toEqual([scenarios, true, true])
})

test('beside each other they count with no less than the server was read to reach with them, in MB', () => {
  const read: readonly (readonly [readonly string[], number])[] = [[['halden-emergency', 'ports-emergency'], 1107], [['nordland-corridor-security', 'nordland-corridor-security'], 1053], [['nordland-corridor-security', 'nordic-frequency-event'], 1003]]
  for (const [scenarios, reached] of read) expect([scenarios, scenarios.reduce((sum, name) => sum + SERVER_LIMITS.measured[name]!, SERVER_LIMITS.empty) >= reached * 1e6]).toEqual([scenarios, true])
})

test('with the figures of this server two grids run beside each other and an emergency beside another, and of the three largest only one', () => {
  const isRoom = (...scenarios: readonly string[]): boolean => scenarios.reduce((sum, name) => sum + SERVER_LIMITS.measured[name]!, SERVER_LIMITS.empty) < SERVER_LIMITS.memory
  const large = ['halden-emergency', 'halden-normal-operation', 'halden-offsite-power-restoration']
  expect([isRoom('nordland-corridor-security', 'nordland-corridor-security'), isRoom('nordland-corridor-security', 'nordic-frequency-event'), isRoom('halden-emergency', 'ports-emergency')]).toEqual([true, true, true])
  for (const one of large) for (const other of large) expect([one, other, isRoom(one, other)]).toEqual([one, other, false])
})

test('no scenario tells anybody to start a copy that the server has no room for beside it', async () => {
  for (const [name, bytes] of Object.entries(SERVER_LIMITS.measured)) {
    if (SERVER_LIMITS.empty + 2 * bytes < SERVER_LIMITS.memory) continue
    expect([name, (await Bun.file(join(REAL, 'scenarios', `${name}.json`)).text()).match(/\b(start|make|take)s? a copy\b[^.]*/i)?.[0]]).toEqual([name, undefined])
  }
})
