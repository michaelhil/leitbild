// The open motor boat (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), boat = 'open-motor-boat', c = find(lib, boat)!, at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(boat, name).value as number
const pair = (name: string) => (at(boat, name).value as unknown[]).map((v) => parseFloat(String(v)))
const parts = Object.entries(assembly(lib, c).parts).map(([id, p]) => [id, typeOf(lib, c, p)!] as const), mass = (t: Comp) => ((at(t, 'mass').value as number) ?? 0) * ((at(t, 'count').value as number) ?? 1)
const ENGINE = ['clamp-bracket', 'swivel-bracket', 'drive-unit', 'cowl', 'propeller'], sum = (pick: (id: string) => boolean) => parts.filter(([id]) => pick(id)).reduce((s, [, t]) => s + mass(t), 0)
const KNOT = 1.852, PETROL = 0.75, PERSON = 75, G = 9.81

test('the parts are the whole weight: the engine its own, the boat with what is not drawn', () => {
  expect(sum((id) => ENGINE.includes(id))).toBeCloseTo(value('engine-mass'), 6); expect(sum((id) => id === 'outboard')).toBe(value('engine-mass'))
  expect(sum((id) => !ENGINE.includes(id) && id !== 'outboard') + value('mass-beside-parts')).toBeCloseTo(value('mass'), 6)
})
test('it floats at the weight of boat, engine, a full tank and two people; fully loaded it is what the greatest load allows', () => {
  const ready = value('mass') + value('engine-mass') + value('fuel-tank') * PETROL
  expect(Math.abs(ready + 2 * PERSON - value('displacement'))).toBeLessThan(1); expect(Math.abs(ready + value('load-limit') - value('full-mass'))).toBeLessThan(1)
  expect(value('persons') * PERSON).toBeLessThan(value('load-limit'))
})
test('the propeller can give the top speed, with a planing boat\'s slip', () => {
  const noSlip = (value('engine-speed') / value('gear-ratio') / 60) * value('propeller-pitch') * 3.6, slip = 1 - value('top-speed') / noSlip
  expect(slip).toBeGreaterThan(0.02); expect(slip).toBeLessThan(0.15)
  expect(value('engine-speed') / value('gear-ratio')).toBeCloseTo(value('propeller-speed'), 0)
})
test('the speeds stand in their order, and the hull changes its way of going where the length says', () => {
  const froude = (name: string) => value(name) / 3.6 / Math.sqrt(G * (value('length') - 0.9))
  for (const [a, b] of [['slowest-speed', 'hump-speed'], ['hump-speed', 'planing-speed'], ['planing-speed', 'service-speed'], ['service-speed', 'top-speed']] as const) expect(value(a)).toBeLessThan(value(b))
  expect(froude('hump-speed')).toBeGreaterThan(0.4); expect(froude('hump-speed')).toBeLessThan(0.6); expect(froude('planing-speed')).toBeGreaterThan(0.9); expect(froude('planing-speed')).toBeLessThan(1.2)
})
test('the standard\'s distance for turning away is six lengths and 2 m a knot above 30', () => {
  expect(6 * value('length') + 2 * (value('top-speed') / KNOT - 30)).toBeCloseTo(value('avoidance-distance'), 0)
})
test('the engine reaches below the hull, tilts further than it trims, and the lever puts the gear in before its end', () => {
  const [trimIn, trimOut] = pair('trim-range'), [astern, ahead] = pair('lever-ends')
  expect(value('draught')).toBeGreaterThan(value('draught-engine-up') + value('propeller-diameter')); expect(value('tilt-up')).toBeGreaterThan(trimOut!); expect(trimIn!).toBeLessThan(0)
  expect(value('gear-engages')).toBeLessThan(-astern!); expect(value('gear-engages')).toBeLessThan(ahead!)
  expect(value('eye-height-standing')).toBeGreaterThan(value('eye-height')); expect(value('air-draught')).toBeGreaterThan(value('eye-height-standing')); expect(value('eye-height')).toBeGreaterThan(value('sole-height') + 1.3)
})
test('the tank lasts some hours at cruising speed', () => { const hours = value('fuel-tank') / value('fuel-use'); expect(hours).toBeGreaterThan(5); expect(hours).toBeLessThan(10) })
