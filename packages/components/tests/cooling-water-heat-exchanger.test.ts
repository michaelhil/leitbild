// The cooling water heat exchanger (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf } from '../src/index.ts'

const lib = read([COMMON]), hx = 'cooling-water-heat-exchanger'
const value = (name: string) => resolve(lib, hx, name).value as number, pair = (name: string) => resolve(lib, hx, name).value as number[]
const parts = Object.fromEntries(Object.entries(assembly(lib, find(lib, hx)!).parts).map(([name, p]) => {
  const t = typeOf(lib, find(lib, hx)!, p)!
  return [name, (resolve(lib, t, 'mass').value as number) * ((resolve(lib, t, 'count').value as number | undefined) ?? 1)]
}))

test('the plates are counted once', () => {
  const c = find(lib, hx)!
  expect(resolve(lib, typeOf(lib, c, assembly(lib, c).parts.plates!)!, 'count').value).toBe(value('plate-count'))
})
test('the weights add up: the frame as published, and the frame with plates and guards', () => {
  const frame = ['fixed-cover', 'movable-cover', 'short-bolts', 'long-bolts', 'carrying-bar', 'guide-bar', 'column'].reduce((s, p) => s + parts[p]!, 0)
  expect(frame).toBeCloseTo(value('mass-frame'), 0)
  expect(Math.abs(frame + parts.plates! + parts['splash-guards']! - value('mass'))).toBeLessThan(1)
})
test('the plugin is 5.1 mm a plate, as published', () => {
  expect(Math.abs(value('plugin-length') - value('plate-count') * 5.1)).toBeLessThan(1)
})
test('in the example both waters carry the same heat, and the heat a degree it asks lies in the stated range', () => {
  const cp = 4180, rho = 1000                                    // J/(kg K), kg/m3 of water
  const [hotIn, hotOut] = pair('temperature-cooling-water'), [coldIn, coldOut] = pair('temperature-service-water')
  const closed = value('cooling-water-flow') / 3600 * rho * cp * (hotIn! - hotOut!), outside = value('service-water-flow') / 3600 * rho * cp * (coldOut! - coldIn!)
  expect(Math.abs(closed / outside - 1)).toBeLessThan(0.01)
  expect(Math.abs(closed / (value('heat-example') * 1e6) - 1)).toBeLessThan(0.01)
  const a = hotIn! - coldOut!, b = hotOut! - coldIn!, mean = (a - b) / Math.log(a / b)
  expect(Math.abs(closed / mean - value('heat-transfer'))).toBeLessThanOrEqual(resolve(lib, hx, 'heat-transfer').range as number)
})
