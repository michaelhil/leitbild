import { expect, test } from 'bun:test'
import { SIZES, typeThatFits } from '../fitted.ts'

test('the numbers take the largest type with which every row stands in the frame', () => {
  // Smaller type is lower and also breaks a line later.
  const high = (size: number): number => 847 * (size / 14) ** 2
  expect([1000, 847, 846, 700, 600, 440].map(room => typeThatFits(high, room))).toEqual([14, 14, 13, 12, 11, 10])
  // Where nothing fits it stays readable, and the frame goes on below.
  expect(typeThatFits(high, 100)).toBe(SIZES.at(-1)!)
})
