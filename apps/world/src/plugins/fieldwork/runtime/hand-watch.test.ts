import { expect, test } from 'bun:test'
import { createHandWatch } from './hand-watch.ts'

test('a driver silent for long enough is lost, one that is heard is not, and each is counted by itself', () => {
  const watch = createHandWatch(10_000), pass = (seconds: number, driven: string[]) => Array.from({ length: seconds }, () => watch.passed(1_000, driven)).flat()
  expect(pass(9, ['a', 'b'])).toEqual([])
  watch.heard('a')
  expect(pass(1, ['a', 'b'])).toEqual(['b'])
  expect(pass(8, ['a'])).toEqual([])
  expect(pass(1, ['a'])).toEqual(['a'])
  // One that could not go on is tried again after as long.
  expect(pass(10, ['a'])).toEqual(['a'])
  // Driven no more, it is forgotten.
  pass(9, ['a'])
  pass(1, [])
  expect(pass(9, ['a'])).toEqual([])
})
