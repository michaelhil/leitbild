// The cruising sailing yacht (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), yacht = 'cruising-sailing-yacht', c = find(lib, yacht)!, at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(yacht, name).value as number, list = (name: string) => at(yacht, name).value as unknown as number[]
const parts = assembly(lib, c).parts, type = (name: string) => typeOf(lib, c, parts[name]!)!, mass = (t: Comp) => ((at(t, 'mass').value as number) ?? 0) * ((at(t, 'count').value as number) ?? 1), KNOT = 1.852

test('what is drawn and what is not are the empty boat, and the keel is over a third of it', () => {
  expect(Object.keys(parts).reduce((s, name) => s + mass(type(name)), 0) + value('mass-not-drawn')).toBeCloseTo(value('displacement'), 6)
  expect(mass(type('keel')) / value('displacement')).toBeGreaterThan(0.35)
  expect(value('displacement-half-load')).toBeGreaterThan(value('displacement'))
})
test('the lengths lie inside one another', () => { expect(value('waterline-length')).toBeLessThan(value('hull-length')); expect(value('hull-length')).toBeLessThan(value('length')); expect(value('draught') + value('air-draught')).toBeGreaterThan(value('length')) })
test('speeds are the knots their labels and evidence state', () => {
  expect(value('top-speed')).toBeCloseTo(7.0 * KNOT, 1); expect(value('service-speed')).toBeCloseTo(5.85 * KNOT, 1)
  // a hull makes waves as long as itself at 2.43 knots times the root of its length in the water
  expect(value('hull-speed')).toBeCloseTo(2.43 * Math.sqrt(value('waterline-length')) * KNOT, 0); expect(value('top-speed')).toBeLessThan(value('hull-speed'))
})
test('the engine table rises to the top speed, and the cruising speed is a point of it', () => {
  const rpm = list('engine-speed'), speed = list('speed-under-engine'), fuel = list('fuel-use')
  expect([speed.length, fuel.length]).toEqual([rpm.length, rpm.length])
  for (let i = 1; i < rpm.length; i++) { expect(rpm[i]!).toBeGreaterThan(rpm[i - 1]!); expect(speed[i]!).toBeGreaterThanOrEqual(speed[i - 1]!); expect(fuel[i]!).toBeGreaterThanOrEqual(fuel[i - 1]!) }
  expect(Math.max(...speed)).toBeCloseTo(value('top-speed'), 6); expect(speed).toContain(value('service-speed'))
})
test('the sails are the stated area, each a little more than its triangle', () => {
  expect(value('mainsail-area') + value('headsail-area')).toBeCloseTo(value('sail-area'), 6)
  const fore = value('fore-triangle-height') * value('fore-triangle-base') / 2, main = value('mainsail-luff') * value('mainsail-foot') / 2
  expect(value('headsail-area') / fore).toBeGreaterThan(1); expect(value('headsail-area') / fore).toBeLessThan(1.15)
  expect(value('mainsail-area') / main).toBeGreaterThan(1.1); expect(value('mainsail-area') / main).toBeLessThan(1.25)
})
test('under sail it is never faster than its hull allows, and every sailing table has the wind table\'s points', () => {
  const wind = list('wind-speed')
  for (const name of ['speed-close-hauled', 'angle-close-hauled', 'speed-wind-abeam', 'speed-wind-astern']) expect(list(name).length).toBe(wind.length)
  for (const name of ['speed-close-hauled', 'speed-wind-abeam', 'speed-wind-astern']) expect(Math.max(...list(name))).toBeLessThan(value('hull-speed') * 1.15)
})
test('it rights itself up to the angle where the moment is nought', () => { const heel = list('heel-points'), moment = list('righting-moment'); expect(moment.length).toBe(heel.length); expect(moment.at(-1)).toBe(0); expect(Math.max(...moment)).toBeGreaterThan(40); expect(value('heel-under-sail')).toBeLessThan(heel[0]!) })
test('a small craft\'s lamps: the white ones are seen twice as far as the coloured', () => { expect(value('white-light-range')).toBeCloseTo(2 * value('side-light-range'), 6); expect(value('side-light-range')).toBeCloseTo(1852, -1) })
test('the helm looks through the windscreen, and the boom swings over it', () => { expect(value('eye-height')).toBeLessThan(value('windscreen-height')); expect(value('windscreen-height')).toBeLessThan(value('boom-height')) })
