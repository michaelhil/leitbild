import { expect, test } from 'bun:test'
import { type Data, type Definition, type EngineCode, type Line, type Named, type ReadComponent, readOf } from '@leitbild/scenario'
import { start } from '../test-region.ts'
import { engine as log, MOST_LOOKED_AT } from './engine.ts'
import { HOLDS, type Kept as Read, coursesIn, lengthsOf, readFrom } from './seen.ts'

type Kept = Pick<Line, 'n' | 'time' | 'component'> & { readonly variables: Named<Data> }
/** Runs a log alone, and does with what it gives what the session does: makes the lines, numbers them and cuts them. */
const run = async (to: number, parameters: Named<Data>, components: (time: number) => Named<Partial<ReadComponent>>, stopAt?: number) => {
  let written: Kept[] = [], whole = 0, n = 0
  const readAt = (time: number) => readOf('/log', { ...components(time), '/log': { parameters: { every: 1, back: 3600, ...parameters }, variables: { 'whole from': whole } } }, { moves: [], computedTo: time, written })
  let engine = await log(readAt(0))
  for (let time = 0; time < to; time++) {
    if (time === stopAt) engine = await log(readAt(time))
    if (!('compute' in engine)) throw new Error('it refuses to start')
    const gave = await engine.compute(time + 1, readAt(time))
    if ('done' in gave) throw new Error(gave.why)
    if (gave.cuts !== undefined) written = written.filter(line => line.time >= gave.cuts!)
    written.push(...Object.entries(gave.writes ?? {}).map(([component, variables]) => ({ n: ++n, time, component, variables })))
    whole = (gave.variables?.['/log']?.['whole from'] as number | undefined) ?? whole
  }
  return { written, whole }
}
const unit = (variables: Named<Data>): Named<Partial<ReadComponent>> => ({ '/unit': { variables } })
const times = (written: readonly Kept[], variable: string): number[] => written.filter(line => variable in line.variables).map(line => line.time)

test('a number is written when it differs, at most every so many seconds, and at least every 60; all else when it changes', async () => {
  const { written } = await run(130, { of: ['/unit.runs', '/unit.still', '/unit.on', '/unit.name'], every: 5 }, time => unit({ runs: time, still: 7, on: time < 50, name: '/a' }))
  expect(times(written, 'runs')).toEqual(Array.from({ length: 26 }, (_, i) => 5 * i))
  expect(times(written, 'still')).toEqual([0, 60, 120])
  expect(times(written, 'on')).toEqual([0, 50])
  expect(times(written, 'name')).toEqual([0])
})
test('it writes the variables it names and no other, those of one component in one line', async () => {
  const all = (time: number) => ({ '/unit': { variables: { a: time, b: time, c: time }, contains: ['/unit/pump'] }, '/unit/pump': { variables: { flow: 1, speed: 2 } } })
  expect((await run(1, { of: ['/unit.a', '/unit/pump.flow', '/unit.c'] }, all)).written).toEqual([{ n: 1, time: 0, component: '/unit', variables: { a: 0, c: 0 } }, { n: 2, time: 0, component: '/unit/pump', variables: { flow: 1 } }])
})
test('a component in "of" is written with all its variables, and a scenario with every component in it but the log itself', async () => {
  const all = (time: number) => ({ '/': { contains: ['/unit', '/log'] }, '/unit': { variables: { a: time, b: time }, contains: ['/unit/pump'] }, '/unit/pump': { variables: { flow: 1 } } })
  expect((await run(1, { of: ['/unit/pump', '/unit.a'] }, all)).written).toMatchObject([{ component: '/unit/pump', variables: { flow: 1 } }, { component: '/unit', variables: { a: 0 } }])
  expect((await run(1, { of: ['/'] }, all)).written).toMatchObject([{ component: '/unit', variables: { a: 0, b: 0 } }, { component: '/unit/pump', variables: { flow: 1 } }])
})
test('older lines are cut, and from "whole from" on every variable is in a line, also one that never changes', async () => {
  const { written, whole } = await run(100, { of: ['/unit.runs', '/unit.name'], back: 20 }, time => unit({ runs: time, name: 'stands' }))
  expect(written[0]!.time).toBeGreaterThanOrEqual(79)
  expect(written.find(line => line.n >= whole)!.n).toBe(whole)
  expect(times(written, 'name').length).toBeGreaterThan(0)
})
test('started again on its lines at any time, a log writes exactly what it would have (40)', async () => {
  const parameters = { of: ['/unit.runs', '/unit.still', '/unit.name', '/unit.slow'], every: 3, back: 25 }, components = (time: number) => unit({ runs: Math.floor(time / 2), still: 1, name: time % 7 === 0 ? 'x' : 'y', slow: 'z' })
  const whole = await run(90, parameters, components)
  for (const stopAt of [1, 2, 24, 25, 26, 60, 61, 89]) expect(await run(90, parameters, components, stopAt)).toEqual(whole)
})

test('kept without its lines and started, "whole from" is the number of its first new line as soon as a line is there', async () => {
  const components = (time: number) => ({ ...unit({ runs: time }), '/log': { parameters: { of: ['/unit.runs'], every: 1, back: 3600 }, variables: { 'whole from': 40 } } })
  const engine = await log(readOf('/log', components(60), { moves: [], computedTo: 60, written: [] }))
  if (!('compute' in engine)) throw new Error('it refuses to start')
  const first = await engine.compute(61, readOf('/log', components(60), { moves: [], computedTo: 60, written: [] }))
  // The first computing has no line yet, and says 0: from any line on it is whole. The next one names the line.
  expect(first).toMatchObject({ writes: { '/unit': { runs: 60 } }, variables: { '/log': { 'whole from': 0 } } })
  const line: Line = { n: 1, time: 60, component: '/unit', variables: { runs: 60 } } as Line
  expect(await engine.compute(62, readOf('/log', components(61), { moves: [], computedTo: 61, written: [line] }))).toMatchObject({ variables: { '/log': { 'whole from': 1 } } })
})

const ran = [50, 49.5, 49.52, 49.54, 49.56, 49.58]
const frequencies = (lines: readonly { readonly variables?: unknown }[]): Data[] => lines.map(line => (line.variables as Named<Data>).frequency!)
/** A session in which the frequency falls at 3 and comes back, and a log of it. */
const tripped = async (code: EngineCode = log) => {
  const begun = await start({ grid: { of: 'try/part' }, 'flow log': { of: 'tools/log', parameters: { of: ['grid.frequency'], back: 4 } } }, { code: { log: code } })
  await begun.session.pass(3)
  await begun.act('/grid', 'trip')
  await begun.session.pass(5)
  return begun
}
test('in a session, the lines of a log show how the frequency ran', async () => {
  let held: readonly Line[] = [], all: readonly Line[] = []
  const { at } = await tripped(started => {
    const engine = log(started)
    return 'then' in engine || 'done' in engine ? engine : { ...engine, compute: (to, read) => { held = read.written; all = [...all, ...held.filter(line => !all.includes(line))]; return engine.compute(to, read) } }
  })
  // The engine reads the lines before the last computing: what it wrote then comes after.
  expect(all.map(line => line.time)).toEqual([0, 3, 4, 5, 6])
  expect(frequencies(all)).toEqual(ran.slice(0, 5))
  expect(held.map(line => line.time)).toEqual([3, 4, 5, 6])
  expect(await at('/flow log')).toEqual({ 'whole from': held[0]!.n })
})
test('a look at the log tells how the frequency ran', async () => {
  const told = (await (await tripped()).look('/flow log')).written!
  expect(frequencies(told)).toEqual(ran.slice(1))
  expect(told.every(line => line.component === '/grid')).toBe(true)
})
test('in a session that was set back the log goes on from the last line that counts, with no gap and no line of what is undone (76)', async () => {
  const { act, look, session } = await start({ grid: { of: 'try/part' }, 'flow log': { of: 'tools/log', parameters: { of: ['grid.frequency'], back: 100 } } }, { code: { log } })
  await session.pass(3)
  expect(await session.keepItself(11)).toEqual([])
  const before = (await look('/flow log')).written!
  await act('/grid', 'trip'); await session.pass(30)
  expect(await act('/', 'set', { of: 'session/try-1/time 3' })).toMatchObject({ done: true, now: { session: { time: 3 } } })
  expect((await look('/flow log')).written).toEqual(before)
  await act('/grid', 'trip'); await session.pass(2)
  const counts = (await look('/flow log')).written!.map(line => line.time as number)
  expect(counts.slice(0, before.length)).toEqual(before.map(line => line.time as number))
  expect(Math.max(...counts)).toBeGreaterThan(3)
  expect(Math.max(...counts)).toBeLessThan(5)
})

test('the card of a log draws each number it wrote, and says what is no number', () => {
  const line = (n: number, time: number, component: string, variables: Named<Data>): Line => ({ n, time, component, variables }) as Line
  const lines = [line(1, 0, '/town/pump', { flow: 1, runs: true }), line(2, 5, '/town/pump', { flow: null, still: null }), line(3, 9, '/town/pump', { flow: 3 }), line(4, 9, '/far/pump', { flow: 8 })]
  const definition = { form: 'definition/1', name: 'try/pump', means: 'A pump.', variables: { flow: { is: 0, unit: 'kg/s', means: 'its flow' } } } as Definition
  const found = coursesIn(lines, '/town/log', { all: new Map([['/town/pump', { name: '/town/pump', of: 'try/pump#1', contains: [] }]]), definitions: new Map([['try/pump#1', definition]]) })
  expect(found.courses).toMatchObject([{ name: 'pump: flow', unit: 'kg/s', points: [{ at: 0, is: 1 }, { at: 5, is: null }, { at: 9, is: 3 }] }, { name: '/far/pump: flow', unit: '', points: [{ at: 9, is: 8 }] }])
  expect(found.others).toEqual(['pump: runs', 'pump: still'])
  // No more is offered than the log holds, and a log writes at least as often as its chart takes a number to hold.
  expect([lengthsOf(3600), lengthsOf(1800), lengthsOf(60), lengthsOf(undefined)]).toEqual([[600, 3600], [600], [60], [600, 3600]])
  expect(HOLDS).toBeGreaterThan(60)
})
test('the card reads a log back once, then only what is new, and holds no more than it draws', async () => {
  const { session } = await start({ grid: { of: 'try/part' }, 'flow log': { of: 'tools/log', parameters: { of: ['grid.frequency', 'grid.status'] } } })
  await session.pass(5)
  const asked: (number | undefined)[] = [], looks = (component: string, since?: number) => { asked.push(since); return session.look('ai ada', { from: '/assistant', component, ...(since === undefined ? {} : { since }) }) }
  const on = async (had?: Read): Promise<Read> => { let kept = await readFrom(looks, '/flow log', 600, had); while (!kept!.isWhole) kept = await readFrom(looks, '/flow log', 600, kept); return kept! }
  const first = await on()
  expect(first.lines.length).toBeGreaterThan(0); expect(first.lines.every(({ component }) => component === '/grid')).toBe(true)
  await session.pass(900); asked.length = 0
  const next = await on(first)
  expect(asked).toEqual([first.n]); expect(next.n).toBeGreaterThan(first.n)
  expect(next.lines[0]!.time).toBeGreaterThanOrEqual(next.lines.at(-1)!.time - 600 - HOLDS)
  expect(new Set(next.lines.map(({ n }) => n)).size).toBe(next.lines.length)
  // Refused: what was held stays with whoever holds it.
  expect(await readFrom(async () => ({ done: false, because: 'role', why: 'no', instead: 'no' }), '/flow log', 600, next)).toBeUndefined()
})
test('a log looks at so many components and variables and no more: beyond it is refused in words, and the session goes on', async () => {
  const many = 500, parts = Object.fromEntries(Array.from({ length: many }, (_, i) => [`p${i}`, { of: 'try/part' }]))
  const scenario = { hall: { of: 'try/part', contains: parts }, 'flow log': { of: 'tools/log', parameters: { of: ['hall'], back: 4 } } }
  const { act, at, look, session } = await start(scenario, { code: { log } })
  expect((await look('/')).faults).toBeUndefined()
  const named = (times: number) => act('/flow log', 'set', { parameters: { of: Array.from({ length: times }, () => '/hall') } })
  // Each time a component is named it counts as one and as many as it has variables.
  const each = (many + 1) * (1 + Object.keys(await at('/hall/p0')).length)
  expect(await named(Math.floor(MOST_LOOKED_AT / each) + 1)).toMatchObject({ done: false, why: expect.stringContaining(`more than ${MOST_LOOKED_AT} components and variables`) })
  expect(await named(Math.floor(MOST_LOOKED_AT / each))).toMatchObject({ done: true })
  await session.pass(2)
  expect((await look('/')).faults).toBeUndefined()
  expect((await look('/flow log')).written!.length).toBeGreaterThan(0)
}, 20_000)
