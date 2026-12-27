import { expect, test } from 'bun:test'
import { hasUnits, runsThrough, SCENARIOS } from '../../../scenarios/test/run-through.ts'

const WITH_UNITS = SCENARIOS.filter(hasUnits)
test('units are sent in five scenarios', () => expect(WITH_UNITS).toEqual(['fire-desk', 'halden-border', 'halden-emergency', 'ports-emergency', 'supply-run']))
test.each(WITH_UNITS)('%s runs: every moment comes, and each guide leads from its first step to its end', runsThrough, 30_000)
