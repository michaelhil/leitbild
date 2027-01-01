// A session of a scenario with no engine, over HTTP and over a socket: started, looked at, changed, kept, rested, gone on with, ended.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { type Answer, type Done, checkAnswer } from '@leitbild/scenario'
import { type Running, ada, one, proofOf, start, temporary, two } from './room.ts'

let running: Running, place: Awaited<ReturnType<typeof temporary>>
beforeEach(async () => { place = await temporary(), running = await start(place.folder) })
afterEach(async () => { await running.close(); await place.clean() })
const again = async (): Promise<void> => { await running.close(); running = await start(place.folder) }

const begun = async (): Promise<string> => {
  const answer = await running.send(one, { do: 'start', scenario: 'try/room' })
  if (!answer.done) throw new Error(answer.why)
  expect((await running.send(one, { do: 'request', session: answer.session!, component: '/desk', action: 'take' })).done).toBe(true)
  return answer.session!
}
const bright = (session: string): Promise<Answer> => running.send(one, { do: 'look', session, from: '/desk', component: '/lamp' })
const set = (session: string, to: number): Promise<Answer> => running.send(one, { do: 'request', session, from: '/desk', component: '/lamp', action: 'set', with: { parameters: { bright: to } } })

test('a session is started, looked at, changed, rested, gone on with and ended', async () => {
  const session = await begun()
  expect(session).toMatch(/^[a-z0-9]{4}(-[a-z0-9]{4}){3}$/)
  expect(checkAnswer(await running.send(one, { do: 'look', session })).data).toMatchObject({ done: true, seen: [{ name: '/desk' }, { name: '/chair' }] })
  expect(await set(session, 60)).toMatchObject({ done: true, now: { parameters: { bright: 60 } }, was: { parameters: { bright: 40 } } })
  expect(await set(session, 600)).toMatchObject({ done: false, because: 'data' })

  await running.pass(1)
  expect(await running.send(one, { do: 'look' })).toMatchObject({ done: true, seen: [{ name: session, scenario: 'try/room#1', is: 'running', roles: ['/desk'] }] })
  await running.pass(3)
  expect(await running.send(one, { do: 'look' })).toMatchObject({ seen: [{ name: session, is: 'resting' }] })
  // It goes on by a look: the same name, the role, the lines, and a time that stood while it rested.
  const back = await bright(session) as Done
  expect(back).toMatchObject({ done: true, seen: { parameters: { bright: 60 } }, written: [{ action: 'set', by: 'person one' }, { action: 'set' }] })
  expect(back.time!).toBeCloseTo(2, 5)

  expect(await running.send(one, { do: 'request', session, component: '/', action: 'end' })).toMatchObject({ done: true })
  expect(await bright(session)).toMatchObject({ done: false, because: 'name' })
  expect(await running.send(one, { do: 'look' }) as object).toEqual({ done: true, seen: [], 'keeps under': 'agent/one' })
  expect(running.definitions.names('session')).toEqual([])
  expect(running.told).toEqual([])
})

test('sessions are held one beside the other, and an agent is told its own', async () => {
  const first = await begun(), second = await begun()
  await set(first, 70)
  expect(await bright(second)).toMatchObject({ seen: { parameters: { bright: 40 } } })
  expect(await running.send(two, { do: 'look' })).toMatchObject({ seen: [] })
  expect((await running.send(two, { do: 'request', session: second, component: '/desk', action: 'take' })).done).toBe(true)
  expect(await running.send(two, { do: 'look' })).toMatchObject({ seen: [{ name: second, roles: ['/desk'] }] })
  await running.send(two, { do: 'request', session: second, component: '/desk', action: 'leave' })
  expect(await running.send(two, { do: 'look' })).toMatchObject({ seen: [] })
  // An AI keeps under the name of the person it comes for (84).
  expect(await running.send(ada, { do: 'look' }) as object).toMatchObject({ seen: [], 'keeps under': 'agent/one' })
  expect((await running.send(two, { do: 'request', session: first, component: '/', action: 'end' })).done).toBe(false)
})

test('the code of an engine is found by the name of its folder, and computes while real time passes', async () => {
  const { session } = await running.send(one, { do: 'start', scenario: 'try/engine room' }) as Done
  await running.send(one, { do: 'request', session: session!, component: '/desk', action: 'take' })
  await running.pass(2)
  const { seen } = await running.send(one, { do: 'look', session: session!, from: '/desk', component: '/count' }) as unknown as { seen: { variables: { counted: number }; engine: object } }
  expect(seen.engine).not.toHaveProperty('stands')
  expect(seen.variables.counted).toBeCloseTo(2, 5)
})

test('who sent a message is said by the proof alone', async () => {
  const session = await begun(), post = (headers: { [name: string]: string }): Promise<Response> => fetch(`http://${running.at}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: '{"do":"look"}' })
  expect((await post({})).status).toBe(401)
  expect((await post({ authorization: 'Bearer bm8.bm8' })).status).toBe(401)
  expect((await post({ authorization: await proofOf(one) })).status).toBe(200)
  expect(await running.send(one, { do: 'look', session, by: 'person two' })).toMatchObject({ done: false, because: 'message' })
  expect(await running.send(ada, { do: 'request', session, component: '/chair', action: 'take' })).toMatchObject({ done: true })
})

test('whether it runs, and the files of the map, are told with no proof, and nothing else is', async () => {
  const site = `http://${running.at.split('/')[0]}`, ask = async (path: string): Promise<[number, string]> => { const back = await fetch(site + path); return [back.status, await back.text()] }
  expect(await ask('/health')).toEqual([200, '{"status":"ok"}'])
  expect(await ask('/views/map/style.json')).toEqual([200, '/views/map/style.json'])
  for (const path of ['/', '/map/style.json', '/views/scenario/', '/health/more']) expect((await ask(path))[0]).toBe(404)
})

test('what is too long or not understood is refused, and the answer says so', async () => {
  expect(await running.send(one, { do: 'look', session: 'x'.repeat(30_000) })).toMatchObject({ done: false, because: 'limit' })
  expect(await running.send(one, { do: 'dance' })).toMatchObject({ done: false, because: 'message' })
  expect(await running.send(one, { do: 'look', session: 'nobody' })).toMatchObject({ done: false, because: 'name' })
  // Of many faults the first are told, and how many more there are.
  const many = await running.send(one, { do: 'request', session: 'nobody', from: '/desk', component: '/', action: 'take in', with: { name: 'lamp', of: 'try/lamp', connected: Array.from({ length: 30 }, () => 1) } })
  expect(many).toMatchObject({ done: false, because: 'message', why: expect.stringMatching(/connected\[19\]: [^;]*; and 10 more\.$/) })
  expect(await running.send(one, { do: 'start', scenario: 'try/nothing' })).toMatchObject({ done: false, because: 'name' })
})

test('what is kept under an agent\'s name is found, started and taken away', async () => {
  const session = await begun()
  await set(session, 60)
  const keep = (as: string): Promise<Answer> => running.send(one, { do: 'request', session, from: '/desk', component: '/', action: 'keep', with: { as, means: 'The room, bright.' } })
  expect(await keep('agent/one/bright room')).toMatchObject({ done: true })
  await again()
  expect(await running.send(one, { do: 'look at definitions', name: 'agent' })).toMatchObject({ seen: [{ name: 'agent/one/bright room#1' }] })
  expect(await running.send(two, { do: 'start', scenario: 'agent/one/bright room' })).toMatchObject({ done: false, because: 'name' })
  const next = await running.send(one, { do: 'start', scenario: 'agent/one/bright room' }) as Done
  await running.send(one, { do: 'request', session: next.session!, component: '/desk', action: 'take' })
  expect(await bright(next.session!)).toMatchObject({ seen: { parameters: { bright: 60 } } })
  expect(await running.send(one, { do: 'request', name: 'agent/one/bright room', action: 'take out' })).toMatchObject({ done: true })
  expect(await running.send(one, { do: 'start', scenario: 'agent/one/bright room' })).toMatchObject({ done: false, because: 'name' })
})

test('a session that rests goes on after the server was started again, and nothing of it is left when it ends', async () => {
  const session = await begun()
  await set(session, 60)
  await running.send(one, { do: 'request', session, from: '/desk', component: '/lamp', action: 'keep', with: { as: `session/${session}/lamp`, means: 'The lamp.' } })
  await running.pass(4)
  expect(running.definitions.names('session')).toEqual([`session/${session}#1`, `session/${session}/lamp#1`])
  await again()
  expect(await running.send(one, { do: 'look' })).toMatchObject({ seen: [{ name: session, is: 'resting', roles: ['/desk'] }] })
  expect(await bright(session)).toMatchObject({ done: true, seen: { parameters: { bright: 60 } } })
  await running.send(one, { do: 'request', session, component: '/', action: 'end' })
  expect(running.definitions.names('session')).toEqual([])
})

const isNow = async (): Promise<unknown> => ((await running.send(one, { do: 'look' })) as unknown as { seen: { is: string }[] }).seen[0]!.is

test('an open look has a socket of its own and is sent what changed, and the session rests once it is closed', async () => {
  const session = await begun(), look = { do: 'look', session, from: '/desk', component: '/lamp', open: true }, socket = await running.socket(one)
  socket.send(look)
  const first = await socket.next()
  expect(checkAnswer(first).data).toMatchObject({ done: true, seen: { parameters: { bright: 40 } }, written: [] })
  await set(session, 5)
  expect(await socket.next()).toMatchObject({ done: true, seen: { name: '/lamp', parameters: { bright: 5 } }, written: [{ action: 'set' }] })
  socket.send(look)
  expect(await socket.next()).toMatchObject({ done: false, because: 'message' })
  await running.pass(4)
  expect(await isNow()).toBe('running')
  await socket.close()
  await running.pass(4)
  expect(await isNow()).toBe('resting')
})

test('what stays open goes over a socket, and what is answered once does not', async () => {
  const session = await begun(), socket = await running.socket(one)
  expect(await running.send(one, { do: 'look', session, open: true })).toMatchObject({ done: false, because: 'message' })
  socket.send({ do: 'look', session })
  expect(await socket.next()).toMatchObject({ done: false, because: 'message' })
  await socket.close()
})

test('when the server stops every session rests, and is there when it starts again', async () => {
  const session = await begun(), socket = await running.socket(one)
  await set(session, 60)
  socket.send({ do: 'look', session, from: '/desk', component: '/lamp', open: true })
  await socket.next()
  await running.pass(1)
  const stopped = running
  await again()
  let last = await socket.next()
  while (last.done) last = await socket.next()
  expect(last).toMatchObject({ because: 'server' })
  expect(await stopped.sessions.send(one, { do: 'look' })).toMatchObject({ done: false, because: 'server' })
  expect(stopped.told).toEqual([])
  expect(await isNow()).toBe('resting')
  expect(await bright(session)).toMatchObject({ done: true, seen: { parameters: { bright: 60 } }, time: expect.closeTo(1, 5) })
})

test('what a session kept for itself is there however often it rests', async () => {
  const session = await begun()
  await running.send(one, { do: 'request', session, from: '/desk', component: '/lamp', action: 'keep', with: { as: `session/${session}/lamp`, means: 'The lamp.' } })
  for (let i = 0; i < 2; i += 1) { await running.pass(4); expect(await isNow()).toBe('resting'); await bright(session) }
  await again()
  expect(running.definitions.names('session')).toEqual([`session/${session}#3`, `session/${session}/lamp#1`])
})

test('an AI starts a session, and the person it comes for ends it', async () => {
  const { session } = await running.send(ada, { do: 'start', scenario: 'try/room' }) as Done
  expect(await running.send(ada, { do: 'request', session: session!, component: '/', action: 'end' })).toMatchObject({ done: false, because: 'role' })
  expect(await running.send(one, { do: 'request', session: session!, component: '/', action: 'end' })).toMatchObject({ done: true })
})

test('the words by which definitions are looked for are together no longer than so', async () => {
  const look = (word: string): Promise<Answer> => running.send(one, { do: 'look at definitions', word })
  expect(await look('room ROOM room')).toMatchObject({ done: true })
  expect(await look('e '.repeat(100))).toMatchObject({ done: true })
  expect(await look('e '.repeat(101))).toMatchObject({ done: false, because: 'limit', why: 'The words to look for have 202 signs, and they have at most 200 together.' })
  // So it is in a session, whoever asks and whether or not it is there.
  expect(await running.send(one, { do: 'look', session: 'none', from: '/desk', word: 'e '.repeat(101) })).toMatchObject({ done: false, because: 'limit', why: 'The words to look for have 202 signs, and they have at most 200 together.' })
})
