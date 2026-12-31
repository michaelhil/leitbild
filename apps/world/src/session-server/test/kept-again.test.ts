// A scenario that an agent starts, changes and keeps again under its own name: the newest is of the one before it, and a server that has
// read none of them yet starts it, and wakes a session of it.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import type { Done, Seen } from '@leitbild/scenario'
import { type Running, one, start, temporary } from './room.ts'

let running: Running | undefined, place: Awaited<ReturnType<typeof temporary>>
beforeEach(async () => { place = await temporary(), running = await start(place.folder) })
afterEach(async () => { await running?.close(); running = undefined; await place.clean() })

const AS = 'agent/one/h7'
/** A server that knows only what lies on the disk. */
const freshServer = async (): Promise<void> => { await running!.close(); running = await start(place.folder) }
const sent = async (message: object): Promise<Done> => {
  const answer = await running!.send(one, message as never)
  expect(answer).toMatchObject({ done: true })
  return answer as Done
}
const request = (session: string, action: string, component: string, more: object = {}): Promise<Done> => sent({ do: 'request', session, component, action, ...more })
const begin = async (scenario: string): Promise<string> => {
  const session = (await sent({ do: 'start', scenario })).session!
  await request(session, 'take', '/desk')
  return session
}
const bright = async (session: string): Promise<unknown> => ((await sent({ do: 'look', session, from: '/desk', component: '/lamp' })).seen as Seen).parameters!.bright
/** It makes the lamp so bright, and keeps the scenario. */
const changes = async (session: string, to: number, begun?: number): Promise<void> => {
  await request(session, 'set', '/lamp', { from: '/desk', with: { parameters: { bright: to } } })
  await request(session, 'keep', '/', { from: '/desk', with: { as: AS, means: 'The room as I want it.', ...(begun === undefined ? {} : { 'begun from': begun }) } })
}

test('kept three times in a row under one name, it starts by that name in a fresh server each time (8, 69)', async () => {
  await changes(await begin('try/room'), 50)
  for (const [number, to] of [[2, 60], [3, 70]] as const) {
    await freshServer()
    const session = await begin(AS)
    expect(await bright(session)).toBe(to - 10)
    await changes(session, to, number - 1)
    expect(await running!.definitions.read(AS)).toMatchObject({ name: `${AS}#${number}`, of: `${AS}#${number - 1}` })
  }
  await freshServer()
  expect(await bright(await begin(AS))).toBe(70)
  expect(await bright(await begin(`${AS}#1`))).toBe(50)
})

test('a session set to the second of that name rests, and wakes in a fresh server (78)', async () => {
  await changes(await begin('try/room'), 50)
  const session = await begin(AS)
  await changes(session, 60, 1)
  await request(session, 'set', '/', { from: '/desk', with: { of: AS } })
  await running!.pass(4)
  await freshServer()
  expect(await running!.definitions.read(`session/${session}`)).toMatchObject({ of: `${AS}#2` })
  expect(await bright(session)).toBe(60)
})
