// The scenarios with a unit of the plant and no units that are sent, each run from its start to the end of its guides. The plant is computed
// second by second, so they take the longest: they stand in a file of their own, which a whole check runs beside scenarios.test.ts.

import { expect, test } from 'bun:test'
import { hasPlant, hasUnits, type Run, runOf, runsThrough, SCENARIOS } from './test/run-through.ts'

const WITH_A_PLANT = SCENARIOS.filter(name => hasPlant(name) && !hasUnits(name))
/** Four units for two minutes until the fault comes: nearly all of its time is the plant's own computing. Its one session is run in two cases. */
const FOUR_UNITS = 'halden-offsite-power-restoration'
test('five scenarios have a plant', () => expect(WITH_A_PLANT).toEqual([
  'engineering-thermal', 'halden-cold-leg-recirculation', 'halden-normal-operation', FOUR_UNITS, 'nuclear-maintenance-planning']))
test.each(WITH_A_PLANT.filter(name => name !== FOUR_UNITS))('%s starts and runs: every moment comes, and each guide leads from its first step to its end', runsThrough, 30_000)

let begun: Promise<Run> | undefined
/** The session after its first minute: begun by whichever case needs it first, so each can also be run by itself. */
const afterAMinute = (): Promise<Run> => begun ??= runOf(FOUR_UNITS).then(async run => { await run.to(60); return run })
test(`${FOUR_UNITS} starts, and its guide leads through the first minute`, async () => { await afterAMinute() }, 30_000)
test(`${FOUR_UNITS} runs on: every moment comes, and its guide leads on to its end`, async () => (await afterAMinute()).ends(), 30_000)
