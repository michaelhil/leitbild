// The fire engine (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), engine = 'emergency-fire-engine', c = find(lib, engine)!, at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(engine, name).value as number, /** Reckoned for each of the crew, with what they wear. */ PERSON = 100
const mass = (t: Comp) => ((at(t, 'mass').value as number) ?? 0) * ((at(t, 'count').value as number) ?? 1), parts = Object.values(assembly(lib, c).parts).reduce((s, p) => s + mass(typeOf(lib, c, p)!), 0)

test('lengths and weights add up', () => {
  expect(value('front-overhang') + value('wheelbase') + value('rear-overhang')).toBeCloseTo(value('length'), 6)
  expect(Math.abs(parts + value('mass-beside-parts') - value('mass'))).toBeLessThan(5)
})
test('full, with its crew, it keeps what the road allows, whole and on each axle', () => {
  const crew = value('crew') * PERSON, whole = value('mass') + value('water') + crew, front = value('front-axle-load') + (value('water') * value('tank-middle') + crew * 3.9) / value('wheelbase')
  expect(whole).toBeLessThan(value('gross-limit')); expect(front).toBeLessThan(value('front-axle-limit')); expect(whole - front).toBeLessThan(value('rear-axle-limit')); expect(front / whole).toBeGreaterThan(0.35)
  expect(value('crew')).toBeLessThanOrEqual(value('seats'))
})
test('the turning circle leaves the front wheels an angle that wheels have', () => {
  const base = value('wheelbase'), middle = Math.sqrt((value('turning-circle') / 2) ** 2 - base ** 2) - value('track') / 2 - value('tyre-width') / 2, inner = Math.atan(base / (middle - value('track') / 2)) * 180 / Math.PI
  expect(inner).toBeGreaterThan(40); expect(inner).toBeLessThan(50)
})
test('the hoses take less than the pump gives, and a hydrant keeps up with two nozzles', () => {
  expect(2 * value('nozzle-flow')).toBeLessThan(value('hydrant-flow')); expect(value('hydrant-flow')).toBeLessThan(value('pump-flow')); expect(value('reel-flow')).toBeLessThan(value('nozzle-flow'))
})
