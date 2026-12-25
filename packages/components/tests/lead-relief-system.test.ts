// The relief system over the lead (src/common): its pressures, sizes, forces and weights follow from one another.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve, typeOf } from '../src/index.ts'

const lib = read([COMMON]), id = 'lead-relief-system', WATER = 1000, STEEL = 7850, AIR = 0.1013, R = 8.314, ZERO = 273.15, ARGON = 0.04
const value = (name: string) => resolve(lib, id, name).value as number
const near = (a: number, b: number, share: number) => expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(share)
const c = find(lib, id)!, kg = Object.fromEntries(Object.entries(assembly(lib, c).parts).map(([name, p]) => { const t = typeOf(lib, c, p)!; return [name, ((resolve(lib, t, 'mass').value as number) ?? 0) * ((resolve(lib, t, 'count').value as number) ?? 1)] }))
const circle = (mm: number) => Math.PI / 4 * (mm / 1000) ** 2, half = value('tank-inside') / 2000
/** Room in the tank up to a height above its lowest point: ends half as high as wide, a straight wall between them. */
const room = (h: number, straight = 2.07) => { const b = half / 2, end = (z: number) => Math.PI * half ** 2 * (z - (z ** 3) / (3 * b ** 2)); const low = Math.min(h, b), wall = Math.min(Math.max(0, h - b), straight), top = Math.max(0, h - b - straight); return end(b) - end(b - low) + Math.PI * half ** 2 * wall + end(top) }

test('the pressures stand in the order the lesson needs', () => {
  const order = [AIR, ...['low-alarm', 'gas-pressure', 'test-pressure', 'high-alarm', 'trip-pressure', 'foil-one', 'foil-two', 'lid-limit'].map((n) => value(n))]
  expect(order).toEqual([...order].sort((a, b) => a - b)); expect(new Set(order).size).toBe(order.length)
  expect(value('trip-pressure')).toBeLessThan(value('foil-one') - 0.014)
  // during the work: above the hall, and so little that the low alarm rings
  expect(value('work-pressure')).toBeGreaterThan(0); expect(AIR + value('work-pressure') / 1e6).toBeLessThan(value('low-alarm'))
})
test('the forces follow from pressure and area', () => {
  near((value('lid-limit') - AIR) * 1000 * value('lid-area'), value('lid-lift'), 0.01)
  near((value('foil-one') - AIR) * 1000 * circle(value('pipe-bore')), value('foil-force'), 0.02)
})
test('the tank holds what is stated, and the water stands as deep', () => { near(room(half + 2.07), value('tank-volume'), 0.003); near(room(value('water-depth')), value('tank-water'), 0.005); expect(value('level-alarm')).toBeLessThan(value('tank-water')) })
test('the holes of a spreader are together as wide as its pipe', () => near(value('spreader-holes') * circle(value('spreader-hole')), circle(value('pipe-bore')), 0.02))
test('a pipe is wide enough for the steam of two broken tubes, below the pressure the lid may bear', () => {
  // gas as light as steam at 425 °C, 6 times what stops it lost on the way; behind the pipe the tank and 0.6 m of water
  const low = (AIR + 0.006) * 1e6, high = value('lid-limit') * 1e6, flow = circle(value('pipe-bore')) * Math.sqrt((high ** 2 - low ** 2) / (R / 0.018 * 698 * (6 + 2 * Math.log(high / low)))); expect(flow).toBeGreaterThan(2 * value('tube-flow'))
})
test('water has to climb from its level to the lowest point of the bend before it runs over, and the text says how far', () => near(value('lid-above-floor') + value('bend-top') - value('pipe-outside') / 1000 - 0.45 - value('water-depth'), 4.6 - 0.03, 0.02))
test('the argon to flush and to fill is three times what the room holds over lead of 400 °C, and takes two hours', () => { const holds = value('gas-pressure') * 1e6 * value('gas-room') * ARGON / (R * value('work-lead')); near(value('refill-argon') / holds, 3, 0.03); near(value('refill-argon') / value('argon-supply') / 3600, 2, 0.05) })
test('one foil of the stated thickness, scored, would have next to nothing left in the score: the text says two layers', () => { const r = (0.126 ** 2 + 0.045 ** 2) / (2 * 0.045), pull = (value('foil-one') - AIR) * r / (2 * value('foil-thickness') / 1000); expect(pull).toBeLessThan(600 / 20) })
test('a tent of 3 m3 with the oxygen allowed holds far less than the lead may have', () => near(value('oxygen-limit') / 100 * 3 * 1.02e5 / (R * 300) * 32, 0.4, 0.05))
test('ten litres of air carry 3 g of oxygen', () => near(0.01 * 1.2 * 0.232 * 1000, 2.8, 0.03))
test('weight: a metre of pipe, the parts, the whole', () => {
  near(Math.PI / 4 * (value('pipe-outside') ** 2 - value('pipe-bore') ** 2) / 1e6 * STEEL, value('pipe-mass'), 0.05)
  near(Object.values(kg).reduce((a, b) => a + b, 0), value('mass'), 0.05)
  near(kg['tank']! + value('tank-water') * WATER, value('mass-full'), 0.03)
})
test('the temperatures of the tank stand in order, and all of its water could take up a whole tube a dozen times', () => {
  expect(value('water-cold')).toBeLessThan(value('hot-alarm')); expect(value('hot-alarm')).toBeLessThan(value('hot-limit')); expect(value('hot-limit')).toBeLessThan(ZERO + 100)
  expect(value('tank-water') * WATER * 4.19 * (value('hot-limit') - value('water-cold')) / 3200).toBeGreaterThan(12 * value('unit-holds'))
})
