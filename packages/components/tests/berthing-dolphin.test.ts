// The berthing dolphin (src/common): its weight is that of its sizes, and it stands as the berth beside it does.
import { expect, test } from 'bun:test'
import { COMMON, read, resolve } from '../src/index.ts'

const lib = read([COMMON]), at = (name: string) => resolve(lib, 'berthing-dolphin', name).value, value = (name: string) => at(name) as number

test('the concrete weighs what the cap and the walls under it hold', () => {
  const [long, wide] = at('cap-size') as unknown as [number, number], walls = 2 * 6.6 * 0.6 * 2.2
  expect(Math.abs((long * wide * value('cap-thick') + walls) * 2.5 - value('cap-mass'))).toBeLessThan(1)
})
test('fenders stand out of the cap and over it, and the walkway is wide enough to pass on', () => {
  const [, wide] = at('cap-size') as unknown as [number, number]
  expect(value('fender-line')).toBeGreaterThan(wide / 2); expect(value('fender-top')).toBeGreaterThan(value('cap-top')); expect(value('walkway-width')).toBeGreaterThan(1.2)
  // three piles in a row fit under the cap with half a pile between them
  expect(3 * value('pile-diameter') + 2 * value('pile-diameter') / 2).toBeLessThan((at('cap-size') as unknown as [number, number])[0])
})
