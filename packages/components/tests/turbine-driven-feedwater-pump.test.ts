// The turbine-driven feedwater pump (src/common): head, power, impellers, wheel and trips agree with one another, and with the trip valve of this library.
import { expect, test } from 'bun:test'
import { COMMON, read, resolve } from '../src/index.ts'

const lib = read([COMMON]), id = 'turbine-driven-feedwater-pump'
const value = (name: string, of = id) => resolve(lib, of, name).value as number
const near = (a: number, b: number, share: number) => expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(share)
const turning = value('rated-speed') * Math.PI / 30, water = 998

test('the power at the shaft goes into the water with the efficiency such pumps have', () => {
  const inWater = value('rated-flow') / water * value('rated-head') * 1000      // kW
  expect(inWater / value('rated-power')).toBeGreaterThan(0.6); expect(inWater / value('rated-power')).toBeLessThan(0.75)
})
test('each impeller gives what its rim speed can give', () => {
  const rim = turning * value('impeller-diameter') / 2000, each = (mpa: number) => mpa * 1e6 / water / value('stages') / rim ** 2
  expect(each(value('rated-head'))).toBeGreaterThan(0.4); expect(each(value('rated-head'))).toBeLessThan(0.5)
  expect(each(value('shutoff-head'))).toBeGreaterThan(0.55); expect(each(value('shutoff-head'))).toBeLessThan(0.65)
})
test('the water kept ready lasts as long as stated', () => near(value('tank-water') * water / value('rated-flow') / 3600, value('tank-lasts'), 0.02))
test('the speeds stand in order, and the trips are those of the trip valve in front of it', () => {
  const order = ['idle-speed', 'rated-speed', 'electric-trip-speed', 'mechanical-trip-speed'].map(x => value(x))
  expect(order).toEqual([...order].sort((a, b) => a - b))
  near(value('electric-trip-speed') / value('rated-speed'), 1.15, 0.001); near(value('mechanical-trip-speed') / value('rated-speed'), 1.25, 0.001)
  const valve = 'trip-throttle-valve'
  expect([value('turbine-speed', valve), value('electric-trip-speed', valve), value('mechanical-trip-speed', valve), value('valve-stroke', valve)]).toEqual([value('rated-speed'), value('electric-trip-speed'), value('mechanical-trip-speed'), value('trip-valve-stroke')])
})
test('it pushes water into the generators at the pressure of their steam, and by hand it is held above them', () => {
  expect(value('rated-head')).toBeGreaterThan(value('steam-pressure')); expect(value('full-power-down-to')).toBeLessThan(value('steam-pressure'))
  const above = value('example-discharge') - value('example-pressure'), { allowed } = resolve(lib, id, 'above-generator') as unknown as { allowed: [number, number] }
  if (allowed) { expect(above).toBeGreaterThan(allowed[0]); expect(above).toBeLessThan(allowed[1]) } else { expect(above).toBeGreaterThan(value('above-generator')); expect(above).toBeLessThan(2 * value('above-generator')) }
})
