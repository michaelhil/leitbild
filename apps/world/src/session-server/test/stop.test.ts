// The program is stopped by a real signal, and every session rests; ended hard, it starts again.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { Done } from '@leitbild/scenario'
import { freePort, program } from './program.ts'
import { one, temporary } from './room.ts'

let place: Awaited<ReturnType<typeof temporary>>, runs: Awaited<ReturnType<typeof program>> | undefined
beforeEach(async () => { place = await temporary() })
afterEach(async () => { await runs?.kill().catch(() => undefined); await place.clean() })

test('on a stop signal every session rests, and goes on when the program is started again', async () => {
  const port = await freePort()
  // What is set beside the sessions holds in the program.
  await place.write('data/limits.json', '{"components": 5000, "requests": null}')
  runs = await program(place.folder, port)
  const { session } = await runs.send(one, { do: 'start', scenario: 'horten-moss-ferry' }) as Done
  await runs.send(one, { do: 'request', session: session!, component: '/desk', action: 'take' })
  await runs.send(one, { do: 'request', session: session!, component: '/', action: 'set', from: '/desk', with: { session: { speed: 60 } } })
  await Bun.sleep(700)
  const before = await runs.send(one, { do: 'look', session: session!, from: '/desk', component: '/' }) as Done
  expect(before.time!).toBeGreaterThan(10)
  const { limits } = (before.seen as { session: { limits: object } }).session
  expect(limits).toMatchObject({ components: 5000, lines: 50_000 })
  expect(limits).not.toHaveProperty('requests')
  expect(await runs.stop()).toBe(0)
  expect(await runs.words()).not.toContain('could not')
  expect(existsSync(join(place.folder, 'data', 'definitions', 'session', `${session}#1.json`))).toBe(true)

  runs = await program(place.folder, port)
  expect(await runs.send(one, { do: 'look' })).toMatchObject({ seen: [{ name: session, is: 'resting', roles: ['/desk'] }] })
  const after = await runs.send(one, { do: 'look', session: session!, from: '/desk', component: '/' }) as Done
  expect(after).toMatchObject({ done: true, seen: { session: { speed: 60 } } })
  expect(after.time!).toBeGreaterThanOrEqual(before.time!)
  expect(await runs.stop()).toBe(0)
}, 60_000)
