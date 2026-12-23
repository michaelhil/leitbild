// The pressurizer's relief valve with its block valve (src/common): bore, piston, lift and chamber follow from the flow and from one published valve, and
// the numbers agree with one another.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), id = 'pressurizer-relief-valve'
const at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(id, name).value as number
const near = (a: number, b: number, share: number) => expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(share)
const area = (mm: number) => Math.PI / 4 * (mm / 1000) ** 2
/** The most saturated steam that gets through a square metre, kg/s: Napier's law with the correction above 1,500 psi, in the units it is published in. */
const most = (mpa: number) => { const psi = mpa * 1e6 / 6894.757; return 51.5 * psi * (0.1906 * psi - 1000) / (0.2292 * psi - 1061) * 0.45359237 / 3600 / 6.4516e-4 }

test('the bore lets the plant\'s flow through at the pressure at which it opens', () => {
  near(value('flow-coefficient') * most(value('opening-pressure')) * area(value('bore')), value('rated-flow'), 0.005)
})
test('piston, lift and chamber', () => {
  near(1 - area(value('bore')) / area(value('piston-diameter')), value('balance'), 0.005)
  near((value('chamber-shut') - value('chamber-open')) / area(value('piston-diameter')), value('lift'), 0.01)
  expect(Math.PI * value('bore') * value('lift')).toBeGreaterThan(1.2 * Math.PI / 4 * value('bore') ** 2)      // the gap round the disc is wider than the bore
  expect(value('pilot-stroke')).toBeGreaterThan(value('lift'))                                                 // the pilot stays clear of the disc that follows it
  expect(value('feed-hole') ** 2 + value('ring-leak') ** 2).toBeLessThan(0.25 * value('pilot-hole') ** 2)      // the chamber empties faster than it fills
})
test('it opens above the pressure in service, shuts above it too, and all of it lies under the design pressure', () => {
  const order = ['injection-pressure', 'trip-pressure', 'normal-pressure', 'reseat-pressure', 'opening-pressure'].map(value)
  expect(order).toEqual([...order].sort((a, b) => a - b))
  expect(value('opening-pressure')).toBeLessThan(value('design-pressure') + 0.1)
})
test('the block valve: its wedge clears the bore, and its actuator is strong enough', () => {
  expect(value('block-stroke')).toBeGreaterThan(value('block-bore'))
  expect(value('block-bore')).toBeGreaterThan(value('bore'))
  expect(value('block-thrust')).toBeLessThan(value('block-thrust-limit'))
})
test('weight: the parts add up to the whole', () => {
  const c = find(lib, id)!, kg = Object.values(assembly(lib, c).parts).map(p => typeOf(lib, c, p)!).reduce((sum, t) => sum + (at(t, 'mass').value as number) * ((at(t, 'count').value as number) ?? 1), 0)
  near(kg, value('mass'), 0.005)
})
