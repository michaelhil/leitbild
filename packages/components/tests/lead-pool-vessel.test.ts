// The lead-filled reactor vessel (src/common): its heat, its two levels, what runs into the gap and what the heaters do follow from one another.
import { expect, test } from 'bun:test'
import { COMMON, read, resolve } from '../src/index.ts'

const lib = read([COMMON]), id = 'lead-pool-vessel', G = 9.81
const value = (name: string) => resolve(lib, id, name).value as number
const near = (a: number, b: number, share: number) => expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(share)
/** Of lead, kg/m3, at a temperature in kelvin. */
const density = (kelvin: number) => 11441 - 1.2795 * kelvin
const cold = density(value('cold-temperature')), hot = density(value('hot-temperature')), standing = density(value('standing-temperature'))
/** The middle of the fuel and the outlets of the pumps, above the lowest point inside the vessel. */
const FUEL = 1.4, OUTLET = 2.6

test('the lead carries the heat of the core from the cold to the hot temperature', () => near(value('flow') * 0.146 * (value('hot-temperature') - value('cold-temperature')) / 1000, value('heat'), 0.01))
test('the cold lead stands higher by as much as the core takes in pressure', () => {
  near(value('cold-level') - value('hot-level'), value('level-difference'), 0.001)
  const push = G * (cold * (OUTLET - FUEL) + standing * (value('cold-level') - OUTLET) - hot * (value('hot-level') - FUEL)) / 1000
  // the difference is stated in steps of 0.1 m, as the plant states it: 3 cm make 3 kPa
  near(push, value('core-loss'), 0.05)
})
test('what leaks fills the gap as high as the lead then stands inside, and the tubes stay under it', () => {
  const area = value('level-area'), before = (13 * value('hot-level') + (area - 13) * value('cold-level')) / area, inside = area * (before - value('leak-level'))
  // the round bottom of the vessel ends 1.163 m above its lowest point
  const gap = value('gap-bottom') + value('gap-area') * (value('leak-level') - 1.163)
  near(inside, gap, 0.02)
  near(value('leak-level') - value('tube-top'), value('leak-cover'), 0.01)
  expect(value('leak-cover')).toBeGreaterThan(0)
})
test('the gap has the cross-section of the ring between the two vessels', () => { const wide = value('inside-diameter') / 2000 + value('wall') / 1000, far = wide + value('gap') / 1000; near(Math.PI * (far ** 2 - wide ** 2), value('gap-area'), 0.005); near((far + 0.03) * 2000, value('guard-diameter'), 0.001) })
test('the parts of the lead are no more than all of it', () => { expect(value('hot-mass') + value('cold-mass')).toBeLessThan(value('lead-mass')); expect(value('standing-mass')).toBeLessThan(value('cold-mass')) })
test('the alarms for the gas lie round its pressure, and the reactor goes off last', () => { const [low, usual, high, trip] = ['gas-low', 'gas-pressure', 'gas-high', 'gas-trip'].map(value) as [number, number, number, number]; expect(low < usual && usual < high && high < trip).toBe(true); expect(low).toBeGreaterThan(0.1013) })
test('the heaters: current, order of their temperatures, and lead pressing harder on the well than the helium in it', () => {
  near(Math.sqrt(3) * 690 * value('heater-current') / 1000, value('heater-power'), 0.01)
  const order = ['freezes-at', 'cold-alarm', 'heater-on', 'heater-off', 'heater-block', 'cartridge-temperature', 'cartridge-trip', 'no-helium-temperature'].map(value)
  expect(order).toEqual([...order].sort((a, b) => a - b))
  near((5.55 * cold * G) / 1e6 + value('gas-pressure'), value('lead-at-foot'), 0.03)
  expect(value('helium-pressure')).toBeWithin(value('gas-pressure'), value('lead-at-foot'))
})
test('the crane reaches high enough for the cartridge', () => expect(value('hook-height')).toBeGreaterThan(value('hook-needed')))
