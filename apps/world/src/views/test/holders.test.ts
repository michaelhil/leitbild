// Who holds a role and who may send whom out, on a session in memory: a desk that leads, one that only sees, and the bridge of a boat.
import { expect, test } from 'bun:test'
import { type Definition, type LookMessage, type RequestMessage, type Session, definitionsInMemory, startSession } from '@leitbild/scenario'
import { type Transport, type Watch, createClient, mineIn } from '@leitbild/view'
import { holdersOf } from '../scenario/holders.ts'
import { roleFor, seenBy } from '../scenario/shown.ts'

const of = (name: string, more: object): Definition => ({ form: 'definition/1', name, means: 'For a test.', ...more })
const definitions = [
  of('t/leads', { role: { for: ['person'], sees: ['.'], requests: ['.'], changes: ['.'] } }), of('t/looks', { role: { for: ['person'], sees: ['.'] } }),
  of('t/bridge', { role: { for: ['person'], sees: ['..'], requests: ['..'], 'at most': 1 } }), of('t/boat', { contains: { bridge: { of: 't/bridge' } } }),
  of('t/sea', { contains: { leader: { of: 't/leads' }, looker: { of: 't/looks' }, boat: { of: 't/boat' } } }),
]
const to = (session: Session, agent: string): Transport => ({
  send: message => ('session' in message && message.session !== undefined ? session.send(agent, message) : Promise.resolve({ done: true, seen: [session.listed(agent)!], 'keeps under': agent.replace('person ', 'agent/') })),
  open: (message: LookMessage | RequestMessage, told) => { const gone = new AbortController(); void session.send(agent, message, told, gone.signal).then(told); return { send: () => undefined, close: () => gone.abort() } },
})
const watched = async (session: Session, agent: string, role: string) => {
  const client = createClient({ transport: to(session, agent), wait: async () => undefined, newName: () => crypto.randomUUID() }), its = client.session(session.name)
  expect(await its.request(undefined, role, 'take')).toMatchObject({ done: true })
  const watch = await its.watch(role, () => undefined) as Watch
  return { client, its, watch, holders: (name: string) => holdersOf(name, seenBy([watch]), [watch], agent) }
}
const until = async (so: () => boolean): Promise<void> => { for (let i = 0; i < 500 && !so(); i += 1) await Bun.sleep(1); expect(so()).toBe(true) }

test('a role that is held says by whom and is full, and only a role that may change it lets the holder go', async () => {
  const { session } = await startSession({ definitions: definitionsInMemory(definitions), code: {}, name: 'try-1', by: 'person one', scenario: 't/sea' })
  const one = await watched(session!, 'person one', '/leader'), two = await watched(session!, 'person two', '/looker')
  expect(one.holders('/boat/bridge')).toEqual({ by: [], full: false, out: [] })
  const three = await watched(session!, 'person three', '/boat/bridge')
  await until(() => one.holders('/boat/bridge').full && two.holders('/boat/bridge').full)
  expect(one.holders('/boat/bridge')).toEqual({ by: ['person three'], full: true, out: ['person three'] })
  expect(two.holders('/boat/bridge')).toEqual({ by: ['person three'], full: true, out: [] })
  // A desk that many may have is held and not full, and nobody is told to send themself out.
  expect(one.holders('/leader')).toEqual({ by: ['person one'], full: false, out: [] })
  expect(one.holders('/looker').out).toEqual(['person two'])
  // Who this agent is, the page takes from the list of its own sessions.
  expect(mineIn(await one.client.mine()).under?.replace(/^agent\//, 'person ')).toBe('person one')

  // The words of the session where it may not, and it is let go where it may.
  expect(await two.its.request('/looker', '/boat/bridge', 'leave', { who: 'person three' })).toMatchObject({ done: false, because: 'role' })
  const from = roleFor([one.watch], '/boat/bridge', 'leave')
  expect(from).toBe('/leader')
  expect(await one.its.request(from, '/boat/bridge', 'leave', { who: 'person three' })).toMatchObject({ done: true, told: 'person three is let go from /boat/bridge.' })
  await until(() => !one.holders('/boat/bridge').full && three.watch.is === 'over')
  expect(one.holders('/boat/bridge')).toEqual({ by: [], full: false, out: [] })
})

test('of two roles of one agent the one that is connected with a net speaks on it, whichever was taken last', async () => {
  const net = of('t/net', {}), all = [...definitions, net, of('t/talk', { contains: { leader: { of: 't/leads' }, desk: { of: 't/leads', connected: ['net'] }, net: { of: 't/net' } } })]
  const { session } = await startSession({ definitions: definitionsInMemory(all), code: {}, name: 'try-2', by: 'person one', scenario: 't/talk' })
  const desk = await watched(session!, 'person one', '/desk'), leader = await watched(session!, 'person one', '/leader')
  for (const watches of [[desk.watch, leader.watch], [leader.watch, desk.watch]]) expect([roleFor(watches, '/net', 'set'), roleFor(watches, '/leader', 'set')]).toEqual(['/desk', '/leader'])
})
