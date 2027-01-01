// A lever that is held through the server goes back by itself when no more is heard of whoever holds it, over a socket and by single messages; and whoever runs the server says after how long.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import type { Answer, Data, Done, Named } from '@leitbild/scenario'
import { type Running, ada, one, start, temporary } from './room.ts'

const crane = `export const engine = () => ({ compute: () => ({}), carryOut: request => ({ done: true, variables: { [request.component]: request.with } }) })`
const SAID: readonly object[] = [
  { form: 'definition/1', name: 'try/crane', means: 'A crane that stays as its lever is.', engine: { code: 'crane', moves: [] }, variables: { lift: { is: 0, means: 'the lever' } },
    actions: { move: { means: 'Moves the lever.', with: { lift: { is: 0, limits: [-1, 1], 'springs to': 0, means: 'the lever' } } } } },
  { form: 'definition/1', name: 'try/cab', means: 'Whoever works the crane.', role: { for: ['person', 'ai'], sees: ['.'], requests: ['.'] } },
  { form: 'definition/1', name: 'try/yard', means: 'A yard with a crane.', contains: { crane: { of: 'try/crane' }, cab: { of: 'try/cab' } } },
]
let running: Running, place: Awaited<ReturnType<typeof temporary>>, session: string
const begin = async (limits: Parameters<typeof start>[1] = {}): Promise<void> => {
  await Promise.all(SAID.map(each => place.write(`said/${(each as { name: string }).name}.json`, JSON.stringify(each))))
  await place.write('engines/crane/engine.ts', crane)
  running = await start(place.folder, limits)
  const begun = await running.send(one, { do: 'start', scenario: 'try/yard' }); expect(begun).toMatchObject({ done: true })
  session = (begun as Done).session!
  for (const who of [one, ada]) expect(await running.send(who, { do: 'request', session, component: '/cab', action: 'take' })).toMatchObject({ done: true })
}
beforeEach(async () => { place = await temporary() })
afterEach(async () => { await running.close(); await place.clean() })
const move = (lift: number, more: Named<Data>): Named<Data> => ({ do: 'request', session, from: '/cab', component: '/crane', action: 'move', with: { lift }, once: 'hand', ...more })
const lift = async (): Promise<Data> => ((await running.send(one, { do: 'look', session, from: '/cab', component: '/crane' }) as Done).seen as unknown as { variables: Named<Data> }).variables.lift!

test('over a socket that stays open and says nothing more, the lever goes back; sent again in time, it stays', async () => {
  await begin()
  const hand = await running.socket(one), says = async (): Promise<Answer> => { hand.send(move(1, { open: true })); return hand.next() }
  expect(await says()).toMatchObject({ done: true, 'held for': 5 })
  for (let i = 0; i < 4; i++) { await running.pass(4); expect(await says()).toMatchObject({ done: true, 'held for': 5 }); expect(await lift()).toBe(1) }
  await running.pass(6)
  expect(await lift()).toBe(0)
  expect(await says()).toMatchObject({ done: false, because: 'message', why: expect.stringContaining('has ended') })
  await hand.close()
})

test('an AI holds a lever with single messages, for as many seconds as it says', async () => {
  await begin()
  expect(await running.send(ada, move(-1, { open: 5 }))).toMatchObject({ done: true, 'held for': 5 })
  await running.pass(4); expect(await lift()).toBe(-1)
  expect(await running.send(ada, move(-0.5, { open: 5 }))).toMatchObject({ done: true })
  await running.pass(4); expect(await lift()).toBe(-0.5)
  await running.pass(2); expect(await lift()).toBe(0)
  // Let go at once, and one line for each of the two.
  await running.send(ada, move(1, { once: 'next', open: 5 })); expect(await running.send(ada, move(1, { once: 'next' }))).toMatchObject({ done: true })
  expect(await lift()).toBe(0)
  const { written } = await running.send(one, { do: 'look', session, from: '/cab', component: '/crane' }) as Done
  expect(written?.filter(line => line.action === 'move').map(line => line.with)).toEqual([{ lift: -0.5 }, { lift: 1 }])
})

test('where whoever runs the server switched it off, a socket holds until it is closed, and a single message says for how long', async () => {
  await begin({ heldFor: Infinity })
  const hand = await running.socket(one); hand.send(move(1, { open: true }))
  expect(await hand.next()).not.toHaveProperty('held for')
  await running.pass(60); expect(await lift()).toBe(1)
  await hand.close(); await running.pass(0.5)
  expect(await lift()).toBe(0)
  expect(await running.send(ada, move(1, { open: true }))).toMatchObject({ done: false, because: 'message', instead: expect.stringContaining('how many seconds') })
  expect(await running.send(ada, move(1, { open: 2 }))).toMatchObject({ done: true, 'held for': 2 })
  await running.pass(3); expect(await lift()).toBe(0)
})
