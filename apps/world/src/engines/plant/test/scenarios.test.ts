// Each prepared scenario with a unit, with the real plant and the real grid: kept in the middle of what happens in it and started from
// what was kept, the units go on as the session that went on. That their guides lead to the end is tested with all the scenarios.
import { afterAll, expect, test } from 'bun:test'
import { join } from 'node:path'
import { checkEngine, type EngineTried } from '@leitbild/scenario'
import { filesIn } from '../../../session-server/engine-code.ts'
import { codeInWorker, forOneSession } from '../../../session-server/in-worker.ts'
import { ENGINES } from '../../../scenarios/test/engines.ts'
import { start, store } from './definitions.ts'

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
  ['nuclear-maintenance-planning', { 'kept at': 5, further: 5, requests: [{ time: 2, component: '/schedule', action: 'work out' }] }],
]
/** What is no fault of a unit: a log names the lines of its own session. */
const others = [/\/([^/ ]*log|curves)\.whole from is /]
test.each(tried)('%s, kept and started from what was kept, goes on as it was', async (scenario, more) => {
  const faults = await checkEngine({ definitions, code: ENGINES, files, scenario, ...more })
  expect(faults.filter(fault => !others.some(other => other.test(fault)))).toEqual([])
}, 60_000)

test('four units of one session compute in one worker, and are as they are with none', async () => {
  const path = new URL('../engine.ts', import.meta.url).href, Real = globalThis.Worker
  let workers = 0
  globalThis.Worker = class extends Real { constructor(...given: ConstructorParameters<typeof Real>) { super(...given); workers += 1 } } as typeof Real
  try {
    const run = async (name: string, more: object) => {
      const { session, act, pass, at } = await start(definitions, 'halden-normal-operation', name, '/desk', { ...ENGINES, ...more }, files)
      await act('/', 'set', { session: { speed: 1 } }); await pass(2)
      await act('/halden-3/plant/rcp-a', 'stop'); await pass(4)
      const all = await Promise.all([1, 2, 3, 4].flatMap(unit => ['reactor', 'plant/rcp-a', 'plant/sg-b', 'alarms'].map(part => at(`/halden-${unit}/${part}`))))
      await act('/', 'end')
      expect(session).toBeDefined()
      return all
    }
    const shared = await run('try-1', forOneSession({ plant: codeInWorker(path, 60) }))
    expect(workers).toBe(1)
    expect(shared).toEqual(await run('try-2', {}))
    expect(workers).toBe(1)
  } finally { globalThis.Worker = Real }
}, 60_000)
