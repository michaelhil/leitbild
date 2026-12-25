// The ticket roof (src/common): passages and islands fit under it, and a booth on its island.
import { expect, test } from 'bun:test'
import { COMMON, read, resolve } from '../src/index.ts'

const lib = read([COMMON]), at = (name: string) => resolve(lib, 'ticket-roof', name).value, value = (name: string) => at(name) as number, many = (name: string) => at(name) as unknown as number[]

test('passages and islands lie under the roof, with a column\'s room beside them', () => {
  const across = many('passage-widths').reduce((a, b) => a + b, 0) + 2 * value('island-width'), side = (many('size')[1]! - across) / 2
  expect(across).toBeCloseTo(14.9, 6); expect(side).toBeCloseTo(3.55, 6); expect(value('island-length')).toBeLessThan(many('size')[0]!)
})
test('a booth stands clear on its island, and the roof over both a lorry and the booth', () => {
  expect((value('island-width') - many('booth-size')[1]!) / 2).toBeGreaterThan(0.3); expect(value('clear-height')).toBeGreaterThan(4.5); expect(value('booth-height')).toBeLessThan(value('clear-height')); expect(value('height')).toBeGreaterThan(value('clear-height'))
})
