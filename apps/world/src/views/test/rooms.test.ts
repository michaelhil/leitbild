// What a room of another site stands on that shows sessions on its screens: a session that rests is woken by a look, the names of requests
// count in one session, a session's name has one form, and the scenarios that such rooms start have the role and the part they name.
import { afterAll, beforeAll, expect, test } from 'bun:test'
import type { Done, Seen } from '@leitbild/scenario'
import { people } from '../../scenarios/test/run-through.ts'
import { type Running, one, start, temporary } from '../../session-server/test/room.ts'

let running: Running, place: Awaited<ReturnType<typeof temporary>>
beforeAll(async () => { place = await temporary(), running = await start(place.folder) })
afterAll(async () => { await running.close(); await place.clean() })
const begun = async (): Promise<string> => { const { session } = await running.send(one, { do: 'start', scenario: 'try/room' }) as Done; await running.send(one, { do: 'request', session: session!, component: '/desk', action: 'take' }); return session! }
const isNow = async (session: string): Promise<unknown> => (((await running.send(one, { do: 'look' })) as Done).seen as unknown as { readonly name: string; readonly is: string }[]).find(({ name }) => name === session)?.is
const LOOK = { do: 'look', from: '/desk', component: '/lamp' } as const

test('a look wakes a session that rests, answered once or held open, and only an open one keeps it awake', async () => {
  const session = await begun()
  await running.pass(4)
  expect(await isNow(session)).toBe('resting')
  expect(await running.send(one, { ...LOOK, session })).toMatchObject({ done: true, seen: { name: '/lamp' } })
  expect(await isNow(session)).toBe('running')
  await running.pass(4)
  expect(await isNow(session)).toBe('resting')
  const socket = await running.socket(one)
  socket.send({ ...LOOK, session, open: true })
  expect(await socket.next()).toMatchObject({ done: true })
  await running.pass(4)
  expect(await isNow(session)).toBe('running')
  await socket.close()
})
test('the name of a request counts in its session: the same name is another request in the next', async () => {
  const both = [await begun(), await begun()], bright = async (session: string) => ((await running.send(one, { ...LOOK, session })) as Done & { readonly seen: Seen }).seen.parameters?.bright
  const set = (session: string, to: number) => running.send(one, { do: 'request', session, from: '/desk', component: '/lamp', action: 'set', with: { parameters: { bright: to } }, once: 'in-1' })
  for (const session of both) expect(await set(session, 60)).toMatchObject({ done: true })
  expect(await Promise.all(both.map(bright))).toEqual([60, 60])
  // In the one session it is carried out once.
  await set(both[0]!, 60)
  expect(await set(both[0]!, 70)).toMatchObject({ done: false, because: 'message' })
  expect(await bright(both[0]!)).toBe(60)
})
test('the name of a session is sixteen signs in four groups', async () => {
  for (const name of [await begun(), await begun()]) expect(name).toMatch(/^[0-9a-hjkmnp-tv-z]{4}(-[0-9a-hjkmnp-tv-z]{4}){3}$/)
})
test.each(['halden-offsite-power-restoration', 'halden-cold-leg-recirculation', 'halden-emergency', 'nordland-corridor-security', 'nordic-frequency-event', 'supply-run'])('%s has /instructor and /exercise', name => {
  expect(Object.keys(people.get(name)?.contains ?? {})).toEqual(expect.arrayContaining(['instructor', 'exercise']))
})
test('halden-normal-operation has neither: its units stand in the scenario itself, and /desk may change all of it', () => {
  const { contains = {} } = people.get('halden-normal-operation')!
  expect([contains.instructor, contains.exercise, contains['halden-1']?.of, contains.desk?.of, contains.desk?.role]).toEqual([undefined, undefined, 'plant/unit', 'people/desk', undefined])
  expect(people.get('people/desk')?.role?.changes).toEqual(['.'])
})
