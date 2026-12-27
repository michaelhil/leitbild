// Each prepared scenario with a unit, with the real plant and the real grid: kept in the middle of what happens in it and started from
// what was kept, the units go on as the session that went on. That their guides lead to the end is tested with all the scenarios.
import { afterAll, expect, test } from 'bun:test'
import { join } from 'node:path'
import { checkEngine, type EngineTried } from '@leitbild/scenario'
import { filesIn } from '../../../session-server/engine-code.ts'
import { MOVED } from '../../../scenarios/test/pretended.ts'
import { store } from './definitions.ts'

const { definitions, clear } = await store()
afterAll(clear)
const files = filesIn([join(import.meta.dir, '../..')])
const halden = '/exercise/halden-four-unit/lines/curated-halden-pwr-'
const tried: readonly [string, Pick<EngineTried, 'kept at' | 'further' | 'requests'>][] = [
  ['engineering-thermal', { 'kept at': 12, further: 15, requests: [{ time: 2, component: '/engineering-thermal/plant/turbine', action: 'set load', with: { to: 0.7, over: 20 } }] }],
  ['halden-cold-leg-recirculation', { 'kept at': 25, further: 20, requests: [{ time: 24, component: '/exercise/halden-2/protection', action: 'acknowledge all' }] }],
  ['halden-normal-operation', { 'kept at': 6, further: 6, requests: [{ time: 2, component: '/halden-3/plant/rcp-a', action: 'stop' }] }],
  // All six circuits open as in its moments, only sooner.
  ['halden-offsite-power-restoration', { 'kept at': 12, further: 10, requests: ['hasle-1', 'hasle-2', 'hasle-3', 'tegneby-1', 'tegneby-2', 'tegneby-3'].map(line => ({ time: 3, component: `${halden}${line}`, action: 'open' })) }],
  ['nuclear-maintenance-planning', { 'kept at': 5, further: 5 }],
]
/** What is no fault of a unit: a log names the lines of its own session; the grid finds its flows from another first guess, which its own test
 *  measures; and the work schedule has an engine and a test of its own. */
const others = [/\/[^/ ]*log\.whole from is /, /^\/(exercise\/)?halden-four-unit\//, /^\/schedule /]
test.each(tried)('%s, kept and started from what was kept, goes on as it was', async (scenario, more) => {
  const faults = await checkEngine({ definitions, code: MOVED, files, scenario, ...more })
  expect(faults.filter(fault => !others.some(other => other.test(fault)))).toEqual([])
}, 60_000)
