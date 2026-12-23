import { expect, test } from 'bun:test'
import { randomRuns } from './random-runs.ts'

test('whatever is asked for, no two trains get one stretch and nothing moves under a train', () => {
  const { wrong, ...sum } = randomRuns(1, 13, 40)
  expect(wrong).toEqual([])
  // The runs are worth something only if trains really ran, arrived, were refused and slipped past signals.
  expect(sum.passed).toBeGreaterThan(60)
  expect(sum.arrived).toBeGreaterThan(5)
  expect(sum.refused).toBeGreaterThan(100)
  expect(sum.slipped).toBeGreaterThan(2)
}, 30_000)
