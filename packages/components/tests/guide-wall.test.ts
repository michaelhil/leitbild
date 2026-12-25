// The guide wall (src/common): one length and the whole wall agree, and its deck weighs what it holds.
import { expect, test } from 'bun:test'
import { COMMON, read, resolve } from '../src/index.ts'

const lib = read([COMMON]), value = (name: string) => resolve(lib, 'guide-wall', name).value as number

test('the lengths make the wall, and deck and fender make its width', () => {
  expect(value('piece-count') * value('piece-length')).toBeCloseTo(value('wall-length'), 6)
  const fender = value('width') - value('deck-width'); expect(fender).toBeCloseTo(resolve(lib, 'charging-tower', 'fender-gap').value as number, 6)
})
test('the deck weighs what it holds, and is as thick as the handbook asks', () => {
  const holds = value('deck-width') * ((value('piece-length') - 0.02) * value('deck-thick') + 3.2 * (value('deck-thicker') - value('deck-thick')))
  expect(Math.abs(holds * 2.5 - value('deck-mass'))).toBeLessThan(1); expect(value('deck-thick')).toBeGreaterThanOrEqual(0.5); expect(value('pile-diameter')).toBeGreaterThanOrEqual(0.8)
})
