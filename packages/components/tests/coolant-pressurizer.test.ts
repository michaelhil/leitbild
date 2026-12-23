// The pressurizer (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), id = 'coolant-pressurizer'
const at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(id, name).value as number
const c = find(lib, id)!, parts = Object.entries(assembly(lib, c).parts).map(([name, p]) => [name, typeOf(lib, c, p)!] as const)

const r = value('inside-diameter') / 2, straight = value('cylinder-length'), balls = 4 / 3 * Math.PI * r ** 3
/** Share of the room inside below a height above the lower end of the straight part, %. */
const filled = (h: number) => (balls / 2 + Math.PI * r * r * h) / value('volume') * 100

test('the vessel holds what it says, and stands as full as it says', () => {
  expect(balls + Math.PI * r * r * straight).toBeCloseTo(value('volume'), 1)
  expect(filled(value('level-height'))).toBeCloseTo(value('level'), 0)
  expect(value('level-height') / straight * 100).toBeCloseTo(56, 0)
  // between its two heads there is room for wall, nozzles and skirt, and no more
  const rest = value('height') - straight - 2 * r - 2 * .07
  expect(rest).toBeGreaterThan(.6); expect(rest).toBeLessThan(1.6)
})

test('heaters, spray and valves agree with themselves', () => {
  expect(Math.abs(value('heater-count') * value('heater-power') / 1000 - value('heaters-proportional') - value('heaters-backup'))).toBeLessThan(.02)
  expect((at(at0('heaters'), 'count').value as number) + 1).toBe(value('heater-count'))
  // the heat goes through the rod's skin at a rate its boiling water can take: some tens of watts on a square centimetre
  const load = value('heater-power') * 1000 / (Math.PI * value('heater-rod-diameter') / 10 * value('heater-heated-length') * 100)
  expect(load).toBeGreaterThan(20); expect(load).toBeLessThan(50)
  // pounds an hour, as published
  const lb = .45359237 / 3600
  expect(210_000 * lb).toBeCloseTo(value('relief-flow'), 1)
  expect((at(at0('safety-valves'), 'count').value as number) + 1).toBe(3)
  expect(3 * 420_000 * lb).toBeCloseTo(value('safety-flow'), 0)
  // 840 gallons a minute of water at 292 °C and 15.5 MPa, 742 kg/m³
  expect(Math.abs(840 * 3.785411784e-3 / 60 * 742 - value('spray-flow'))).toBeLessThan(1)
  expect(value('design-pressure') * 1.25).toBeCloseTo(value('test-pressure'), 1)
})

test('what acts on the pressure comes in the right order', () => {
  const order = ['injection-starts', 'low-pressure-stop', 'heaters-on-below', 'operating-pressure', 'spray-on-above', 'relief-closes', 'relief-opens', 'high-pressure-stop', 'safety-opens'].map(value)
  expect(order).toEqual([...order].sort((a, b) => a - b))
  // gauge and absolute say the same
  expect(value('design-pressure') + .1013).toBeCloseTo(value('safety-opens'), 1)
  expect(value('level-heaters-off')).toBeLessThan(value('level-zero-power'))
})

test('the studs of the manway hold the design pressure', () => {
  const push = value('design-pressure') * 1000 * Math.PI / 4 * .47 ** 2, each = push / (at(at0('manway-studs'), 'count').value as number)
  expect(value('manway-stud-tension') / each).toBeGreaterThan(1.25)
})

test('the parts add up to the vessel as weighed', () => {
  const vessel = ['vessel', 'skirt', 'surge-screen', 'support-plates', 'heaters', 'heater', 'manway-cover', 'manway-studs', 'spray-head']
  const kg = parts.filter(([name]) => vessel.includes(name)).reduce((sum, [, t]) => sum + (at(t, 'mass').value as number) * (at(t, 'count').value as number ?? 1), 0)
  expect(Math.abs(kg / 1000 - value('mass'))).toBeLessThan(1)
})

function at0(name: string): Comp { return parts.find(([n]) => n === name)![1] }
