// The scenario of the ferry through the server: started, its bridge taken, looked at and steered over sockets, kept, ended, and
// started again from what was kept.
import { afterAll, beforeAll, expect, test } from 'bun:test'
import type { Answer, Data, Done, Named } from '@leitbild/scenario'
import { REAL, type Running, ada, one, start, temporary, two } from './room.ts'

let running: Running, place: Awaited<ReturnType<typeof temporary>>
beforeAll(async () => { place = await temporary(), running = await start(place.folder, {}, REAL) }, 60_000)
afterAll(async () => { await running.close(); await place.clean() })
type Ferry = { readonly time: number; readonly seen: { readonly variables: Named<Data> } }
const BRIDGE = '/ferry/bridge'

test('the ferry is started, taken over, watched and steered over sockets, kept in mid-crossing, and ended', async () => {
  expect(await running.send(one, { do: 'look at definitions', word: 'ferry Oslofjord' })).toMatchObject({ seen: [{ name: 'horten-moss-ferry#1' }] })
  const started = await running.send(one, { do: 'start', scenario: 'horten-moss-ferry' }) as Done, session = started.session!
  expect(started).toMatchObject({ done: true, seen: { of: 'horten-moss-ferry#1' } }); expect(started).not.toHaveProperty('faults')
  const request = (component: string, action: string, more: object = {}): Promise<Answer> => running.send(one, { do: 'request', session, component, action, ...more })
  const ferry = async (in_ = session, from = '/desk'): Promise<Ferry> => await running.send(one, { do: 'look', session: in_, from, component: '/ferry' }) as unknown as Ferry
  expect(await request('/desk', 'take')).toMatchObject({ done: true })
  expect(await request('/', 'set', { from: '/desk', with: { session: { speed: 60 } } })).toMatchObject({ done: true })
  await running.pass(12)
  expect((await ferry()).seen.variables.does).toBe('sails')

  expect(await request(BRIDGE, 'take')).toMatchObject({ done: true })
  expect(await running.send(ada, { do: 'request', session, component: BRIDGE, action: 'take' })).toMatchObject({ done: false, because: 'role' })
  expect(await request('/', 'set', { from: '/desk', with: { session: { speed: 1 } } })).toMatchObject({ done: true })

  const look = await running.socket(one), helm = await running.socket(one)
  look.send({ do: 'look', session, from: BRIDGE, component: '/ferry', open: true })
  expect(await look.next()).toMatchObject({ done: true, seen: { name: '/ferry', of: 'sea/car-ferry#1', variables: { heading: expect.any(Number) } } })
  const steer = async (course: number): Promise<void> => {
    helm.send({ do: 'request', session, from: BRIDGE, component: '/ferry', action: 'steer', with: { course, speed: 10 }, once: 'helm', open: true })
    expect(await helm.next()).toMatchObject({ done: true, now: { variables: { 'ordered course': course } } })
  }
  for (const course of [80, 85]) { await steer(course); await running.pass(5) }
  // What does not fit changes nothing, and a look needs another socket.
  helm.send({ do: 'request', session, from: BRIDGE, component: '/ferry', action: 'steer', with: { course: 400 }, once: 'helm', open: true })
  expect(await helm.next()).toMatchObject({ done: false, because: 'data' })
  helm.send({ do: 'look', session, from: BRIDGE, component: '/ferry', open: true })
  expect(await helm.next()).toMatchObject({ done: false, because: 'message' })
  await steer(90); await running.pass(5)
  // The look is told each order, and the heading as it comes round.
  let ordered: Data | undefined
  while (ordered !== 90) ordered = ((await look.next()) as unknown as { seen?: { variables?: Named<Data> } }).seen?.variables?.['ordered course'] ?? ordered
  // Longer than the bridge waits for one who has left it: what is open counts as being there.
  await running.pass(40)
  expect((await ferry()).seen.variables).toMatchObject({ does: 'hand', 'ordered course': 90 })
  await helm.close(); await look.close()

  // The request that stayed open is one line, with the last that was sent (105).
  const { written } = await running.send(one, { do: 'look', session, from: '/desk', component: '/ferry' }) as unknown as { written: { action: string; with: object }[] }
  expect(written.filter(line => line.action === 'steer')).toMatchObject([{ with: { course: 90, speed: 10 } }])
  expect(await request('/', 'keep', { from: '/desk', with: { as: 'agent/one/half way', means: 'The ferry in mid-crossing.' } })).toMatchObject({ done: true })
  const before = await ferry()
  expect(await request('/', 'end')).toMatchObject({ done: true, stays: ['agent/one/half way#1'] })
  expect(running.definitions.names('session')).toEqual([])

  const again = await running.send(one, { do: 'start', scenario: 'agent/one/half way' }) as Done
  expect(again).not.toHaveProperty('faults')
  await running.send(one, { do: 'request', session: again.session!, component: '/desk', action: 'take' })
  expect((await ferry(again.session!)).time).toBeCloseTo(before.time, 5)
  expect(running.told).toEqual([])
}, 30_000)

for (const how of ['by name', 'by the calendar'] as const) test(`whoever holds the helm and is let out ${how} has lost it at once, and the ferry sails by itself again`, async () => {
  const { session } = await running.send(one, { do: 'start', scenario: 'horten-moss-ferry' }) as Done
  const request = (who: typeof one, component: string, action: string, more: object = {}): Promise<Answer> => running.send(who, { do: 'request', session: session!, component, action, ...more })
  const rights = (action: string, sent: Named<Data>): Promise<Answer> => running.send(one, { do: 'request', name: `session/${session}`, action, with: sent })
  // Only who has come once can be let in by name.
  expect(await running.send(two, { do: 'look', session: session! })).toMatchObject({ done: true })
  expect(await rights('let out', { who: 'everybody' })).toMatchObject({ done: true })
  const until = new Date(Date.now() + 86_400_000).toISOString().replace(/\.\d+Z$/, 'Z')
  expect(await rights('let in', { who: 'person two', may: 'change', ...(how === 'by name' ? {} : { until }) })).toMatchObject({ done: true })
  expect(await request(two, BRIDGE, 'take')).toMatchObject({ done: true })
  expect(await request(one, '/desk', 'take')).toMatchObject({ done: true })
  // Only on open water does it let itself be steered.
  for (const speed of [60, 1]) { expect(await request(one, '/', 'set', { from: '/desk', with: { session: { speed } } })).toMatchObject({ done: true }); await running.pass(speed === 60 ? 12 : 1) }
  const helm = await running.socket(two), steer = (course: number): void => helm.send({ do: 'request', session: session!, from: BRIDGE, component: '/ferry', action: 'steer', with: { course, speed: 10 }, once: 'helm', open: true })
  const ferry = async () => await running.send(one, { do: 'look', session: session!, from: '/desk', component: '/ferry' }) as unknown as Ferry & { written: { action: string; with: object }[] }
  steer(80); expect(await helm.next()).toMatchObject({ done: true }); await running.pass(1)
  expect((await ferry()).seen.variables).toMatchObject({ does: 'hand', 'ordered course': 80 })

  if (how === 'by name') expect(await rights('let out', { who: 'person two' })).toMatchObject({ done: true })
  else running.later(86_500)
  await running.pass(1)
  // It is written down as over, and the next change of it is refused like anything else from outside.
  expect((await ferry()).written.filter(line => line.action === 'steer')).toMatchObject([{ with: { course: 80 } }])
  expect((await ferry()).seen.variables).toMatchObject({ does: 'sails', 'ordered course': null })
  steer(200); expect(await helm.next()).toMatchObject({ done: false, because: 'role' })
  await running.pass(1)
  expect((await ferry()).seen.variables).toMatchObject({ does: 'sails', 'ordered course': null })
  expect(await request(one, BRIDGE, 'take')).toMatchObject({ done: true })
}, 60_000)
