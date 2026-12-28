// The engine's face, tried by a tiny engine alone: its code is called with a made-up read, and no session runs.
import { expect, test } from 'bun:test'
import { type Computed, type Engine, type Read, isRefusal, readOf } from '../src/index.ts'
import { STEP, pwr } from './plant.ts'

const pump = (flow: number, running = true) => ({ of: 'pwr/pump#1', parameters: { capacity: 40 }, variables: { running, flow } })
const unit = (leftOver = 0, loops = 2) => ({ of: 'pwr/unit#1', parameters: { loops }, variables: { 'left over': leftOver } })
const read = (flow: number, more: { running?: boolean; leftOver?: number; loops?: number; computedTo?: number } = {}): Read =>
  readOf('/unit', { '/unit': unit(more.leftOver, more.loops), '/unit/rcp-a': pump(flow, more.running),
    '/unit/bus': { of: 'pwr/bus#1', variables: { powered: true } } }, { computedTo: more.computedTo ?? 0 })
const started = async (on: Read): Promise<Engine> => {
  const engine = await pwr(on)
  if (isRefusal(engine)) throw new Error(engine.why)
  return engine
}

test('the made-up read gives what it was given, and the engine moves all but itself', () => {
  const made = read(0)
  expect(made.moves).toEqual(['/unit/rcp-a', '/unit/bus'])
  expect(made.component('/unit/rcp-a')).toEqual({ of: 'pwr/pump#1', ofs: ['pwr/pump'], properties: {}, parameters: { capacity: 40 },
    variables: { running: true, flow: 0 }, sorts: {}, connected: [], contains: [], actions: [] })
  expect(made.component('/elsewhere')).toBeUndefined()
  expect(made.requested).toEqual([])
})

test('it computes up to a time, in inner steps of its own, and carries what is left over as a variable', async () => {
  const engine = await started(read(0)), gave = await engine.compute(1, read(0)) as Computed
  expect(gave.variables?.['/unit/rcp-a']).toEqual({ flow: 8 })
  expect(gave.variables?.['/unit']?.['left over']).toBeCloseTo(1 - 2 * STEP)
  expect(gave.variables?.['/unit/bus']).toBeUndefined()
})

test('computed in one call or in three, it gives the same', async () => {
  const engine = await started(read(0))
  let flow = 0, leftOver = 0
  for (const to of [0.5, 1.3, 2]) {
    const on = read(flow, { leftOver, computedTo: to === 0.5 ? 0 : to === 1.3 ? 0.5 : 1.3 }), gave = await engine.compute(to, on) as Computed
    flow = (gave.variables?.['/unit/rcp-a']?.flow as number | undefined) ?? flow
    leftOver = gave.variables?.['/unit']?.['left over'] as number
  }
  const atOnce = await engine.compute(2, read(0)) as Computed
  expect(flow).toBeCloseTo(atOnce.variables?.['/unit/rcp-a']?.flow as number)
  expect(leftOver).toBeCloseTo(atOnce.variables?.['/unit']?.['left over'] as number)
})

test('with no time passed it changes nothing', async () => {
  const on = read(12, { computedTo: 7, leftOver: 0.1 }), gave = await (await started(on)).compute(7, on) as Computed
  expect(gave.variables).toEqual({ '/unit': { 'left over': 0.1 } })
})

test('asked at once, it may refuse a change it cannot go on with, and says what can be done instead', async () => {
  const on = read(0, { loops: 4 })
  expect(await (await started(on)).compute(0, on)).toEqual({ done: false, why: 'it has pipes for three loops', instead: 'Send 1, 2 or 3.' })
})

test('it carries out an action of a component it moves, and is told the role, not the agent', async () => {
  const on = read(20), engine = await started(on)
  expect(await engine.carryOut!({ component: '/unit/rcp-a', action: 'stop', with: {}, from: '/instructor' }, on)).toEqual({ done: true,
    variables: { '/unit/rcp-a': { running: false } } })
})

test('it may refuse an action', async () => {
  const on = read(20), gave = await (await started(on)).carryOut!({ component: '/unit/rcp-a', action: 'drive', with: { turns: 1400 } }, on)
  expect(gave).toEqual({ done: false, why: 'its motor turns at most 1200 times a minute', instead: 'Send 1200 or less.' })
})

test('an action may only tell: its answer carries data, and no variables', async () => {
  const on = read(20)
  expect(await (await started(on)).carryOut!({ component: '/unit', action: 'sum', with: {} }, on)).toEqual({ done: true,
    told: 'What its pumps move together.', tells: { sum: 20, pumps: 1 } })
})

test('it reads the files its definition names, and no others', async () => {
  const made = readOf('/unit', {}, { files: { 'tables.bin': new Uint8Array([7, 9]) } })
  expect([...await made.file('tables.bin')]).toEqual([7, 9])
  expect(made.file('other.bin')).rejects.toThrow('its definition names no file "other.bin"')
})

test('of a file it reads a part: from one byte up to and without another, and none that is not in it', async () => {
  const { file } = readOf('/unit', {}, { files: { a: new Uint8Array([7, 9, 11]) } })
  expect([[...await file('a', 1)], [...await file('a', 0, 2)], [...await file('a', 3)]]).toEqual([[9, 11], [7, 9], []])
  for (const [first, end] of [[0, 4], [4, undefined], [2, 1], [-1, 2], [0.5, 2]] as const) await expect(file('a', first, end)).rejects.toThrow('has 3 bytes, and none from')
})

test('it may refuse what it is started on', async () => {
  expect(await pwr(read(0, { leftOver: -1 }))).toEqual({ done: false, why: 'it was kept with less than no time left over' })
})
