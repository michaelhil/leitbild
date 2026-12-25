// The ferry quay barrier (src/common): numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf, type Comp } from '../src/index.ts'

// A value is the number as it is written: metres, millimetres and kilowatts are told apart here.
const lib = read([COMMON]), id = 'ferry-quay-barrier', c = find(lib, id)!, at = (ref: string | Comp, name: string) => resolve(lib, ref, name), value = (name: string) => at(id, name).value as number
const parts = Object.values(assembly(lib, c).parts).map((p) => typeOf(lib, c, p)!), part = (name: string) => c.types[name]!, G = 9.81

test('the parts give the weight', () => {
  const kg = parts.reduce((sum, t) => sum + (at(t, 'mass').value as number) * ((at(t, 'count').value as number | undefined) ?? 1), 0)
  expect(parts.length).toBe(18)
  expect(Math.abs(kg - value('mass'))).toBeLessThan(5)
})
test('a pair closes the bridge: two arms and the gap between their tips, from boxes just outside the railings', () => {
  const shafts = 2 * value('arm-reach') + value('tip-gap')
  expect(shafts).toBeGreaterThan(value('bridge-width')); expect(shafts - value('bridge-width')).toBeLessThan(value('box-length') / 1000)
  expect(value('bridge-width')).toBeGreaterThan(value('pair-above'))
  expect(value('arm-length')).toBeLessThan(value('arm-reach'))
})
test('the red fields: ten to twelve on the arm', () => {
  const fields = value('arm-length') * 1000 / value('field-length')
  expect(fields).toBeGreaterThanOrEqual(10); expect(fields).toBeLessThanOrEqual(12)
})
test('the tip is as fast as the quarter circle and the time say', () => {
  expect(Math.PI / 2 * value('arm-reach') / value('travel-time')).toBeCloseTo(value('tip-speed'), 2)
})
test('the gears turn the shaft a quarter turn in the time stated, and the motor can give the torque', () => {
  const shaftTurnsASecond = 1400 / 60 / value('gear-ratio')
  expect(0.25 / shaftTurnsASecond).toBeCloseTo(value('travel-time'), 0)
  const torque = value('motor-power') * 1000 * 0.35 / (2 * Math.PI * shaftTurnsASecond)
  expect(Math.abs(torque - value('shaft-torque'))).toBeLessThan(20)
})
test('the balance: the plates and the lever weigh up the arm, and the arm stays the heavier', () => {
  const plates = part('counterweight-plates'), arm = part('arm'), leg = part('support-leg')
  const counter = (at(plates, 'mass').value as number) * (at(plates, 'count').value as number) * value('lever-radius') * G
  expect(counter).toBeLessThan(value('counter-moment')); expect(value('counter-moment') - counter).toBeLessThan(40)
  const gripped = value('arm-reach') - value('arm-length')
  const side = ((at(arm, 'mass').value as number) * (gripped + value('arm-length') / 2) + (at(leg, 'mass').value as number) * (value('arm-reach') - 0.1)) * G
  // the rest of the arm's side is the fork: 24 kg close to the shaft
  expect(side).toBeLessThan(value('arm-moment')); expect(value('arm-moment') - side).toBeLessThan(80)
  const share = value('counter-moment') / value('arm-moment')
  expect(share).toBeGreaterThan(0.9); expect(share).toBeLessThan(1)
  expect(value('shaft-torque')).toBeGreaterThan(value('arm-moment') - value('counter-moment') + 350)
})
test('the arm weighs what its section, length and metal give', () => {
  const metal = (0.12 * 0.08 - 0.114 * 0.074) * value('arm-length') * 2700
  expect(Math.abs(metal - (at(part('arm'), 'mass').value as number))).toBeLessThan(1)
})
test('the lamps: 110 flashes a minute, give or take 5, and both fit on the board', () => {
  expect(Math.abs(value('flash-rate') * 60 - 110)).toBeLessThan(5)
  expect(value('lamp-spacing')).toBeGreaterThan(value('lens')); expect(value('lens')).toBeLessThan(value('board-height'))
})
