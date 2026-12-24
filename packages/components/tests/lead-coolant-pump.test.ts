// The lead pump (src/common): its duty, wheel, torque, flywheel, run-down and weights follow from one another.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf } from '../src/index.ts'

const lib = read([COMMON]), id = 'lead-coolant-pump', G = 9.81, STEEL = 7850
const value = (name: string) => resolve(lib, id, name).value as number
const near = (a: number, b: number, share: number) => expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(share)
const volume = value('flow') / value('lead-density'), turns = value('speed') / 60, metres = value('head-pressure') * 1000 / value('lead-density') / G
const torque = value('shaft-power') * 1000 / (2 * Math.PI * turns)

test('the lead of all eight carries 140 MW from the cold to the hot temperature', () => {
  near(value('flow') * value('pumps') * 0.146 * (value('hot-temperature') - value('lead-temperature')) / 1000, 140, 0.01)
  near(11441 - 1.2795 * value('lead-temperature'), value('lead-density'), 0.001)
})
test('the power at the shaft is flow times pressure through its efficiency, and a mixed-flow wheel fits this duty', () => {
  near(volume * value('head-pressure') / value('efficiency'), value('shaft-power'), 0.01)
  near(value('speed') * Math.sqrt(volume) / metres ** 0.75, value('specific-speed'), 0.01)
  expect(value('specific-speed')).toBeWithin(80, 160)
})
test('its edge runs below the published limit inside a lead pump', () => {
  near(Math.PI * value('wheel-diameter') / 1000 * turns, value('rim-speed'), 0.01)
  expect(value('rim-speed')).toBeLessThan(value('published-rim-speed'))
})
test('the motor carries the pump without flow', () => expect(value('motor-power') * 1000 / (2 * Math.PI * turns)).toBeGreaterThan(torque * value('no-flow-torque')))
test('the flywheel has its inertia, and all that turns gives the time to half speed', () => {
  const r = value('flywheel-diameter') / 2000
  near(STEEL * Math.PI * r ** 4 / 2 * 0.07, value('flywheel-inertia'), 0.02)
  // against a torque that falls with the square of the speed the speed halves after one time constant
  const halves = (inertia: number) => inertia * 2 * Math.PI * turns / torque
  near(halves(value('turning-mass')), value('halving-time'), 0.02)
  // what is left for the shaft, the wheel and the motor's rotor
  expect(value('turning-mass') - value('flywheel-inertia')).toBeWithin(9.5, 11)
})
test('a stopped pump: what the others bring is what the core and the backflow take', () => {
  const others = (value('stopped-core-flow') * value('pumps') + value('stopped-back-flow')) / (value('pumps') - 1)
  expect(others).toBeWithin(105, 107.5)
})
test('the gas presses the head up with far less than it weighs, and the lead stays liquid while it runs off', () => {
  expect((value('gas-pressure') - 0.1013) * 1e6 * Math.PI / 4 * (value('opening') / 1000) ** 2).toBeLessThan(value('lift-mass') * G)
  expect(value('drain-temperature')).toBeWithin(value('freezes-at') + 20, value('lead-temperature'))
})
test('weight: the parts add up to the whole, and to what is lifted out in one piece; the lead carries nearly all of that', () => {
  const c = find(lib, id)!, kg = Object.fromEntries(Object.entries(assembly(lib, c).parts).map(([name, p]) => { const t = typeOf(lib, c, p)!; return [name, ((resolve(lib, t, 'mass').value as number) ?? 0) * ((resolve(lib, t, 'count').value as number) ?? 1)] }))
  const all = Object.values(kg).reduce((a, b) => a + b, 0)
  near(all, value('mass'), 0.005)
  near(all - ['head-bolts', 'head-gasket', 'flywheel', 'flywheel-casing', 'motor', 'motor-rotor'].reduce((a, n) => a + kg[n]!, 0), value('lift-mass'), 0.005)
  expect(value('float-mass')).toBeLessThan(value('lift-mass'))
})
