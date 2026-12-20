// The switchgear cubicle and the breaker in it (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), cubicle = 'switchgear-cubicle', breaker = 'medium-voltage-breaker'
const at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (of: string, name: string) => at(of, name).value as number
/** What the parts weigh together: the mass of a part is the mass of one of it. Cables belong to the plant and state none. */
const parts = (of: string) => { const c = find(lib, of)!; return Object.values(assembly(lib, c).parts).map(p => typeOf(lib, c, p)!).reduce((sum, t) => { const a = at(t, 'mass'); return a.status === 'value' ? sum + (a.value as number) * (at(t, 'count').value as number ?? 1) : sum }, 0) }

test('the weights add up', () => {
  expect(parts(breaker)).toBeCloseTo(value(breaker, 'mass'), 0)
  expect(Math.abs(parts(cubicle) + value(cubicle, 'mass-not-drawn') - value(cubicle, 'mass'))).toBeLessThan(1)
})
test('the cubicle says of its breaker what the breaker says', () => {
  for (const same of ['system-voltage', 'rated-voltage', 'rated-current', 'crank-turns', 'crank-torque-limit', 'crank-force']) expect([same, value(cubicle, same)]).toEqual([same, value(breaker, same)])
  expect(value(cubicle, 'short-circuit-current')).toBe(value(breaker, 'breaking-current'))
  expect(at(cubicle, 'breaker-stops').value as number[]).toEqual([0, value(breaker, 'truck-travel')])
})
test('the crank fits the rail, and its force the torque', () => {
  expect(Math.abs(value(cubicle, 'rail-height') + 4 + 21.5 - value(cubicle, 'crank-height'))).toBeLessThan(1)   // wheels 4 below the truck, the screw 21.5 above its underside
  expect(value(cubicle, 'crank-force') * 0.1).toBeCloseTo(value(cubicle, 'crank-torque-limit'), 6)
})
