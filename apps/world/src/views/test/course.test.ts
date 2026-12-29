// The one chart of the page: where the points of a number that ran lie, and where nothing is drawn.
import { expect, test } from 'bun:test'
import { type Course, asWords, drawnIn } from '../course.ts'

const course = (...points: readonly (readonly [at: number, is: number | null])[]): Course => ({ name: 'pump.flow', unit: 'kg/s', points: points.map(([at, is]) => ({ at, is })) })
const held = { for: 90, from: 0, until: 100 }

test('points with nothing held between them are one line, and one that does not change lies in the middle', () => {
  expect(drawnIn(course([0, -2], [1, 0], [2, 2]), 300, 100)).toEqual({ runs: ['0,100 150,50 300,0'], low: -2, high: 2, zero: 50 })
  expect(drawnIn(course([0, 3], [1, 3]), 300, 100)).toEqual({ runs: ['0,50 300,50'], low: 3, high: 3, zero: undefined })
  expect(asWords('next_1_hours.precipitation_amount')).toBe('next 1 hours precipitation amount')
})
test('what was written holds until it is written anew, and then changes at once', () => {
  expect(drawnIn(course([0, 0], [50, 10]), 100, 100, held)!.runs).toEqual(['0,100 50,100 50,0 100,0'])
})
test('no line goes across a time in which nothing was written, or the number was not set', () => {
  // Written at 0 and 400, and held for 90 s: from 90 to 400 nobody knows.
  expect(drawnIn(course([0, 0], [400, 10]), 100, 100, { for: 90, from: 0, until: 500 })!.runs).toEqual(['0,100 18,100', '80,0 98,0'])
  expect(drawnIn(course([0, 0], [20, null], [60, 10]), 100, 100, held)!.runs).toEqual(['0,100 20,100', '60,0 100,0'])
  // From where it stopped being written to the end there is nothing either.
  expect(drawnIn(course([0, 5]), 100, 100, { for: 90, from: 0, until: 900 })!.runs).toEqual(['0,50 10,50'])
})
test('only what lies in the time of the picture is drawn, and scales it', () => {
  const drawn = drawnIn(course([0, 1000], [100, 5], [150, 7]), 100, 100, { for: 90, from: 100, until: 200 })!
  expect([drawn.low, drawn.high]).toEqual([5, 7]); expect(drawn.runs).toEqual(['0,100 50,100 50,0 100,0'])
  expect(drawnIn(course([0, 1]), 100, 100, { for: 90, from: 200, until: 300 })).toBeUndefined()
  expect(drawnIn(course([0, null]), 100, 100, held)).toBeUndefined()
})
test('a log of very many lines is drawn', () => {
  const many = course(...Array.from({ length: 200_000 }, (_, i) => [i, i % 7] as const))
  expect(drawnIn(many, 100, 100, { for: 90, from: 0, until: 200_000 })).toMatchObject({ low: 0, high: 6 })
})
