// The charging tower (src/common): numbers that say the same thing twice agree, and the plug reaches a ferry that lies at the fenders.
import { expect, test } from 'bun:test'
import { COMMON, read, resolve } from '../src/index.ts'

const lib = read([COMMON]), value = (name: string) => resolve(lib, 'charging-tower', name).value as number

test('the arm comes from behind the gate to its full reach, and that is inside the ship\'s side', () => {
  expect(value('plug-rest') + value('arm-reach')).toBeCloseTo(value('arm-stroke'), 6)
  expect(value('arm-reach')).toBeGreaterThan(value('fender-gap')); expect(value('arm-reach') - value('fender-gap')).toBeLessThan(1)
  // the arm slides out in two lengths because one would not go into the house
  expect(value('arm-stroke')).toBeLessThan(value('depth')); expect(2 * value('arm-stroke')).toBeGreaterThan(value('depth'))
})
test('the opening lets the plug through over its whole way up and down', () => {
  expect(value('opening-height')).toBeGreaterThan(value('travel-up') + 0.5); expect(value('arm-height') + value('travel-up') / 2).toBeLessThan(value('height')); expect(value('arm-height')).toBeGreaterThan(value('travel-up') / 2)
})
test('power, voltage, current and energy are those of three phases and one call', () => {
  const watts = (volts: number, amps: number) => Math.sqrt(3) * volts * amps, kV = 1000 * value('rated-voltage')
  expect(Math.abs(watts(kV, value('current')) / (1e6 * value('power')) - 1)).toBeLessThan(0.005); expect(Math.abs(watts(kV, value('rated-current')) / (1e6 * value('greatest-power')) - 1)).toBeLessThan(0.03)
  expect(value('current')).toBeLessThan(value('rated-current')); expect(1000 * value('power') * 10 / 60).toBeCloseTo(value('energy'), 6)
})
