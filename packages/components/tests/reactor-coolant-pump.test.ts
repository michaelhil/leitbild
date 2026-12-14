// The reactor coolant pump (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), pump = 'reactor-coolant-pump'
const at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(pump, name).value as number

test('the pump agrees with itself', () => {
  const speed = value('rated-speed') * Math.PI / 30
  const shaft = value('rated-flow') / value('rated-density') * value('rated-pressure-rise') * 1000 / value('efficiency') + value('friction-power') * 1000
  expect(value('rotor-inertia') * speed ** 2 / shaft).toBeCloseTo(value('coastdown-time'), 0)
  expect(value('shutoff-pressure-rise') / value('rated-pressure-rise')).toBeCloseTo(1.73, 2)
  const c = find(lib, pump)!, masses = Object.values(assembly(lib, c).parts).map(p => at(typeOf(lib, c, p)!, 'mass')).filter(a => a.status === 'value'), kg = masses.reduce((sum, a) => sum + (a.value as number) * (a.unit === 't' ? 1000 : 1), 0)
  expect(Math.abs(kg / 1000 - value('mass'))).toBeLessThan(at(pump, 'mass').range!)
  const points = ['characteristic-angle', 'characteristic-head', 'characteristic-torque'].map(n => (at(pump, n).value as number[]).length)
  expect(points).toEqual([25, 25, 25])
})
