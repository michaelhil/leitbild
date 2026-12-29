// Nobody holds up the others: messages, and sessions whose engines request much, go on one at a time in one line of the whole server, the quick ones first.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import type { Answer, Done } from '@leitbild/scenario'
import { type Running, one, start, temporary, two } from './room.ts'

let running: Running, place: Awaited<ReturnType<typeof temporary>>
/** An engine that works so long, and holds everything up meanwhile, whenever something is requested of it. */
const long = `export const engine = () => ({ compute: () => ({}), carryOut: () => { const until = performance.now() + 60; while (performance.now() < until) { /* it works */ } return { done: true } } })`
/** An engine that requests of itself again whenever it reads what came of it, so many milliseconds of work each time: also as its session begins. */
const endless = `export const engine = () => {
  const asks = read => [...(read.roles.length === 0 ? [{ component: '/hand', action: 'take' }] : []), { from: '/hand', component: read.engine, action: 'again' }]
  return { compute: (to, read) => ({ requests: asks(read) }), carryOut: (request, read) => { const until = performance.now() + 30; while (performance.now() < until) { /* it works */ } return { done: true, requests: asks(read) } } }
}`
const action = { means: 'It works.' }, definition = (name: string, more: object): Promise<number> => Bun.write(`${place.folder}/said/${name}.json`, JSON.stringify({ form: 'definition/1', name, means: 'For a test.', ...more }))
beforeEach(async () => {
  place = await temporary()
  await Promise.all([
    place.write('engines/long/engine.ts', long), place.write('engines/endless/engine.ts', endless),
    definition('try/long', { engine: { code: 'long', moves: [] }, actions: { work: action } }), definition('try/endless', { engine: { code: 'endless', moves: [] }, actions: { again: action } }),
    definition('try/hand', { role: { for: ['engine'], sees: ['/'], requests: ['/'] } }),
    definition('try/long room', { contains: { long: { of: 'try/long' }, desk: { of: 'try/desk' } } }),
    definition('try/endless room', { session: { speed: 0 }, contains: { endless: { of: 'try/endless' }, hand: { of: 'try/hand' }, desk: { of: 'try/desk' } } }),
  ])
  running = await start(place.folder, {}, undefined, true)
})
afterEach(async () => { await running.close(); await place.clean() })
const begun = async (who: typeof one, scenario: string): Promise<string> => {
  const { session } = await running.sessions.send(who, { do: 'start', scenario }) as Done
  await running.sessions.send(who, { do: 'request', session: session!, component: '/desk', action: 'take' })
  return session!
}

test('where many wait whose requests take long, one whose requests are quick is answered before them, and each of them is answered', async () => {
  const many = await Promise.all(Array.from({ length: 6 }, () => begun(one, 'try/long room'))), quick = await begun(two, 'try/room'), order: string[] = []
  const works = (): Promise<unknown>[] => many.map(async session => { const { done } = await running.sessions.send(one, { do: 'request', session, from: '/desk', component: '/long', action: 'work' }); order.push(done ? 'long' : 'refused') })
  await Promise.all(works())
  order.length = 0
  const all = works()
  await running.sessions.send(two, { do: 'look', session: quick, from: '/desk', component: '/lamp' }).then(() => order.push('quick'))
  await Promise.all(all)
  // It came last. At most one that had begun was before it.
  expect(order.indexOf('quick')).toBeLessThan(2)
  expect(order.toSorted()).toEqual([...Array.from({ length: 6 }, () => 'long'), 'quick'])
})
test('what one agent sends to one session is carried out in the order it was sent', async () => {
  const session = await begun(one, 'try/room'), all: Promise<Answer>[] = []
  for (let bright = 1; bright <= 20; bright += 1) all.push(running.sessions.send(one, { do: 'request', session, from: '/desk', component: '/lamp', action: 'set', with: { parameters: { bright } } }))
  const lines = (await Promise.all(all)).map(answer => (answer as Done).n!)
  expect(lines).toEqual(lines.toSorted((a, b) => a - b))
  expect(await running.sessions.send(one, { do: 'look', session, from: '/desk', component: '/lamp' })).toMatchObject({ seen: { parameters: { bright: 20 } } })
})
test('a session whose engines request much as it begins holds up the start of no other, and is there in the end', async () => {
  let isThere = false
  const first = running.sessions.send(one, { do: 'start', scenario: 'try/endless room' }).then(answer => { isThere = true; return answer })
  expect(await running.sessions.send(two, { do: 'start', scenario: 'try/room' })).toMatchObject({ done: true })
  expect(isThere).toBe(false)
  expect(await first).toMatchObject({ done: true, faults: [{ component: '/endless', why: expect.stringContaining('it requests without end') }] })
}, 20_000)
