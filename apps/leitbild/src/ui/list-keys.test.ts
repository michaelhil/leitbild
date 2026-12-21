import { expect, test } from 'bun:test'
import { listKeyTarget } from './list-keys.ts'

test('↑/↓ move between the search field and rows; Home/End jump', () => {
  expect(listKeyTarget('ArrowDown', -1, 4)).toBe(0)
  expect(listKeyTarget('ArrowDown', 3, 4)).toBe(3)
  expect(listKeyTarget('ArrowUp', 2, 4)).toBe(1)
  expect(listKeyTarget('ArrowUp', 0, 4)).toBe(0)
  expect(listKeyTarget('End', 0, 4)).toBe(3)
  expect(listKeyTarget('Home', 3, 4)).toBe(0)
  expect(listKeyTarget('a', 0, 4)).toBeNull()
  expect(listKeyTarget('ArrowDown', -1, 0)).toBeNull()
})
