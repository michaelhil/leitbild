// An engine that works in a worker has longer to begin than for a step: some work out at their start what they need later.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import type { Done, Seen } from '@leitbild/scenario'
import { SERVER_LIMITS, type ServerLimits } from '../limits.ts'
import { type Running, one, start, temporary } from './room.ts'

let running: Running | undefined, place: Awaited<ReturnType<typeof temporary>>
beforeEach(async () => { place = await temporary() })
afterEach(async () => { await running?.close(); running = undefined; await place.clean() })

/** It works for `begins` real seconds when it starts, and for `steps` in each step from its second of time on; meanwhile nothing else runs in its worker. */
const LONG = `const works = seconds => { const until = performance.now() + seconds * 1000; while (performance.now() < until) { /* it works */ } }
export const engine = started => {
  works(started.component(started.engine).parameters.begins)
  return { compute: (to, read) => {
    if (to > read.computedTo && to > 1) works(read.component(read.engine).parameters.steps)
    return { variables: { [read.engine]: { counted: to } } }
  } }
}`
const begun = async (begins: number, steps: number, limits: Partial<ServerLimits>) => {
  const define = (name: string, more: object): Promise<unknown> => place.write(`said/try/${name}.json`, JSON.stringify({ form: 'definition/1', name: `try/${name}`, means: 'For this test.', ...more }))
  await define('long', { engine: { code: 'long', moves: [] }, variables: { counted: { is: 0, means: 'the time it has computed to' } }, parameters: { begins: { is: begins, means: 'how long it takes to begin' }, steps: { is: steps, means: 'how long a step takes' } } })
  await define('long room', { contains: { long: { of: 'try/long' }, count: { of: 'try/count' }, desk: { of: 'try/desk' } } })
  await place.write('engines/long/engine.ts', LONG)
  await place.write('engines/long/in-a-worker.md', 'It works long when it begins.')
  running = await start(place.folder, limits)
  const { session } = await running.send(one, { do: 'start', scenario: 'try/long room' }) as Done
  await running.send(one, { do: 'request', session: session!, component: '/desk', action: 'take' })
  return async (component: string): Promise<{ readonly stands: string | undefined; readonly counted: number }> => {
    const { engine, variables } = (await running!.send(one, { do: 'look', session: session!, from: '/desk', component }) as Done).seen as Seen
    return { stands: engine?.stands?.why, counted: Number(variables!.counted) }
  }
}

test('one that takes 12 seconds to begin is waited for, and then steps; a step has 10 seconds, and one that takes longer stands', async () => {
  const { engineHas, engineHasToBegin } = SERVER_LIMITS, look = await begun(12, 3600, { engineHas, engineHasToBegin })
  expect([engineHas, engineHasToBegin]).toEqual([10, 30])
  await running!.pass(0.5)
  const { stands, counted } = await look('/long')
  expect(stands).toBeUndefined(); expect(counted).toBeGreaterThan(0)
  await running!.pass(1)
  expect((await look('/long')).stands).toBe('it was not done within 10 seconds, the most it has here for one step')
}, 60_000)

test('one that takes longer to begin than it has stands and says so, and the other beside it goes on', async () => {
  const look = await begun(3600, 0, { engineHas: 1, engineHasToBegin: 2 })
  expect((await look('/long')).stands).toBe('it was not done within 2 seconds, the most it has here to begin')
  await running!.pass(1)
  expect((await look('/count')).counted).toBeGreaterThan(0.5)
}, 30_000)

test('when its session wakes it has as long to begin as when it was started', async () => {
  const limits = { engineHas: 1, engineHasToBegin: 10 }, look = await begun(2, 0, limits)
  await running!.pass(0.5)
  await running!.close()
  running = await start(place.folder, limits)
  const { stands, counted } = await look('/long')
  expect(stands).toBeUndefined(); expect(counted).toBeGreaterThan(0)
}, 30_000)
