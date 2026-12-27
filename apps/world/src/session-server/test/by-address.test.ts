// What one address may hold of this server (a visitor with no login has a new name for nothing), and how long a session lasts with nobody in
// it. The addresses are made up, as the Host says them, and real time is a number.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import type { Answer, Done } from '@leitbild/scenario'
import { SERVER_LIMITS } from '../limits.ts'
import { type Running, one, start, temporary, two } from './room.ts'

const HERE = '192.0.2.1', THERE = '192.0.2.2', DAY = 24 * 3600
let running: Running, place: Awaited<ReturnType<typeof temporary>>
const begin = async (limits: Parameters<typeof start>[1] = {}): Promise<void> => { running = await start(place.folder, limits) }
beforeEach(async () => { place = await temporary() })
afterEach(async () => { await running.close(); await place.clean() })
const named = (name: string): typeof one => ({ name, sort: 'person' })
const starts = (who: typeof one, from?: string, scenario = 'try/room'): Promise<Answer> => running.send(who, { do: 'start', scenario }, from)
const no = (says: string): object => ({ done: false, because: 'limit', why: expect.stringContaining(says), instead: expect.any(String) })

test('the numbers are those that were decided', async () => {
  await begin()
  expect(SERVER_LIMITS).toMatchObject({ runningOfAddress: 5, socketsOfAddress: 20, runsOnAlone: 600, restsForOne: DAY })
})

test('from one address so many sessions run at once, whatever names they are started under; a resting one that is woken counts', async () => {
  await begin({ runningOfAddress: 2 })
  const session = (await starts(named('a'), HERE) as Done).session!
  expect((await starts(named('b'), HERE)).done).toBe(true)
  expect(await starts(named('c'), HERE)).toMatchObject(no('at most 2 sessions run'))
  // Another address, and a program of this machine that says none, are not held up.
  expect((await starts(named('d'), THERE)).done).toBe(true)
  for (let i = 0; i < 3; i += 1) expect((await starts(named('e'))).done).toBe(true)
  // All rest after two seconds, as the room says. Then there is room again, and the third is one too many also when it is only looked at.
  await running.pass(4)
  for (const name of ['f', 'g']) expect((await starts(named(name), HERE)).done).toBe(true)
  const look = { do: 'look', session }
  expect(await running.send(named('a'), look, HERE)).toMatchObject(no('at most 2 sessions run'))
  expect((await running.send(named('a'), look, THERE)).done).toBe(true)
})

test('from one address so many sessions are started in a day', async () => {
  await begin({ startsOfAddress: 2, startsIn: 3600 })
  for (const name of ['a', 'b']) { expect((await starts(named(name), HERE)).done).toBe(true); await running.pass(4) }
  expect(await starts(named('c'), HERE)).toMatchObject(no('2 sessions are started in 1 hours'))
  expect((await starts(named('c'), THERE)).done).toBe(true)
  await running.pass(3600)
  expect((await starts(named('c'), HERE)).done).toBe(true)
}, 60_000)

test('from one address so many sockets are open, whatever names they are opened under', async () => {
  await begin({ socketsOfAddress: 2 })
  const from = { 'came-from': HERE }, first = await running.socket(named('a'), from)
  await running.socket(named('b'), from)
  expect(await (await running.socket(named('c'), from)).next()).toMatchObject(no('2 sockets'))
  const other = await running.socket(named('c'), { 'came-from': THERE })
  other.send({ do: 'look' })
  expect(await other.next()).toMatchObject({ because: 'message' })
  await first.close()
  const again = await running.socket(named('c'), from)
  again.send({ do: 'look' })
  expect(await again.next()).toMatchObject({ because: 'message' })
})

test('a session whose scenario says that it runs on rests once nobody was in it for so long, and goes on where it was', async () => {
  await place.write('said/try/long.json', JSON.stringify({ form: 'definition/1', name: 'try/long', means: 'It runs on.', of: 'try/room', session: { 'when left': { it: 'runs on' } } }))
  await begin({ runsOnAlone: 60 })
  const session = (await starts(one, HERE, 'try/long') as Done).session!
  const is = async (): Promise<unknown> => ((await running.send(one, { do: 'look' })) as unknown as { seen: { is: string }[] }).seen[0]!.is
  await running.pass(55)
  expect(await is()).toBe('running')
  await running.send(one, { do: 'request', session, component: '/desk', action: 'take' })
  const socket = await running.socket(one)
  socket.send({ do: 'look', session, from: '/desk', component: '/lamp', open: true })
  expect(await socket.next()).toMatchObject({ done: true })
  await running.pass(70)
  expect(await is()).toBe('running')
  await socket.close()
  await running.pass(62)
  expect(await is()).toBe('resting')
  const back = await running.send(one, { do: 'look', session })
  expect(back.done).toBe(true)
  expect(back.time).toBeCloseTo(185, 0)
})

test('a resting session only one person was ever in is gone after a day, and one that others came into after seven', async () => {
  await begin({ restsForOne: 60, restsFor: 600 })
  const alone = (await starts(one) as Done).session!, shared = (await starts(one) as Done).session!
  expect((await running.send(one, { do: 'request', session: alone, component: '/desk', action: 'take' })).done).toBe(true)
  expect((await running.send(two, { do: 'request', session: shared, component: '/desk', action: 'take' })).done).toBe(true)
  await running.pass(4)
  await running.sessions.sweep()
  expect(running.definitions.names('session')).toHaveLength(2)
  // Known also to a server that was started again.
  await running.close(); await begin({ restsForOne: 60, restsFor: 600 })
  await running.pass(70)
  await running.sessions.sweep()
  expect(running.definitions.names('session')).toEqual([`session/${shared}#1`])
  await running.pass(600)
  await running.sessions.sweep()
  expect(running.definitions.names('session')).toEqual([])
})
