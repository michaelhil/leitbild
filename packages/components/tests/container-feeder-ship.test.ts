// The container feeder ship (src/common): numbers that say the same thing twice agree, and the ship keeps the rules it is held against.
// A value is read in the unit it is written in: speeds in km/h, the two weights in tonnes, the displacement in kilograms.
import { expect, test } from 'bun:test'
import { COMMON, find, read, resolve, type Comp } from '../src/index.ts'

const lib = read([COMMON]), ship = 'container-feeder-ship', c = find(lib, ship)!, at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(ship, name).value as number
const list = (name: string) => at(ship, name).value as unknown as number[], KNOT = 1.852, SEA = 1025
const long = () => value('length-between-perpendiculars')

test('the component is there, under its heading', () => { expect(c).toBeDefined(); expect(value('length')).toBeCloseTo(140.64, 6) })
test('the empty ship and what it carries are its displacement', () => expect(Math.abs((value('mass') + value('deadweight')) * 1000 - value('displacement'))).toBeLessThan(1))
test('the block coefficient is the displacement over the box of the hull', () => {
  const block = value('displacement') / SEA / (long() * value('width') * value('draught')); expect(Math.abs(block - value('block-coefficient'))).toBeLessThan(0.01)
  // a ship of this speed and length is fine, not full
  expect(block).toBeGreaterThan(0.55); expect(block).toBeLessThan(0.7)
})
test('keel to mast is draught and air draught, and the eye is below the mast', () => { expect(Math.abs(value('draught') + value('air-draught') - value('height-over-keel'))).toBeLessThan(0.1); expect(value('eye-height')).toBeLessThan(value('air-draught')); expect(value('draught-ballast')).toBeLessThan(value('draught')) })
test('speeds: the orders rise to the top speed, ballast is faster, service is below the top', () => {
  const loaded = list('speeds-loaded'), ballast = list('speeds-ballast'); expect(loaded).toHaveLength(5); expect(ballast).toHaveLength(5)
  for (let i = 1; i < 5; i++) expect(loaded[i]!).toBeGreaterThan(loaded[i - 1]!); for (let i = 0; i < 5; i++) expect(ballast[i]! - loaded[i]!).toBeCloseTo(KNOT, 0)
  expect(loaded[4]!).toBeCloseTo(value('top-speed'), 6); expect(value('top-speed') / KNOT).toBeCloseTo(18, 1); expect(value('service-speed') / KNOT).toBeCloseTo(17, 1); expect(value('thruster-speed-limit') / KNOT).toBeCloseTo(3, 1)
  // the Froude number of a displacement ship
  const froude = value('top-speed') / 3.6 / Math.sqrt(9.81 * long()); expect(froude).toBeGreaterThan(0.2); expect(froude).toBeLessThan(0.28)
})
test('it turns and stops within what the standard allows a ship of its length', () => {
  expect(value('tactical-diameter')).toBeLessThanOrEqual(5 * long()); expect(value('advance')).toBeLessThanOrEqual(4.5 * long()); expect(value('stopping-distance')).toBeLessThanOrEqual(15 * long())
  // and as the kindred design did, in ship lengths
  expect(value('tactical-diameter') / long()).toBeCloseTo(4.6, 1); expect(value('advance') / long()).toBeCloseTo(4.0, 1); expect(value('stopping-distance') / long()).toBeCloseTo(6.7, 1)
  // a stop from 15.7 knots in that time is a mean speed below the speed it began with
  expect(value('stopping-distance') / value('stopping-time')).toBeLessThan(15.7 * KNOT / 3.6); expect(value('stopping-distance') / value('stopping-time')).toBeGreaterThan(15.7 * KNOT / 3.6 / 3); expect(value('stopping-distance-coasting')).toBeGreaterThan(value('stopping-distance'))
  const [first, second, wide] = list('zigzag-overshoot'); expect(first!).toBeLessThan(second!); expect(wide!).toBeLessThan(25)
})
test('the bridge sees the water within two lengths or 500 m of the bow', () => expect(value('blind-ahead')).toBeLessThanOrEqual(Math.min(2 * value('length'), 500)))
test('the rudder goes further at slow speed, both thrusters turn it faster than one', () => { expect(value('rudder-angle-slow')).toBeGreaterThan(value('rudder-angle')); const [one, both] = list('thruster-turn'); expect(both!).toBeGreaterThan(one!); expect(value('bow-thruster-power')).toBeGreaterThan(value('stern-thruster-power')) })
test('the boxes drawn on deck are fewer than the places for twenty-foot units there', () => expect(value('boxes-on-deck') * 2).toBeLessThanOrEqual(582))
