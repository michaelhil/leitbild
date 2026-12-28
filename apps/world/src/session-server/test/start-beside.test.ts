// A town with traffic starts beside a session that runs: its engine works for seconds, and the other loses none of its time.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import type { Done } from '@leitbild/scenario'
import { REAL, type Running, one, start, temporary, two } from './room.ts'

let running: Running, place: Awaited<ReturnType<typeof temporary>>
// By the real clock, with ticks as in the program: this is what the test is about.
beforeEach(async () => { place = await temporary(), running = await start(place.folder, {}, REAL, true) }, 60_000)
afterEach(async () => { await running.close(); await place.clean() })

test('while halden-emergency starts, the ferry of another session sails on by the clock', async () => {
  const { session } = await running.send(one, { do: 'start', scenario: 'horten-moss-ferry' }) as Done
  const request = (component: string, action: string, more: object = {}) => running.send(one, { do: 'request', session: session!, component, action, ...more })
  expect(await request('/desk', 'take')).toMatchObject({ done: true })
  expect(await request('/', 'set', { from: '/desk', with: { session: { speed: 1 } } })).toMatchObject({ done: true })
  /** How far the clock is ahead of the session's time, in seconds: it grows by what the session stood still. */
  const behind = async (): Promise<number> => {
    const { time } = await running.send(one, { do: 'look', session: session!, from: '/desk', component: '/ferry' }) as Done
    return performance.now() / 1000 - time!
  }
  await Bun.sleep(500)
  const before = await behind(), started = await running.send(two, { do: 'start', scenario: 'halden-emergency' })
  expect(started).toMatchObject({ done: true }); expect(started).not.toHaveProperty('faults')
  // A session makes up for at most a quarter of a second that it stood still. With the traffic's work on the server's own thread it lost over four.
  expect(await behind() - before).toBeLessThan(1)
  expect(running.told).toEqual([])
}, 60_000)
