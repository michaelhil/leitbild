// The trip-and-throttle valve (src/common): its trip speeds are shares of the speed of the turbine it guards, and the force at the rim of
// its wheel is the torque on half the wheel.
import { expect, test } from 'bun:test'
import { COMMON, read, resolve } from '../src/index.ts'

const lib = read([COMMON]), id = 'trip-throttle-valve'
const value = (name: string) => resolve(lib, id, name).value as number
const near = (a: number, b: number, share = 0.001) => expect(Math.abs(a / b - 1)).toBeLessThan(share)

test('the trips act at 115 and 125 % of the turbine speed', () => {
  near(value('electric-trip-speed'), 1.15 * value('turbine-speed'))
  near(value('mechanical-trip-speed'), 1.25 * value('turbine-speed'))
  expect(value('electric-trip-speed')).toBeLessThan(value('mechanical-trip-speed'))
})

test('force at the rim and turns of the wheel', () => {
  near(value('wheel-force'), value('wheel-torque') / (value('hand-wheel-diameter') / 2000))
  expect(value('wheel-turns')).toBe(Math.round(value('valve-stroke') / 6.35))   // the screw's pitch, a quarter of an inch, is ours and no fact
})
