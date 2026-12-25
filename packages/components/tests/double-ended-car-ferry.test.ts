// The double-ended car ferry (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

const lib = read([COMMON]), ferry = 'double-ended-car-ferry', c = find(lib, ferry)!, at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(ferry, name).value as number
const parts = Object.entries(assembly(lib, c).parts), SEA = 1.025, KNOT = 1.852

test('the car deck lies where depth and draught put it, within what the berths take', () => {
  expect(value('depth') - value('draught')).toBeCloseTo(value('car-deck-height'), 6)
  expect(value('car-deck-height')).toBeGreaterThanOrEqual(1.7); expect(value('car-deck-height')).toBeLessThanOrEqual(2.8)
  expect(value('car-deck-length')).toBeLessThan(value('length')); expect(value('length-between-perpendiculars')).toBeLessThan(value('car-deck-length'))
})
test('the water it pushes away is the block times its fullness, and carries the empty ship and its load', () => {
  const block = value('length-between-perpendiculars') * value('width') * value('draught') * SEA
  expect(Math.abs(block * value('fullness') - value('displacement') / 1000)).toBeLessThan(80)
  expect(value('mass') + value('deadweight')).toBeCloseTo(value('displacement') / 1000, 6)
  // loaded to its deadweight from empty it sinks by what the waterplane says: the empty ship floats within the designed draught
  const sinks = value('deadweight') / (value('waterplane') * SEA)
  expect(sinks).toBeGreaterThan(0.5); expect(sinks).toBeLessThan(0.8)
})
test('the parts and what is beside them give the weight of the empty ship', () => {
  // a part states its weight in kilograms whatever unit it is written in; the ship states tonnes
  const weight = parts.reduce((s, [, p]) => s + (at(typeOf(lib, c, p)!, 'mass').value as number), 0) / 1000
  expect(Math.abs(weight + value('mass-beside-parts') - value('mass'))).toBeLessThan(0.05)
  for (const kind of ['thruster', 'propeller', 'gate', 'drop-flap', 'charging-hatch']) expect(parts.filter(([, p]) => p.is === './' + kind).length).toBe(2)
  expect(value('thrusters')).toBe(parts.filter(([, p]) => p.is === './thruster').length)
})
test('the lanes fit the deck and hold the cars, or the lorries in the middle', () => {
  expect(value('lanes') * value('lane-width')).toBeLessThan(value('width') - 2)
  expect(value('lane-length')).toBeLessThan(value('lanes') * value('car-deck-length'))
  const each = value('lane-length') / value('cars')
  expect(each).toBeGreaterThan(4.2); expect(each).toBeLessThan(5)
  // lorries with trailers of 19 m stand in four rows in the way on and off, which takes four of the lanes
  expect(value('lorries') / 4 * 19).toBeLessThan(value('car-deck-length')); expect(4 * value('lane-width')).toBeLessThanOrEqual(value('drive-on-width'))
  expect(value('cars') * 1.5 + value('people') * 0.08).toBeLessThan(value('deadweight')); expect(value('lorries') * 40).toBeLessThan(value('deadweight'))
})
test('power, speed and battery fit the crossing', () => {
  expect(value('thrusters') * value('thruster-power')).toBe(value('power'))
  expect(value('service-speed') / KNOT).toBeCloseTo(13.5, 1); expect(value('top-speed') / KNOT).toBeCloseTo(15, 1)
  // the crossing at service speed takes less than its time: the rest is for leaving and arriving
  const sailing = value('crossing') / value('service-speed') * 60
  expect(sailing).toBeGreaterThan(20); expect(sailing).toBeLessThan(value('crossing-time'))
  // one charge at the quay gives more than a crossing at half power takes, and the battery holds several
  const charge = value('charging-power') * 1000 * value('charging-time') / 60, used = value('power') / 2 * value('crossing-time') / 60
  expect(charge).toBeGreaterThan(used); expect(value('battery')).toBeGreaterThan(3 * used)
  expect(value('generator-sets') * value('generator-power')).toBeGreaterThanOrEqual(value('power') * 0.9)
})
test('the propeller clears the keel line and the hull, and the eye is above everything it must see over', () => {
  expect(value('propeller-diameter')).toBeLessThan(value('draught') - 1.5)
  // what a thruster pulls at rest: two thirds, about, of what its power could with that propeller if nothing were lost
  const most = (2 * SEA * 1000 * Math.PI / 4 * value('propeller-diameter') ** 2 * (value('thruster-power') * 1000) ** 2) ** (1 / 3) / 1000
  expect(value('thruster-pull') / most).toBeGreaterThan(0.6); expect(value('thruster-pull') / most).toBeLessThan(0.7)
  expect(value('thruster-place')).toBeLessThan(value('length-between-perpendiculars') / 2)
  expect(value('eye-height')).toBeGreaterThan(value('car-deck-height') + value('clear-height') + 10); expect(value('eye-height')).toBeLessThan(value('air-draught'))
})
