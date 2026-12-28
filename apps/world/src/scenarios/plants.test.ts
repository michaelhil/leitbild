// The scenarios with a unit of the plant and no units that are sent, each run from its start to the end of its guides. The plant is computed
// second by second, so they take the longest: they stand in a file of their own, which a whole check runs beside scenarios.test.ts.

import { expect, test } from 'bun:test'
import { hasPlant, hasUnits, inTwoCases, runsThrough, SCENARIOS } from './test/run-through.ts'

const WITH_A_PLANT = SCENARIOS.filter(name => hasPlant(name) && !hasUnits(name))
/** Four units for two minutes until the fault comes: nearly all of its time is the plant's own computing. Its one session is run in two cases. */
const FOUR_UNITS = 'halden-offsite-power-restoration'
test('six scenarios have a plant', () => expect(WITH_A_PLANT).toEqual([
  'engineering-thermal', 'halden-cold-leg-recirculation', 'halden-normal-operation', FOUR_UNITS, 'nuclear-maintenance-planning', 'outage-plan-from-a-draft']))
test.each(WITH_A_PLANT.filter(name => name !== FOUR_UNITS))('%s starts and runs: every moment comes, and each guide leads from its first step to its end', runsThrough, 30_000)

const { first, rest } = inTwoCases(FOUR_UNITS, 60)
test(`${FOUR_UNITS} starts, and its guide leads through the first minute`, first, 30_000)
test(`${FOUR_UNITS} runs on: every moment comes, and its guide leads on to its end`, rest, 30_000)
