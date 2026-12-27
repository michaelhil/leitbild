// A look that cannot be sent as fast as it changes is sent less often, and is still right: no line is lost.
import { expect, test } from 'bun:test'
import type { Answer, Done, Seen, Use } from '@leitbild/scenario'
import { laidOver } from '../../views/held.ts'
import { together } from '../less-often.ts'
import { one, start, temporary } from './room.ts'

test('while the last answer is on its way, all that changes comes in one, with every line', async () => {
  const place = await temporary(), running = await start(place.folder), { session } = await running.send(one, { do: 'start', scenario: 'try/room' }) as Done
  const ask = (component: string, action: string, sent: object = {}): Promise<Answer> =>
    running.send(one, { do: 'request', session: session!, component, action, ...(action === 'take' ? {} : { from: '/desk', with: sent as never }) })
  await ask('/desk', 'take')
  const socket = await running.socket(one, { 'passes-on': 'yes' })
  const look = { do: 'look', session: session!, from: '/desk', component: '/', open: true }
  socket.send(look)
  const first = await socket.next() as Done
  for (let bright = 1; bright <= 20; bright += 1) await ask('/lamp', 'set', { parameters: { bright } })
  await ask('/', 'take in', { name: 'other', of: 'try/lamp' })
  await ask('/other', 'set', { parameters: { bright: 7 } })
  await ask('/chair', 'take out')
  await running.pass(0.5)
  socket.wentOn()
  const next = await socket.next() as Done, other = await running.socket(one)
  // Whoever looks only now is told the same as whoever was told in two answers.
  other.send(look)
  const now = await other.next() as Done
  expect(next).toMatchObject({ time: now.time, n: now.n, seen: { contains: { lamp: { parameters: { bright: 20 } }, other: { of: 'try/lamp#1', parameters: { bright: 7 } }, chair: null } } })
  expect(next.written!.map(line => line.n)).toEqual(Array.from({ length: 23 }, (_, i) => first.n! + 1 + i))
  expect(laidOver(laidOver(undefined, first.seen as Use), next.seen as Use) as unknown).toEqual(laidOver(undefined, now.seen as Use))
  // Nothing more waited: what changes now is the next.
  socket.wentOn()
  await ask('/lamp', 'set', { parameters: { bright: 30 } })
  expect(await socket.next()).toMatchObject({ seen: { contains: { lamp: { parameters: { bright: 30 } } } }, written: [{ action: 'set' }] })
  await socket.close(); await other.close(); await running.close(); await place.clean()
})

test('what is gone and there again is told in two, so that nothing of before stays; so is a refusal', () => {
  const told = (seen: object): Answer => ({ done: true, seen: { name: '/', ...seen } as unknown as Seen, n: 1, time: 1 })
  const gone = told({ contains: { car: null } }), again = told({ contains: { car: { of: 'car#1', variables: { speed: 1 } } } })
  expect(together(gone, again)).toBeUndefined()
  expect(together(told({ variables: null }), told({ variables: { a: 1 } }))).toBeUndefined()
  expect(together(again, { done: false, because: 'server', why: 'It rests.', instead: 'Look again.' })).toBeUndefined()
  expect(together(again, gone)).toMatchObject({ seen: { contains: { car: null } } })
})
