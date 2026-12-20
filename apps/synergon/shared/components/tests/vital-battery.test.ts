// The vital battery (src/common): numbers that say the same thing twice agree, those of its cell too.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), battery = 'vital-battery', c = find(lib, battery)!, parts = assembly(lib, c).parts
const at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (ref: string | Comp, name: string) => at(ref, name).value as number
const part = (name: string) => typeOf(lib, c, parts[name]!)!, count = (name: string) => value(part(name), 'count')

test('the battery is its cells in a row', () => {
  const n = value(battery, 'cells'), cell = 'battery-cell', tolerance = (name: string) => at(battery, name).range!
  expect(1 + count('other-cells')).toBe(n)
  expect(value(battery, 'rated-charge')).toBe(value(cell, 'rated-charge'))
  expect(value(battery, 'rated-current')).toBe(value(cell, 'rated-current'))
  for (const name of ['float-voltage', 'end-voltage']) expect(value(battery, name)).toBeCloseTo(n * value(cell, name), 6)
  expect(value(battery, 'short-circuit-current')).toBe(value(cell, 'short-circuit-current'))
  // 59 joints: two bars at each along the rows, a pair of cables between them
  expect((count('cell-connectors') + count('other-connectors')) / 2 + count('row-cables')).toBe(n - 1)
  const kg = Object.keys(parts).map(part).reduce((sum, t) => sum + value(t, 'mass') * (at(t, 'count').value as number ?? 1), 0)
  expect(Math.abs(kg / 1000 - value(battery, 'mass'))).toBeLessThan(tolerance('mass'))
  // what it gives in two days, at the mean voltage of the measured curve
  const [t, v] = ['curve-time', 'curve-voltage'].map(x => at(cell, x).value as number[]) as [number[], number[]], volts = t.slice(1).reduce((sum, x, i) => sum + (x - t[i]!) * (v[i]! + v[i + 1]!) / 2, 0)
  expect(Math.abs((at(cell, 'test-current').value as number[])[4]! * volts * n / 1000 - value(battery, 'energy-slow'))).toBeLessThan(tolerance('energy-slow'))
})
