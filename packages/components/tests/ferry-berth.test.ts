// The ferry berth (src/common): numbers that say the same thing twice agree, and the bridge reaches every ferry the rules allow.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), berth = 'ferry-berth', c = find(lib, berth)!, at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(berth, name).value as number, pair = (name: string) => at(berth, name).value as unknown as [number, number], G = 9.81
const types = Object.fromEntries(Object.entries(assembly(lib, c).parts).map(([name, p]) => [name, typeOf(lib, c, p)!])), mass = (name: string) => ((at(types[name]!, 'mass').value as number) ?? 0) * ((at(types[name]!, 'count').value as number) ?? 1)
/** Facts are read in the unit they are stated in: degrees, kN, bar, litres a minute. */
const deg = (rad: number) => rad * 180 / Math.PI, rad = (name: string) => value(name) * Math.PI / 180, reach = value('bearing-to-nose'), level = value('quay-level')
/** The slope that puts the deck at the nose this high over mean sea level. */
const slope = (nose: number) => Math.asin((nose - level) / reach)
/** From a cylinder's upper pin to its lower one, with the bridge at a slope: the lower pin sits on the lifting beam's end and turns about the bearings. */
function pins(angle: number): number {
  const out = -value('lifting-beam-out'), up = value('bearing-depth') + value('eye-height'), x = out * Math.cos(angle) + up * Math.sin(angle), z = -out * Math.sin(angle) + up * Math.cos(angle)
  return Math.hypot(x - (out + value('tower-ahead')), z - (value('bearing-depth') + value('pin-height')))
}

test('the drawing\'s chain of sizes is the length, and the parts are the weight that moves', () => {
  expect(value('bearing-to-nose') + value('rear-overhang')).toBeCloseTo(value('bridge-length'), 6)
  const moving = ['main-girders', 'plate-deck', 'front-beam', 'rear-cross-beam', 'lifting-beam', 'bridge-railing', 'walkway-railing'].reduce((s, n) => s + mass(n), 0)
  expect(Math.abs(moving - value('bridge-mass'))).toBeLessThan(1); expect(value('bridge-mass-lifted')).toBeGreaterThan(value('bridge-mass')); expect(value('bridge-mass-lifted') - value('bridge-mass')).toBeLessThan(2000)
  expect(value('bridge-width') - value('walkway-width')).toBeCloseTo(value('roadway-width'), 6); expect(4 * value('girder-gap')).toBeCloseTo(value('bridge-width'), 6); expect(value('nose-length')).toBeGreaterThan(value('bridge-width'))
})
test('the cylinders: load, pressure and flow are those of the weight, the lever and the ring under the piston', () => {
  const each = value('bridge-mass-lifted') * G * value('mass-middle') / value('lifting-beam-out') / 2, ring = Math.PI / 4 * (value('cylinder-bore') ** 2 - value('rod-diameter') ** 2)
  expect(Math.abs(each / (1000 * value('cylinder-load')) - 1)).toBeLessThan(0.03); expect(Math.abs(1000 * value('cylinder-load') / ring / (1e5 * value('working-pressure')) - 1)).toBeLessThan(0.01)
  const flow = 2 * ring * value('lifting-speed') * 60000; expect(flow).toBeLessThan(value('pump-flow')); expect(flow).toBeGreaterThan(0.85 * value('pump-flow'))
  expect(value('pin-gap')).toBeGreaterThan(value('bridge-width')); expect(value('pin-gap')).toBeLessThan(value('lifting-beam-length')); expect(value('tower-gap')).toBeGreaterThan(value('lifting-beam-length'))
})
test('the stops: down to lowest tide and a metre, up to the rules\' slope, and the rod has the stroke for it', () => {
  expect(Math.abs(deg(-slope(value('tide-low') + 1)) - value('slope-down'))).toBeLessThan(0.02); expect(value('slope-up')).toBeLessThanOrEqual(value('slope-limit')); expect(value('slope-down')).toBeLessThanOrEqual(value('slope-limit'))
  // the handbook's least for the upper stop
  expect(level + reach * Math.sin(rad('slope-up'))).toBeGreaterThanOrEqual(value('tide-high') + 3.5)
  const long = pins(-rad('slope-down')), short = pins(rad('slope-up')), a = pair('cylinder-dead-length')
  expect(long - short + value('stroke-spare')).toBeLessThan(value('stroke')); expect(short).toBeGreaterThan(value('stroke') + a[1]!); expect(long + value('stroke-spare')).toBeLessThan(2 * value('stroke') + a[0]!)
  // the girders' undersides at the lowest working position: just over the safety beam
  const beam = -(value('lifting-beam-out') + value('safety-beam-ahead')), under = value('bearing-depth') - value('girder-depth'), down = -rad('slope-down'); const air = level - value('bearing-depth') - beam * Math.sin(down) + under * Math.cos(down) - value('safety-beam-top'); expect(air).toBeGreaterThan(0.02); expect(air).toBeLessThan(0.06)
})
test('every ferry the rules allow is reached at the water levels of twenty years; the quay stays dry in two hundred', () => {
  const [low, high] = pair('deck-height')
  expect(slope(low + value('low-water-20'))).toBeGreaterThan(-rad('slope-down')); expect(slope(high + value('high-water-20'))).toBeLessThan(rad('slope-up'))
  expect(value('high-water-200')).toBeLessThan(level); expect(value('tide-low')).toBeLessThan(value('low-water-yearly') + 1); expect(value('low-water-20')).toBeLessThan(value('low-water-yearly'))
  // the handbook's rule for the fender panels: half a metre past the ferry's ledges at the water levels of twenty years
  const [bottom, top] = pair('fender-levels'); expect(Math.abs(bottom - (value('ferry-lower-ledge') + value('low-water-20') - 0.5))).toBeLessThan(0.05); expect(Math.abs(top - (value('ferry-car-deck') + value('high-water-20') + 0.5))).toBeLessThan(0.05)
})
test('the berth fits its ferry: depth, length and where it lies', () => {
  expect(Math.abs(-value('tide-low') + value('draught-limit') + 0.3 + 0.25 + 0.75 - value('depth'))).toBeLessThan(0.01)
  // the handbook's table goes a little past both rules it states, and the facts say so: the ferry 3.3 m longer than 4/3 of the quay, the quay 2.5 m shorter than 3/4 of the ferry
  const over = value('ferry-length-limit') - 4 / 3 * value('quay-length'), short = 0.75 * value('ferry-length-limit') - value('quay-length'); expect(over).toBeGreaterThan(0); expect(over).toBeLessThan(4); expect(short).toBeGreaterThan(0); expect(short).toBeLessThan(3)
  expect(value('centre-distance')).toBeCloseTo(value('ferry-beam') / 2, 6); expect(value('centre-distance')).toBeGreaterThan(value('tower-gap') / 2 + pair('tower-diameter')[0] / 2)
  const [from, to] = pair('recess'); expect(from).toBeGreaterThanOrEqual(value('nose-diameter')); expect(to).toBeLessThan(value('front-beam-length')); expect(value('flap-length')).toBeGreaterThan(to + value('slot'))
})
