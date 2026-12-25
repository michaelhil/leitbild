// The spiral-tube steam generator (src/common): its tubes, heat, lead, argon, limits and weights follow from one another.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf } from '../src/index.ts'

const lib = read([COMMON]), id = 'spiral-tube-steam-generator', G = 9.81, STEEL = 7850, LEAD = 10554, ZERO = 273.15
const value = (name: string) => resolve(lib, id, name).value as number
const near = (a: number, b: number, share: number) => expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(share)
const c = find(lib, id)!, kg = Object.fromEntries(Object.entries(assembly(lib, c).parts).map(([name, p]) => { const t = typeOf(lib, c, p)!; return [name, ((resolve(lib, t, 'mass').value as number) ?? 0) * ((resolve(lib, t, 'count').value as number) ?? 1)] }))
const outside = value('tube-outside') / 1000, inside = value('tube-inside') / 1000, step = value('tube-spacing') / 1000, tubes = value('tubes')

test('the heat is the lead\'s flow times its cooling', () => near(value('lead-flow') * 0.146 * (value('lead-in-temperature') - value('lead-out-temperature')) / 1000, value('heat'), 0.01))
test('the surface follows from number, length and thickness of the tubes, and what is left without one group is still enough', () => {
  near(tubes * value('tube-length') * Math.PI * outside, value('area'), 0.005)
  expect(value('group-tubes') * value('feed-pipes')).toBe(tubes)
  near(value('area') * (1 - value('group-tubes') / tubes), value('area-left'), 0.005)
  expect(value('area-left')).toBeGreaterThan(value('clean-area'))
})
test('a spiral of so many turns has the length of a tube, and fits between the hollow middle and the shell', () => {
  const inner = 0.1935, outer = inner + value('spiral-turns') * step
  near(Math.PI * (outer ** 2 - inner ** 2) / step + 0.2, value('tube-length'), 0.01)
  expect(outer + outside / 2).toBeLessThan(value('shell-diameter') / 2000 - 0.03)
  near(tubes * step, value('bundle-height'), 0.001)
  near(value('feed-pipes') * step * 1000, value('hole-step'), 0.001)
})
test('the gap between two tubes is shut when 4 mm have frozen on each', () => near((step - outside) / 2, 0.004, 1e-6))
test('the lead creeps between the tubes', () => near(value('lead-flow') / LEAD / (2 * Math.PI * 0.335 * value('bundle-height') * (step - outside) / step), value('gap-speed'), 0.03))
test('the temperatures stand in the order the lesson needs', () => {
  const order = ['cold-feedwater', 'cold-tube', 'freezes-at', 'tube-urgent', 'tube-alarm', 'lead-action', 'cold-lead-out', 'lead-notice', 'lead-out-temperature', 'lead-in-temperature'].map(value)
  expect(order).toEqual([...order].sort((a, b) => a - b))
  expect(value('feedwater-temperature')).toBeGreaterThan(value('freezes-at'))
  expect(value('least-feed-temperature')).toBeGreaterThan(value('freezes-at'))
  near(value('cold-lead-out') - ZERO, 358, 0.001)
})
test('argon in the tubes stands above the lead at the lowest tube, and a hole would else let lead in', () => {
  near(0.105 + 2.7 * LEAD * G / 1e6, value('lead-pressure'), 0.03)
  expect(value('argon-pressure')).toBeGreaterThan(value('lead-pressure') + 0.05)
  near(Math.sqrt(2 * 2.7 * G) * Math.PI / 4 * 0.0003 ** 2 * LEAD, value('seep-rate'), 0.2)
})
test('each plug is tried with more than will ever push it, and the chambers with more than they hold', () => {
  const push = (mpa: number, bore: number) => mpa * 1000 * Math.PI / 4 * bore ** 2, over = value('argon-pressure') - 0.1
  expect(value('plug-pull')).toBeGreaterThan(push(value('safety-pressure'), inside))
  expect(value('feed-plug-pull')).toBeGreaterThan(push(19, 0.02))   // the feed pumps' 190 bar on a feed pipe as drawn
  expect(value('chamber-tried') - 0.1).toBeGreaterThanOrEqual(1.4 * over)
  near(push(over, 0.25) / G, 2, 0.05)   // tonnes that press the tall chamber up, as its evidence and the job say
})
test('argon that a hole of 0.3 mm loses in an hour', () => {
  const p = value('argon-pressure') * 1e6, r = value('lead-pressure') * 1e6 / p, k = 5 / 3, flux = p * Math.sqrt(2 * k / (k - 1) / (208.1 * value('work-temperature')) * (r ** (2 / k) - r ** ((k + 1) / k)))
  near(0.7 * flux * Math.PI / 4 * 0.0003 ** 2 * 3600, value('argon-used'), 0.1)
})
test('the unit is lighter than the lead it pushes aside', () => {
  const deep = 4.6 - 1.75, ring = (d: number) => Math.PI / 4 * d ** 2   // with the pumps off the lead stands 1.75 m below the top of the lid
  const bundle = tubes * value('tube-length') * ring(outside), shell = (ring(1.05) - ring(1.01)) * deep + ring(1.01) * 0.012 - 0.0064, rest = (ring(0.16) + 8 * ring(0.028)) * (deep - 0.13) + 170 / STEEL
  near((bundle + shell + rest) * 10580, value('lead-aside'), 0.03)
  expect(value('lead-aside')).toBeGreaterThan(value('mass') + 1000)
})
test('weight: the tubes from their size, and the parts add up to the whole', () => {
  near(tubes * value('tube-length') * Math.PI / 4 * (outside ** 2 - inside ** 2) * STEEL, kg['tube-bundle']!, 0.01)
  near(Object.values(kg).reduce((a, b) => a + b, 0), value('mass'), 0.1)
  near(value('below-lid') + 0.9, value('length'), 0.001)
  near((value('below-lid') - 0.4) * 0.0175 * 400, value('grows'), 0.03)
})
