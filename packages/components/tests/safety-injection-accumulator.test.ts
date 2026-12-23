// The safety injection accumulator (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { COMMON, read, resolve } from '../src/index.ts'

const lib = read([COMMON]), id = 'safety-injection-accumulator', value = (name: string) => resolve(lib, id, name).value as number
const near = (a: number, b: number, share: number) => expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(share)
const r = value('inside-diameter') / 2, ball = 2 / 3 * Math.PI * r ** 3, across = Math.PI * r * r, room = value('volume') - value('water-volume')

test('the tank holds what it says, and the water stands where it says', () => {
  near(2 * ball + across * value('straight-length'), value('volume'), 0.003)
  near(r + (value('water-volume') - ball) / across, value('water-level'), 0.005)
  expect(value('water-volume') / value('volume')).toBeCloseTo(2 / 3, 2)
  near(value('inside-diameter') + 2 * value('wall-thickness') / 1000, 10 * 0.3048, 0.002)
})
test('its wall carries the design pressure', () => near(value('design-pressure') * r / (120.7 - 0.6 * value('design-pressure')) * 1000, value('wall-thickness'), 0.02))
test('the nitrogen weighs what its room, pressure and temperature say', () => near(value('gas-pressure') * 1e6 * room / (296.8 * value('temperature')), value('gas-mass'), 0.005))
test('the most water that the gas can push through the line', () => near(Math.PI / 4 * (value('line-bore') / 1000) ** 2 * Math.sqrt(2 * value('water-density') * value('gas-pressure') * 1e6 / value('line-resistance')), value('peak-flow'), 0.01))
test('what holds it back, and what lets it go', () => {
  near(15.5 - value('gas-pressure'), value('check-difference'), 0.002)
  expect(value('gas-pressure')).toBeLessThan(value('design-pressure') + 0.1)
  expect(value('isolation-open-above')).toBeGreaterThan(value('gas-pressure'))      // the valve is open again before the tank could be needed
  expect(value('isolation-stroke')).toBeGreaterThan(value('line-bore'))
})
test('the gas of the event weighs what its room and pressure say', () => { for (const t of [270, 300]) expect(value('event-pressure') * 1e6 * 1800 * 0.0283168 / (296.8 * t)).toBeWithin(value('event-gas') - 5, value('event-gas') + 45) })
