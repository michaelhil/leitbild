// The toll gantry (src/common): a lorry fits under it, all its lanes fit between its feet, and its heights and widths add up.
import { expect, test } from 'bun:test'
import { COMMON, read, resolve } from '../src/index.ts'

const lib = read([COMMON]), value = (name: string) => resolve(lib, 'toll-gantry', name).value as number

test('a lorry fits, and three lanes stand between the feet', () => {
  expect(value('clear-height') - value('greatest-vehicle')).toBeCloseTo(1.4, 6); expect(value('lanes') * value('lane-pitch')).toBeLessThan(value('clear-width'))
  expect(value('height') - value('clear-height')).toBeCloseTo(value('beam-size'), 6); expect(value('over-width')).toBeGreaterThan(value('clear-width'))
})
