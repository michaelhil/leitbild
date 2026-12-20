// The battery cell (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), cell = 'battery-cell', c = find(lib, cell)!
const at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(cell, name).value as number, list = (name: string) => at(cell, name).value as number[]

test('the cell agrees with itself', () => {
  // the charge of each measured run is its current times its time
  const [amps, hours, charge] = [list('test-current'), list('test-time'), list('test-charge')]
  expect([hours.length, charge.length, list('test-acid-density').length]).toEqual([amps.length, amps.length, amps.length])
  for (const [i, a] of amps.entries()) expect(Math.abs(a * hours[i]! / charge[i]! - 1)).toBeLessThan(0.002)
  // the maker's curve ends in the rating
  expect([list('rating-time')[0], list('rating-current')[0]]).toEqual([8, value('rated-current')])
  expect(value('rated-current') * 8).toBe(value('rated-charge'))
  expect(list('rating-current').length).toBe(list('rating-time').length)
  expect(list('curve-voltage').length).toBe(list('curve-time').length)
  expect(list('curve-voltage').at(-1)).toBe(value('end-voltage'))
  // the parts weigh what the cell weighs
  const kg = Object.values(assembly(lib, c).parts).map(p => typeOf(lib, c, p)!).reduce((sum, t) => sum + (at(t, 'mass').value as number) * (at(t, 'count').value as number ?? 1), 0)
  expect(Math.abs(kg - value('mass'))).toBeLessThan(at(cell, 'mass').range!)
})
