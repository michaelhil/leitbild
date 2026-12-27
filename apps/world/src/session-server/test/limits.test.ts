// The limits of a session, as this server says them (68): a look at "/" tells them, and what would pass one is refused and says which.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import type { Answer, Data, Done, Named } from '@leitbild/scenario'
import { SESSION_LIMITS } from '../limits.ts'
import { type Running, one, start, temporary, two } from './room.ts'

let running: Running, place: Awaited<ReturnType<typeof temporary>>, session: string
beforeEach(async () => {
  place = await temporary(), running = await start(place.folder)
  session = (await running.send(one, { do: 'start', scenario: 'try/room' }) as Done).session!
  await running.send(one, { do: 'request', session, component: '/desk', action: 'take' })
})
afterEach(async () => { await running.close(); await place.clean() })
/** Sent past the server's own limit of one message, which the tests hold lower. */
const request = (component: string, action: string, sent: Named<Data>): Promise<Answer> =>
  running.sessions.send(one, { do: 'request', session, from: '/desk', component, action, with: sent })

test('a look at "/" tells the limits as they hold', async () => {
  expect(await running.send(one, { do: 'look', session, from: '/desk', component: '/' })).toMatchObject({ seen: { session: { limits: SESSION_LIMITS } } })
})

test('what would pass a limit is refused, and the refusal says the limit', async () => {
  const no = (says: string): object => ({ done: false, because: 'limit', why: expect.stringContaining(says) })
  expect(await request('/', 'set', { session: { speed: 61 } })).toMatchObject(no('60'))
  expect(await request('/', 'keep', { as: 'agent/one/a', means: 'x'.repeat(10_001) })).toMatchObject(no('10000'))
  expect(await request('/lamp', 'set', { parameters: { bright: Array.from({ length: 101 }, () => 'x'.repeat(9_999)) } })).toMatchObject(no('1000000'))
  // A room in a room, and so on: further in than the server lets.
  let use: Named<Data> = { of: 'try/room' }
  for (let i = 0; i < 12; i += 1) use = { of: 'try/room', contains: { inner: use } }
  expect(await request('/', 'take in', { name: 'deep', ...use })).toMatchObject(no('12'))
  const many = Object.fromEntries(Array.from({ length: 5_001 }, (_, i) => [`r${i}`, { of: 'try/room' }]))
  expect(await request('/', 'take in', { name: 'many', of: 'try/room', contains: many })).toMatchObject(no('20000'))
})

test('an agent sends at most so many requests in so many real seconds, and may look all the while', async () => {
  const { requests, 'requests in': within } = SESSION_LIMITS, set = (): Promise<Answer> => request('/lamp', 'set', { parameters: { bright: 1 } })
  for (let i = 1; i < requests; i += 1) expect((await set()).done).toBe(true)
  expect(await set()).toMatchObject({ done: false, because: 'limit', why: expect.stringContaining(`${requests} requests in ${within} seconds`) })
  expect((await running.send(one, { do: 'look', session, from: '/desk', component: '/lamp' })).done).toBe(true)
  await running.pass(within + 1)
  expect((await set()).done).toBe(true)
})

test('an agent looks at most so many times in so many real seconds, and has at most so many sockets open; others go on', async () => {
  await running.close()
  running = await start(place.folder, { looksOfOne: 5, socketsOfOne: 2 })
  const look = (who = one): Promise<Answer> => running.send(who, { do: 'look at definitions', name: 'try/lamp' })
  for (let i = 0; i < 5; i += 1) expect((await look()).done).toBe(true)
  expect(await look()).toMatchObject({ done: false, because: 'limit', why: expect.stringContaining('5 times in 10 seconds') })
  expect((await look(two)).done).toBe(true)
  await running.pass(11)
  expect((await look()).done).toBe(true)

  const first = await running.socket(one)
  await running.socket(one)
  expect(await (await running.socket(one)).next()).toMatchObject({ done: false, because: 'limit', why: expect.stringContaining('2 sockets') })
  await first.close()
  const again = await running.socket(one)
  again.send({ do: 'look' })
  expect(await again.next()).toMatchObject({ because: 'message' })
})
