// Which lines do not count now, by their numbers (76), and a list that leaves them out line by line.
import { expect, test } from 'bun:test'
import type { Line } from '../src/index.ts'
import { type Undone, readUndone, thatCount, undoneBy, wentOver } from '../src/undone.ts'

const line = (n: number, undone?: number): Line => ({ n, time: 0, component: '/a', variables: {}, ...(undone === undefined ? {} : { undone }) })
const goes = (n: number): Line => ({ n, time: 0, component: '/', action: 'set', with: { of: 'a/one' }, answer: { done: true } })
const all = (undone: Undone, last: number): (number | undefined)[] => Array.from({ length: last + 1 }, (_, n) => undoneBy(undone, n))

test('back, forward and back again: each line says which line made it undone', () => {
  const _ = undefined, back = wentOver({ was: [], kept: 2 }, [], 5, 6)
  expect(all(back, 6)).toEqual([_, _, _, 6, 6, 6, _])
  const forth = wentOver({ was: back, kept: 4 }, [goes(6)], 8, 9)
  expect(all(forth, 9)).toEqual([_, _, _, _, _, 6, _, 9, 9, _])
  expect(all(wentOver({ was: forth, kept: 2 }, [goes(6), goes(9)], 10, 11), 11)).toEqual([_, _, _, 11, 11, 6, _, 9, 9, _, 11, _])
  expect(all(wentOver({ was: [], kept: -1 }, [], 0, 1), 1)).toEqual([1, _])
})
test('what lines say of it is read back, also where numbers are missing between them', () => {
  expect(readUndone([line(9), line(2), line(3, 8), line(5, 8), line(6), line(7, 8)])).toEqual([{ first: 3, last: 5, by: 8 }, { first: 7, last: 7, by: 8 }])
})
test('the lines that count are read from a list where they are asked for', () => {
  const lines = [1, 2, 4, 5, 7, 8].map(n => line(n)), counts = thatCount([{ first: 2, last: 4, by: 9 }, { first: 6, last: 7, by: 9 }], lines)
  expect([[...counts].map(({ n }) => n), counts.at(-1)?.n, counts.slice(-2).length, counts.find(({ n }) => n > 1)?.n]).toEqual([[1, 5, 8], 8, 2, 5])
  expect([thatCount([], lines), thatCount([{ first: 10, last: 12, by: 13 }], lines)]).toEqual([lines, lines])
  expect(thatCount([{ first: 0, last: 9, by: 10 }], lines).length).toBe(0)
})
