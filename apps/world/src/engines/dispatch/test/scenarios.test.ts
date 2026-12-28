import { expect, test } from 'bun:test'
import { hasUnits, inTwoCases, runsThrough, SCENARIOS } from '../../../scenarios/test/run-through.ts'

const WITH_UNITS = SCENARIOS.filter(hasUnits)
test('units are sent in five scenarios', () => expect(WITH_UNITS).toEqual(['fire-desk', 'halden-border', 'halden-emergency', 'ports-emergency', 'supply-run']))
/** The two long exercises: the one session of each is run in two cases, cut at this second of it. */
const LONG = { 'halden-emergency': 600, 'ports-emergency': 1_200 }
test.each(WITH_UNITS.filter(name => !Object.hasOwn(LONG, name)))('%s runs: every moment comes, and each guide leads from its first step to its end', runsThrough, 30_000)
for (const [name, cut] of Object.entries(LONG)) {
  const { first, rest } = inTwoCases(name, cut)
  test(`${name} starts, and runs for its first ${cut / 60} minutes`, first, 30_000)
  test(`${name} runs on: every moment comes, and each guide leads from its first step to its end`, rest, 30_000)
}
