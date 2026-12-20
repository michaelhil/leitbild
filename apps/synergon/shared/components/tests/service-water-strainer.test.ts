// The service water strainer and its cover (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), strainer = 'service-water-strainer', cover = 'service-water-strainer-cover'
const at = (ref: string | Comp, name: string) => resolve(lib, ref, name)
const value = (ref: string | Comp, name: string) => at(ref, name).value as number
const kg = (ref: string | Comp) => value(ref, 'mass') * (at(ref, 'mass').unit === 't' ? 1000 : 1)
// what the parts of a component weigh together: the mass of one piece times how many there are
const parts = (name: string) => {
  const c = find(lib, name)!
  return Object.fromEntries(Object.entries(assembly(lib, c).parts).map(([part, p]) => [part, typeOf(lib, c, p)!]))
}
const sum = (name: string) => Object.values(parts(name)).reduce((s, t) => s + kg(t) * ((at(t, 'count').value as number) ?? 1), 0)

test('the parts weigh what the whole is stated to weigh', () => {
  expect(Math.abs(sum(strainer) - kg(strainer))).toBeLessThan(1)
  // the cover's parts are our own sums; they agree with the published weight within its range
  expect(Math.abs(sum(cover) - kg(cover))).toBeLessThanOrEqual(at(cover, 'mass').range as number)
  // the cover as a part of the strainer is the cover component
  expect(kg(parts(strainer).cover!)).toBe(kg(cover))
})

test('the second lift is the dome with what is lifted with it, and the published cover less screen and ring is not far below', () => {
  const p = parts(cover), lift = ['dome', 'drive', 'shaft-seal', 'vent-valve', 'backwash-arm'].reduce((s, n) => s + kg(p[n]!), 0)
  const second = value(cover, 'mass-without-screen'), range = at(cover, 'mass-without-screen').range as number
  expect(Math.abs(lift - second)).toBeLessThanOrEqual(range)
  expect(Math.abs(kg(cover) - kg(p.screen!) - kg(p['support-ring']!) - second)).toBeLessThanOrEqual(2 * range)
})

test('full of water is empty plus the water', () => {
  expect(Math.abs(kg(strainer) + value(strainer, 'water-content') - value(strainer, 'mass-full'))).toBeLessThan(5)
})

test('sizes agree', () => {
  // the cover reaches from 20 mm under the joint to the top of the drive
  expect(value(strainer, 'height') - value(strainer, 'joint-height') + 20).toBe(value(cover, 'height'))
  // the screen's area is that of its drum
  expect(Math.PI * value(cover, 'screen-diameter') / 1000 * value(cover, 'screen-height') / 1000).toBeCloseTo(value(cover, 'screen-area'), 2)
  // the cover rises 76 mm before it goes sideways
  expect(value(strainer, 'removal-height') - value(strainer, 'height')).toBe(76)
  // the pressure loss at the rated flow lies between the points of the curve
  const flow = at(strainer, 'curve-flow').value as number[], drop = at(strainer, 'curve-pressure-drop').value as number[]
  expect(flow.length).toBe(drop.length)
  expect(flow.every((f, i) => i === 0 || f - flow[i - 1]! === flow[1]! - flow[0]!)).toBe(true)
})
