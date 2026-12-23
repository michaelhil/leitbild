// The steam generator (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), id = 'recirculating-steam-generator'
const at = (ref: string | Comp, name: string) => resolve(lib, ref, name).value, value = (name: string) => at(id, name) as number
const c = find(lib, id)!, parts = Object.entries(assembly(lib, c).parts).map(([name, p]) => [name, typeOf(lib, c, p)!] as const)
const near = (is: number, says: number, share: number) => expect(Math.abs(is / says - 1)).toBeLessThan(share)

// tubes: metres
const outside = value('tube-diameter') / 1000, inside = outside - 2 * value('tube-wall') / 1000, tubes = value('tube-count')
/** Tube ends stand in the tube sheet, half a metre thick, on both sides. */
const whole = value('tube-length') + 2 * .54

test('the tubes have the surface, the room and the weight they are said to have', () => {
  near(tubes * Math.PI * outside * value('tube-length'), value('tube-surface'), .002)
  // tubes and the half ball below them, 1.6 m inside
  near(tubes * Math.PI / 4 * inside ** 2 * whole + 2 / 3 * Math.PI * 1.6 ** 3, value('coolant-volume'), .012)
  near(tubes * Math.PI / 4 * (outside ** 2 - inside ** 2) * whole * 8190, at(parts.find(([n]) => n === 'tube-bundle')![1], 'mass') as number, .01)
  // twice as many legs as tubes, each in its square, fit into the lower shell: a circle of 1.5 m
  expect(2 * tubes * (value('tube-pitch') / 1000) ** 2).toBeLessThan(Math.PI * 1.562 ** 2)
})

test('the heat that leaves with the steam is the heat the reactor water gives, and the tubes can pass it', () => {
  // IAPWS-IF97, kJ/kg: steam and feedwater at 6.9 MPa, the reactor's water at 15.5 MPa and the stated temperatures
  const steam = 2773.9, feed = 977.2, hot = 1497.2, cold = 1294.0, boils = 558.01
  near(value('steam-flow') * (steam - feed) / 1000, value('heat'), .002)
  near(value('coolant-flow') * (hot - cold) / 1000, value('heat'), .015)
  const a = value('coolant-in') - boils, b = value('coolant-out') - boils, mean = (a - b) / Math.log(a / b)
  near(value('heat') * 1e6 / value('tube-surface') / mean, value('heat-transfer'), .01)
  // as published: 31.33 to 31.83 million pounds an hour, 2,961 million Btu an hour, 3.76 to 3.78 million pounds of steam
  const lb = .45359237 / 3600; expect(31.58e6 * lb).toBeWithin(3940, 4020); near(2961e6 * 1055.056 / 3600 / 1e6, 868, .002); near(3.77e6 * lb, value('steam-flow'), .002)
})

test('the levels stand in the right order, and at the heights they are said to have', () => {
  const height = (percent: number) => value('narrow-range-bottom') + value('narrow-range-span') * percent / 100
  near(height(value('level')), 37 * .3048, .002); near(value('narrow-range-span'), 12 * .3048, .002)
  const order = [value('bundle-height'), height(0), height(value('level-trip')), height(value('level')), height(value('level-high')), height(100)]
  expect(order).toEqual([...order].sort((a, b) => a - b))
  expect(height(0) / height(100)).toBeCloseTo(.72, 2); expect(height(0) - value('bundle-height')).toBeCloseTo(.5, 1)
})

test('the pressures come in the right order, gauge and absolute say the same', () => {
  const order = ['steam-pressure', 'steam-pressure-no-load', 'relief-opens', 'safety-opens', 'coolant-pressure'].map(value)
  expect(order).toEqual([...order].sort((a, b) => a - b))
  expect(value('design-pressure') + .101).toBeCloseTo(value('safety-opens'), 2)
  for (const [psi, name] of [[1185, 'design-pressure'], [2485, 'design-pressure-coolant']] as const) expect(psi * 6.894757e-3).toBeCloseTo(value(name), 1)
})

test('the water fits: more of it without load, for want of bubbles, and never more than there is room', () => {
  // cubic feet in the safety report [2], and water at 6.9 and 7.6 MPa
  near(2101 * .0283168 * .7415, value('water-mass'), .03); near(3524 * .0283168 * .7291, value('water-mass-no-load'), .01)
  expect(value('water-mass-no-load') / .7291).toBeLessThan(value('steam-room'))
})

test('a broken tube and the studs of a manway: as the published figures, in other units', () => {
  near(637 * 3.785411784e-3 / 60 * 720, value('tube-break-flow'), .01); near(48750 * 4.4482216 / 1000, value('manway-stud-tension'), .002)
  const push = value('design-pressure-coolant') * 1000 * Math.PI / 4 * .46 ** 2 / (at(parts.find(([n]) => n === 'hot-manway-studs')![1], 'count') as number)
  near(push, 142, .01); expect(value('manway-stud-tension') / push).toBeGreaterThan(1.4)
})

test('the parts add up to the whole as stated', () => {
  const kg = parts.reduce((sum, [, t]) => sum + ((at(t, 'mass') as number | undefined) ?? 0) * ((at(t, 'count') as number | undefined) ?? 1), 0)
  expect(kg / 1000).toBeCloseTo(275, 0); near(kg / 1000, value('mass'), .03)
})
