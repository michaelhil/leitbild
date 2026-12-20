// The main steam safety valve (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), valve = 'main-steam-safety-valve'
const at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(valve, name).value as number

test('the valve agrees with itself', () => {
  const set = value('set-pressure')
  // shuts 5 % under the set pressure, tight up to 94 %, the lever only from 75 %
  expect(value('shutting-pressure')).toBeCloseTo(0.95 * set, 2)
  expect(value('tight-pressure')).toBeCloseTo(0.94 * set, 2)
  expect(value('lever-lowest-pressure')).toBeCloseTo(0.75 * set, 2)
  // the spring holds 1.021 times the push of the set pressure on the area inside the seat (evidence of spring-force)
  const seat = Math.PI / 4 * (value('seat-diameter') / 1000) ** 2
  expect(Math.abs(1.021 * seat * set * 1000 - value('spring-force'))).toBeLessThan(1)
  // the torque of the yoke nuts on a bar of 1.2 m
  expect(Math.abs(value('yoke-nut-torque') / 1.2 - value('yoke-nut-force'))).toBeLessThan(at(valve, 'yoke-nut-force').range!)
  // the parts, each mass of one piece times its count, add up to the published whole
  const c = find(lib, valve)!, kg = Object.values(assembly(lib, c).parts).map(p => typeOf(lib, c, p)!).reduce((sum, t) => sum + (at(t, 'mass').value as number) * ((at(t, 'count').value as number) ?? 1), 0)
  expect(kg).toBeCloseTo(value('mass'), 3)
})
