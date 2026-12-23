// The main steam isolation valve (src/common): the gas can shut it against the full pressure and half of it cannot, the oil can hold it, and the numbers agree
// with one another.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), id = 'main-steam-isolation-valve'
const at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(id, name).value as number
const near = (a: number, b: number, share: number) => expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(share)
const area = (mm: number) => Math.PI / 4 * (mm / 1000) ** 2, swept = () => area(value('piston-diameter')) * value('stroke') / 1000
/** What the gate, the stem and the packing hold against the gas when the gate is all but shut, MN. */
const needed = (friction: string) => value('no-load-pressure') * (value(friction) * area(value('seat-diameter')) + area(value('stem-diameter'))) + value('packing-friction') / 1000

test('the gas at rest with the valve shut, the oil that holds it open, the oil that leaves', () => {
  near(value('gas-pressure') * value('gas-room') / 1000 / (value('gas-room') / 1000 + swept()), value('gas-pressure-shut'), 0.01)
  const ring = area(value('piston-diameter')) - area(value('stem-diameter'))
  near((value('gas-pressure') * area(value('piston-diameter')) - value('no-load-pressure') * area(value('stem-diameter'))) / ring, value('oil-pressure'), 0.01)
  near(ring * value('stroke'), value('oil-volume'), 0.01)
})
test('a full charge pushes the gate shut against the full pressure, even from a standstill; half a charge does not', () => {
  const cold = value('gas-pressure') * (value('gas-room') / 1000 / (value('gas-room') / 1000 + swept())) ** 1.4 * area(value('piston-diameter'))      // 1.4: nitrogen that has no time to warm up
  expect(cold).toBeGreaterThan(needed('friction-standing')); expect(cold / 2).toBeLessThan(needed('friction-sliding'))
})
test('the gate clears the opening, seals outside it, and is tested a tenth of its way', () => {
  expect(value('stroke')).toBeGreaterThan((value('bore') + value('seat-diameter')) / 2); expect(value('seat-diameter')).toBeGreaterThan(value('bore'))
  near(value('test-stroke'), value('stroke') / 10, 0.001); expect(value('switch-distance')).toBeLessThan(value('test-stroke'))      // or the lamps would not change in the test
})
test('one dump valve is enough, and two are quicker', () => { expect(value('closing-time')).toBeLessThan(value('closing-time-one')); expect(value('closing-time-one')).toBeLessThan(value('closing-limit')) })
test('steam: more pressure without load, and all of it under the design pressure', () => { expect(value('steam-pressure')).toBeLessThan(value('no-load-pressure')); expect(value('no-load-pressure')).toBeLessThan(value('design-pressure') + 0.1) })
test('weight: the parts add up to the whole', () => {
  const c = find(lib, id)!, kg = Object.values(assembly(lib, c).parts).map(p => typeOf(lib, c, p)!).reduce((sum, t) => sum + (at(t, 'mass').value as number) * ((at(t, 'count').value as number) ?? 1), 0)
  near(kg / 1000, value('mass'), 0.02)
})
