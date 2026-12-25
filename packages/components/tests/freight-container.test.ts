// The freight containers (src/common): one base, two lengths. Numbers that say the same thing twice agree.
import { expect, test } from 'bun:test'
import { COMMON, read, resolve } from '../src/index.ts'

const lib = read([COMMON]), at = (id: string, name: string) => resolve(lib, id, name), value = (id: string, name: string) => at(id, name).value as number
const LONG = 'freight-container-40', SHORT = 'freight-container-20', BOTH = [LONG, SHORT], GAP = 0.076

test('both boxes have the base\'s cross-section, and two short ones with their gap are as long as a long one', () => {
  for (const id of BOTH) { expect(value(id, 'width')).toBe(value('freight-container', 'width')); expect(value(id, 'height')).toBe(value('freight-container', 'height')) }
  expect(2 * value(SHORT, 'length') + GAP).toBeCloseTo(value(LONG, 'length'), 3); expect(value(LONG, 'teu')).toBe(2 * value(SHORT, 'teu'))
})
test('empty weight and greatest load are the full weight', () => {
  for (const id of BOTH) expect(value(id, 'tare-mass') + value(id, 'load-limit')).toBe(value(id, 'gross-mass'))
})
test('the room inside is its three sizes multiplied, and the doors are no larger than it', () => {
  for (const id of BOTH) { expect(Math.abs(value(id, 'inside-length') * value(id, 'inside-width') * value(id, 'inside-height') - value(id, 'volume'))).toBeLessThan(0.2); expect(value(id, 'inside-length')).toBeLessThan(value(id, 'length')) }
  expect(value(LONG, 'door-width')).toBeLessThan(value(LONG, 'inside-width')); expect(value(LONG, 'door-height')).toBeLessThan(value(LONG, 'inside-height'))
})
test('the lowest box of a stack carries less than its posts are tested with', () => {
  expect(((value(LONG, 'stack-high') - 1) * 30480) / 4).toBeLessThan(value(LONG, 'post-test-load'))
})
