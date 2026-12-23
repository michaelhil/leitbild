// The safety injection pump (src/common): its curve, stages, power, heat, bolts and weights follow from the published duty, and the numbers agree with one another.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), id = 'safety-injection-pump', WATER = 997, G = 9.81
const at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(id, name).value as number
const near = (a: number, b: number, share: number) => expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(share)
/** Pressure it adds, MPa, on the curve through the two published points. */
const rise = (flow: number) => value('shutoff-rise') - (value('shutoff-rise') - value('rise-at-largest')) * (flow / value('largest-flow')) ** 2

test('the curve goes through its rated point, and the highest pressure is that without flow above the one in front', () => {
  near(rise(value('rated-flow')), value('rated-rise'), 0.005)
  near(value('shutoff-rise') + value('suction-pressure'), value('reach'), 0.002)
  expect(value('reach')).toBeLessThan(value('design-pressure') + 0.1)
})
test('it cannot reach the reactor in service, nor when it is started: that is its lesson', () => {
  const order = ['rise-at-largest', 'reach', 'start-pressure', 'reactor-pressure'].map(value)
  expect(order).toEqual([...order].sort((a, b) => a - b))
})
test('stages: each carries a usual share of what its rim speed can give', () => {
  const rim = Math.PI * value('impeller-diameter') / 1000 * value('speed') / 60, share = (mpa: number) => mpa * 1e6 / WATER / G / value('stages') / (rim * rim / G)
  expect(share(value('shutoff-rise'))).toBeWithin(0.55, 0.62)
  expect(share(value('rated-rise'))).toBeWithin(0.4, 0.48)
})
test('power: the motor carries the rated flow, and without flow the pump still takes more than half of it', () => {
  const kw = value('rated-flow') * value('rated-rise') * 1000 / WATER / value('efficiency')
  expect(kw).toBeWithin(0.9 * value('motor-power'), value('motor-power'))
  near(value('power-without-flow'), 0.65 * kw, 0.01)
})
test('heat: the return line keeps it cool, and shut in it boils within a few minutes', () => {
  const warmer = value('power-without-flow') / (value('return-flow') * 4.18)
  expect(value('tank-temperature') + warmer).toBeLessThan(value('boils-at') - 80)
  const minutes = (value('water-inside') * 4.2 + value('steel-inside') * 0.5) * (value('boils-at') - value('tank-temperature')) / value('power-without-flow') / 60
  expect(minutes).toBeWithin(3, 6)
})
test('the cover bolts carry the design pressure', () => {
  const push = value('design-pressure') * Math.PI / 4 * 0.37 ** 2 * 1000, bolts = at(typeOf(lib, find(lib, id)!, assembly(lib, find(lib, id)!).parts['cover-bolts']!)!, 'count').value as number
  // torque = 0.15 x pull x thread, greased
  const pull = value('bolt-torque') / (0.15 * 0.033) / 1000
  expect(pull / (push / bolts)).toBeWithin(1.3, 1.8)
})
test('weight: the parts add up to the whole, and what is drawn out in one piece to its own', () => {
  const c = find(lib, id)!, kg = Object.fromEntries(Object.entries(assembly(lib, c).parts).map(([name, p]) => { const t = typeOf(lib, c, p)!; return [name, ((at(t, 'mass').value as number) ?? 0) * ((at(t, 'count').value as number) ?? 1)] }))
  near(Object.values(kg).reduce((a, b) => a + b, 0), value('mass'), 0.01)
  near(['outlet-cover', 'inner-casing-lower', 'inner-casing-upper', 'rotor', 'bearing-outer-end'].reduce((a, n) => a + kg[n]!, 0), value('cartridge-mass'), 0.01)
})
