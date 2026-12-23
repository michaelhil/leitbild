// The feedwater control valve (src/common): its windows let the plant's flow through, the air is stronger than the spring, the spring stronger than what holds
// the stem, and the numbers agree with one another and with the steam generator whose level it holds.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), id = 'feedwater-control-valve'
const at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(id, name).value as number
const near = (a: number, b: number, share: number) => expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(share)

test('the windows let the flow of full power through, with the pressure that is lost in the valve', () => {
  // water of 500 K and 8 MPa: 832 kg/m3; a window counts for about two thirds of its size
  const windows = 4 * value('window-width') / 1000 * value('travel') / 1000 * value('opening-at-power') / 100, share = value('rated-flow') / (windows * Math.sqrt(2 * 832 * value('pressure-drop') * 1e6))
  expect(share).toBeGreaterThan(0.6); expect(share).toBeLessThan(0.7)
  expect(value('pressure-drop')).toBeLessThan(value('pressure-over-steam'))
})
test('air and spring', () => {
  near(value('spring-shut') * 1000 / value('diaphragm-area') / 1e6, value('air-shut'), 0.01)
  near(value('spring-open') * 1000 / value('diaphragm-area') / 1e6, value('air-open'), 0.01)
  expect(value('air-supply')).toBeGreaterThan(1.5 * value('air-open'))
  expect(value('spring-shut')).toBeGreaterThan(2 * 7.9e6 * Math.PI / 4 * 0.0318 ** 2 / 1000)      // the water pushes the stem out
  expect(value('close-time')).toBeLessThan(value('travel-time'))
})
test('level, flow and water are those of the steam generator of this library', () => {
  const other = (name: string) => at('recirculating-steam-generator', name).value as number
  for (const [mine, theirs] of [['level', 'level'], ['level-trip', 'level-trip'], ['level-high', 'level-high'], ['rated-flow', 'steam-flow'], ['water-temperature', 'feedwater-temperature']] as const) expect([mine, value(mine)]).toEqual([mine, other(theirs)])
})
test('weight: the parts add up to the whole', () => {
  const c = find(lib, id)!, kg = Object.values(assembly(lib, c).parts).map(p => typeOf(lib, c, p)!).reduce((sum, t) => sum + (at(t, 'mass').value as number) * ((at(t, 'count').value as number) ?? 1), 0)
  near(kg, value('mass'), 0.005)
})
