// A session that runs is written from time to time, and a server that ended hard goes on from that (78). A slow engine holds up no other.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { cp } from 'node:fs/promises'
import { join } from 'node:path'
import type { Answer, Data, Done, Named } from '@leitbild/scenario'
import { SERVER_LIMITS } from '../limits.ts'
import { REAL, type Running, ada, one, start, temporary, two } from './room.ts'

let running: Running, place: Awaited<ReturnType<typeof temporary>>
beforeEach(async () => { place = await temporary(), running = await start(place.folder) })
afterEach(async () => { await running.close(); await place.clean() })

const request = (session: string, component: string, action: string, more: object = {}, on = running): Promise<Answer> => on.send(one, { do: 'request', session, component, action, ...more })
const begun = async (scenario: string, on = running): Promise<string> => {
  const { session } = await on.send(one, { do: 'start', scenario }) as Done
  expect((await request(session!, '/desk', 'take', {}, on)).done).toBe(true)
  return session!
}
const set = (session: string, to: number): Promise<Answer> => request(session, '/lamp', 'set', { from: '/desk', with: { parameters: { bright: to } } })
/** A server on what lies on disk now, as after a hard end: nothing rested, and nothing was told. */
const afterHardEnd = async (source?: string): Promise<Running> => {
  const folder = join(place.folder, 'after')
  await cp(join(place.folder, 'data'), join(folder, 'data'), { recursive: true })
  return start(folder, {}, source)
}
const every = SERVER_LIMITS.writtenEvery

test('a session with a look open runs on when it is written, and is there after a hard end', async () => {
  const session = await begun('try/room'), socket = await running.socket(one), look = { do: 'look', session, from: '/desk', component: '/lamp' }
  await set(session, 60)
  socket.send({ ...look, open: true })
  await socket.next()
  await running.pass(every - 5)
  expect(running.definitions.names('session')).toEqual([])
  await running.pass(10)
  expect(running.definitions.names('session')).toEqual([`session/${session}#1`])
  await set(session, 70)
  let last = await socket.next()
  while (last.done && (last.seen as unknown as Named<Data>).parameters === undefined) last = await socket.next()
  expect(last).toMatchObject({ done: true, seen: { parameters: { bright: 70 } } })

  const after = await afterHardEnd()
  expect(await after.send(one, { do: 'look' })).toMatchObject({ seen: [{ name: session, is: 'resting', roles: ['/desk'] }] })
  const back = await after.send(one, look) as Done
  expect(back).toMatchObject({ done: true, seen: { parameters: { bright: 60 } }, written: [{ action: 'set' }] })
  expect(back.time!).toBeGreaterThan(every - 1)
  await after.close()

  // Written again it takes the place of what was there, and an end takes it away.
  await running.pass(every)
  expect(running.definitions.names('session')).toEqual([`session/${session}#2`])
  await request(session, '/', 'end')
  expect(running.definitions.names('session')).toEqual([])
  expect(running.told).toEqual([])
  await socket.close()
})

test('where nothing passed in a session it is not written again', async () => {
  const session = await begun('try/room'), socket = await running.socket(one)
  await request(session, '/', 'set', { from: '/desk', with: { session: { speed: 0 } } })
  socket.send({ do: 'look', session, from: '/desk', component: '/lamp', open: true })
  await socket.next()
  await running.pass(3 * every)
  expect(running.definitions.names('session')).toEqual([`session/${session}#1`])
  await socket.close()
})

test('a session is written while a request is held open, which goes on, and its socket carries the next', async () => {
  await running.close()
  running = await start(place.folder, {}, REAL)
  const session = await begun('horten-moss-ferry'), bridge = '/ferry/bridge', helm = await running.socket(one)
  // It is taken over on open water.
  const speed = (to: number): Promise<Answer> => request(session, '/', 'set', { from: '/desk', with: { session: { speed: to } } })
  await speed(60); await running.pass(12)
  await request(session, bridge, 'take'); await speed(1)
  const steer = async (course: number): Promise<Answer> => {
    helm.send({ do: 'request', session, from: bridge, component: '/ferry', action: 'steer', with: { course, speed: 10 }, once: 'helm', open: true })
    return helm.next()
  }
  expect(await steer(80)).toMatchObject({ done: true })
  await running.pass(every + 5)
  expect(running.definitions.names('session')).toEqual([`session/${session}#1`])
  expect(await steer(85)).toMatchObject({ done: true, now: { variables: { 'ordered course': 85 } } })
  const after = await afterHardEnd(REAL)
  expect(await after.send(one, { do: 'look', session, from: '/desk', component: '/ferry' })).toMatchObject({ done: true, seen: { variables: { 'ordered course': 80 } } })
  await after.close()
  // The same socket carries the next: this one ends, another is opened, and one that does not stay open goes between; each has its answer.
  const steers = { do: 'request', session, from: bridge, component: '/ferry', action: 'steer' }
  helm.send({ ...steers, with: { course: 85, speed: 10 }, once: 'helm' })
  helm.send({ ...steers, with: { course: 95, speed: 10 } })
  helm.send({ ...steers, with: { course: 100, speed: 10 }, once: 'next', open: true })
  helm.send({ do: 'look', session, from: bridge, component: '/ferry', open: true })
  const [ended, plain, next, look] = [await helm.next(), await helm.next(), await helm.next(), await helm.next()] as Done[]
  expect([plain, next]).toMatchObject([95, 100].map(course => ({ done: true, now: { variables: { 'ordered course': course } } })))
  expect(look).toMatchObject({ done: false, because: 'message' })
  // What is open has no line yet: closed, it has.
  const written = async (): Promise<unknown[]> => ((await running.send(one, { do: 'look', session, from: '/desk', component: '/ferry', since: ended!.n! - 1 }) as Done).written ?? []).flatMap(line => (line.action === 'steer' ? [line.with!.course!] : []))
  expect(await written()).toEqual([85, 95])
  await helm.close()
  expect(await written()).toEqual([85, 95, 100])
}, 30_000)

test('the ferry sails on where it was written, with the lines of its log', async () => {
  await running.close()
  running = await start(place.folder, {}, REAL)
  const session = await begun('horten-moss-ferry'), socket = await running.socket(one)
  await request(session, '/', 'set', { from: '/desk', with: { session: { speed: 10 } } })
  socket.send({ do: 'look', session, from: '/desk', component: '/ferry', open: true })
  await running.pass(every + 5)
  const after = await afterHardEnd(REAL), of = async (component: string, on: Running): Promise<Done> => await on.send(one, { do: 'look', session, from: '/desk', component, since: 0 }) as Done
  const back = await of('/ferry', after), log = (await of('/log', after)).written!.filter(line => line.variables !== undefined), was = (await of('/log', running)).written!.filter(line => line.variables !== undefined)
  expect(back.time!).toBeGreaterThan(10 * every - 20)
  expect(back).toMatchObject({ done: true, seen: { variables: { does: 'sails' } } })
  expect(log.length).toBeGreaterThan(20)
  expect(log).toEqual(was.slice(0, log.length))
  expect([...running.told, ...after.told]).toEqual([])
  await after.close(); await socket.close()
}, 60_000)

test('a session on disk that cannot be read holds up no other', async () => {
  const session = await begun('try/room')
  await running.pass(every + 5)
  const damaged = join('after', 'data', 'definitions', 'session', 'half#1.json')
  await place.write(damaged, '{"form": "defin')
  const after = await afterHardEnd()
  expect(await after.send(one, { do: 'look' })).toMatchObject({ seen: [{ name: session }] })
  expect(after.told).toEqual([expect.stringContaining('the session half cannot be read')])
  await after.close()
})

test('a slow engine that waits holds up no other session, and what is asked of its own waits for it', async () => {
  const [slow, other] = [await begun('try/slow room'), await begun('try/room')], done: string[] = []
  await request(slow, '/slow', 'set', { from: '/desk', with: { parameters: { seconds: 0.5 } } })
  const passed = running.pass(0.1).then(() => done.push('the time'))
  await Bun.sleep(20)
  const own = request(slow, '/desk', 'leave').then(() => done.push('its own'))
  expect(await running.send(two, { do: 'look at definitions', name: 'try/lamp' })).toMatchObject({ done: true })
  expect(await set(other, 60)).toMatchObject({ done: true })
  done.push('the other')
  await Promise.all([passed, own])
  expect(done[0]).toBe('the other')
})

test('an engine that works on and lets nothing else run is told to whoever runs the server', async () => {
  const session = await begun('try/slow room')
  await request(session, '/slow', 'set', { from: '/desk', with: { parameters: { seconds: 0.3, holds: true } } })
  await running.pass(0.3)
  expect(running.told).toEqual([expect.stringContaining('the engine /slow with the code "slow" worked for 0.3 seconds')])
})

test('after the server started anew, whoever does not come back within ten minutes has left its role', async () => {
  const session = await begun('try/room')
  await running.send(ada, { do: 'request', session, component: '/chair', action: 'take' })
  await running.pass(every + 5)
  const after = await afterHardEnd(), socket = await after.socket(one), look = { do: 'look', session }
  const taken = async (): Promise<unknown> => ((await after.send(one, { do: 'look' }) as unknown as { seen: { roles: string[] }[] }).seen[0]!.roles)
  socket.send({ ...look, from: '/desk', component: '/lamp', open: true })
  await socket.next()
  await after.pass(SERVER_LIMITS.backWithin - 1)
  expect(await after.send(ada, { do: 'look' })).toMatchObject({ seen: [{ roles: ['/chair'] }] })
  await after.pass(2)
  expect(await after.send(ada, { do: 'look' })).toMatchObject({ seen: [] })
  expect(await taken()).toEqual(['/desk'])
  await socket.close(); await after.close()
})
