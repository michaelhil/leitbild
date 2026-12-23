// The tipper truck (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), truck = 'tipper-truck', c = find(lib, truck)!, at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(truck, name).value as number, G = 9.81
const parts = Object.values(assembly(lib, c).parts).map((p) => typeOf(lib, c, p)!), mass = (t: Comp) => ((at(t, 'mass').value as number) ?? 0) * ((at(t, 'count').value as number) ?? 1)
const front = value('wheelbase') + value('axle-gap') / 2, /** Where the rear axles carry, behind the middle between the driven ones. */ carries = value('load-point') - value('axle-gap') / 2

test('the parts and the rest are the whole weight', () => expect(Math.abs(parts.reduce((s, t) => s + mass(t), 0) + value('mass-beside-parts') - value('mass'))).toBeLessThan(5))
test('truck, driver and load are what the road allows', () => { expect(value('mass') + value('payload')).toBeLessThanOrEqual(value('gross-limit')); expect(value('gross-limit') - value('mass') - value('payload')).toBeLessThan(150) })
test('the full truck keeps both limits of its axles, and has a fifth of its weight in front', () => {
  const middle = value('body-front') - value('body-length') / 2, ahead = value('front-axle-load') + value('payload') * (middle + carries) / (front + carries), whole = value('mass') + value('payload')
  expect(ahead).toBeLessThan(value('front-axle-limit')); expect(whole - ahead).toBeLessThan(value('rear-axles-limit')); expect(ahead / whole).toBeGreaterThan(0.2)
  // the maker tells how far behind the first driven axle the middle of a load may lie
  const [from, to] = at(truck, 'load-middle').value as unknown as [number, number], behind = value('axle-gap') / 2 - middle; expect(behind).toBeGreaterThan(from); expect(behind).toBeLessThan(to)
})
test('the turning circle leaves the front wheels an angle that wheels have', () => {
  const middle = Math.sqrt((value('turning-circle') / 2) ** 2 - front ** 2) - value('track') / 2 - value('tyre-width') / 2, inner = Math.atan(front / (middle - value('track') / 2)) * 180 / Math.PI
  expect(inner).toBeGreaterThan(40); expect(inner).toBeLessThan(52)
})
test('the body: its volume, its heights, and its front edge when it is up', () => {
  expect(Math.abs(value('body-length') * value('body-width') * value('body-side') - value('body-volume'))).toBeLessThan(0.05); expect(value('floor-height') + value('body-side')).toBeCloseTo(value('side-height'), 6)
  const a = value('tip-angle') * Math.PI / 180, long = value('body-front') + value('hinge-behind'), /** The front wall stands half a metre above the sides. */ high = value('side-height') + 0.5 - value('hinge-height'); expect(Math.abs(value('hinge-height') + long * Math.sin(a) + high * Math.cos(a) - value('height-raised'))).toBeLessThan(0.3)
  expect(value('hinge-behind')).toBeLessThan(value('body-length') - value('body-front')); expect(value('body-front')).toBeLessThan(front)
})
test('the engine takes it up a slope of 10 %, and the engine brake holds it down the same', () => {
  const kg = value('mass') + value('payload'), climbs = value('power') * 1000 * 0.9 / (kg * G * (0.0995 + 0.011)); expect(climbs * 3.6).toBeGreaterThan(30); expect(climbs * 3.6).toBeLessThan(45)
  expect(kg * G * 0.0995 * 30 / 3.6 / 1000).toBeLessThan(value('engine-brake'))
})
