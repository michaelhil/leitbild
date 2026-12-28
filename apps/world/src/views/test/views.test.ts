// The one client and the view as text, on the server of the sessions with the real ferry: a person and a text sail it, take it over
// and give it back. And what the client does by itself: it holds a look, applies what differs, opens a broken look again.
import { afterAll, beforeAll, expect, test } from 'bun:test'
import type { Answer, Definition, Done, Message, Proven, Use } from '@leitbild/scenario'
import { REAL, type Running, ada, one, proofOf, start, temporary } from '../../session-server/test/room.ts'
import { type Told, type Transport, type Watch, createClient, mineIn, namesIn } from '../client.ts'
import { type Held, allIn, between, laidOver } from '../held.ts'
import { overTheNet } from '../over-the-net.ts'
import { createTextView } from '../text-view.ts'
import { addressOf, readAddress } from '../scenario/address.ts'
import { evenly } from '../scenario/evenly.ts'
import { calledIn, linesIn, onMap, opensFrom, panelIn, partOfIn, pointedAt, requestable, roleFor, standing, togetherWith, unheard } from '../scenario/shown.ts'
import { inWords, lineInWords, timeInWords } from '../visuals.ts'

const FERRY = '/ferry', BRIDGE = '/ferry/bridge', DESK = '/desk'
let names = 0, running: Running, place: Awaited<ReturnType<typeof temporary>>
beforeAll(async () => { place = await temporary(), running = await start(place.folder, {}, REAL) }, 60_000)
afterAll(async () => { await running.close(); await place.clean() })
const clientOver = (transport: Transport) => createClient({ transport, wait: async () => undefined, newName: () => `name-${++names}` })
/** An agent on the net, as a program is: with the proof of who it is. */
const clientOf = async (agent: Proven) => clientOver(overTheNet(`http://${running.at}`, (await proofOf(agent)).replace('Bearer ', '')))
const begin = async () => {
  const client = await clientOf(one), started = await client.start('horten-moss-ferry') as Done
  return { client, session: client.session(started.session!) }
}
type InSession = Awaited<ReturnType<typeof begin>>['session']
const watched = async (session: InSession, from: string, told: (told: Told) => void = () => undefined): Promise<Watch> => {
  const watch = await session.watch(from, told)
  if ('done' in watch) throw new Error(watch.why)
  return watch
}
const variable = (watch: Watch, name: string): unknown => watch.components.get(FERRY)?.variables?.[name]
/** What was sent to an open look comes over a socket, a moment later. */
const comes = async (so: () => boolean): Promise<void> => { for (let i = 0; i < 1000 && !so(); i += 1) await Bun.sleep(2); expect(so()).toBe(true) }
/** Real seconds pass on the server, and the watch is told of them. */
const pass = async (watch: Watch, seconds: number, speed: number): Promise<void> => { const to = watch.time + seconds * speed; await running.pass(seconds); await comes(() => watch.time >= to - 0.01) }
const setSpeed = async (session: InSession, speed: number): Promise<void> => { expect(await session.request(DESK, '/', 'set', { session: { speed } })).toMatchObject({ done: true }) }

test('a person sails the ferry through the client, takes it over and gives it back', async () => {
  const { client, session } = await begin()
  expect(namesIn(await session.roles())).toEqual([DESK, BRIDGE, '/engine-desk'])
  expect(await session.watch(BRIDGE, () => undefined)).toMatchObject({ done: false, because: 'role' })
  await session.request(undefined, DESK, 'take')
  const told: Told[] = [], desk = await watched(session, DESK, each => told.push(each))
  for (const name of ['/', DESK, FERRY, BRIDGE, '/sea', '/log']) expect([...desk.components.keys()]).toContain(name)
  expect(desk.components.get(FERRY)?.contains).toEqual([BRIDGE])
  await setSpeed(session, 60)
  await pass(desk, 12, 60)
  expect(variable(desk, 'does')).toBe('sails')
  expect(told.at(-1)!.changed).toContain(FERRY)
  expect(told.at(-1)!.changed).not.toContain(DESK)
  await setSpeed(session, 1)

  expect(await session.request(DESK, FERRY, 'steer', { course: 80 })).toMatchObject({ done: false, because: 'engine' })
  await session.request(undefined, BRIDGE, 'take')
  const bridge = await watched(session, BRIDGE)
  expect([...bridge.components.keys()]).toEqual([FERRY, BRIDGE])
  // What may be requested stands in what the look holds open, and is offered from the role on the component, whichever was taken last.
  for (const watches of [[desk, bridge], [bridge, desk]]) expect([requestable(watches, FERRY).includes('steer'), roleFor(watches, FERRY, 'steer')]).toEqual([true, BRIDGE])
  expect(await session.request(BRIDGE, FERRY, 'steer', { course: 80, speed: 6 })).toMatchObject({ done: true })
  await pass(bridge, 20, 1)
  expect([variable(bridge, 'does'), variable(bridge, 'ordered course'), variable(bridge, 'ordered speed')]).toEqual(['hand', 80, 6])

  expect(await session.request(BRIDGE, BRIDGE, 'leave')).toMatchObject({ done: true })
  await comes(() => bridge.is === 'over')
  expect(bridge.components.size).toBe(0)
  await pass(desk, 5, 1)
  expect([variable(desk, 'does'), variable(desk, 'ordered course')]).toEqual(['sails', null])
  expect(desk.lines.filter(line => line.component.startsWith(FERRY) && line.action !== undefined).map(line => `${line.component} ${line.action}`))
    .toEqual([`${FERRY} steer`, `${BRIDGE} take`, `${FERRY} steer`, `${BRIDGE} leave`])
  expect((await client.definition(desk.components.get(FERRY)!.of!))?.visuals?.map).toMatchObject({ symbol: 'ship' })
  desk.close()
  await session.request(undefined, '/', 'end')
}, 30_000)

test('a text sails the same ferry: what a page can do, a text can do', async () => {
  const { session } = await begin(), view = createTextView(await clientOf(ada), { session: session.name })
  await session.request(undefined, DESK, 'take')
  await setSpeed(session, 60)
  const desk = await watched(session, DESK)
  await pass(desk, 12, 60)
  await setSpeed(session, 1)
  expect(await view.enter('look')).toContain('You have no role')
  expect(await view.enter('roles')).toContain(BRIDGE)
  expect(await view.enter(`take ${BRIDGE}`)).toContain('You have taken /ferry/bridge')
  expect(await view.enter(`${FERRY}: steer {"course": 90, "speed": 4}`)).toContain('90 degrees at 4 knots')
  await pass(desk, 5, 1)
  const seen = await view.enter(`look ${FERRY}`)
  for (const words of ['does: hand', 'berth: Moss', '/ferry: steer {"course": deg, "speed": kn}', 'contains: bridge']) expect(seen).toContain(words)
  expect(await view.enter(`${FERRY}: steer {"course": 900}`)).toContain('at most 360')
  expect(await view.enter('lines')).toContain('steer with {"course":900}, requested by ai ada from /ferry/bridge. Refused: ')
  expect(await view.enter('lines')).toBe('Nothing since.')
  expect(await view.enter('look /desk')).toContain('may not see')
  expect(await view.enter('leave')).toContain('You have left')
  expect(await view.enter('go north')).toContain('You have no role')
  desk.close()
  await session.request(undefined, '/', 'end')
}, 30_000)

test('a person keeps a session, goes on from what was kept, starts a copy and ends it', async () => {
  const { client, session } = await begin(), mine = async () => mineIn(await client.mine()), as = 'agent/one/under way'
  await session.request(undefined, DESK, 'take')
  expect(await mine()).toEqual({ sessions: [{ name: session.name, scenario: 'horten-moss-ferry#1', is: 'running', roles: [DESK] }], kept: [], under: 'agent/one' })
  const desk = await watched(session, DESK)
  await setSpeed(session, 60)
  await pass(desk, 10, 60)
  const [time, at, speed] = [desk.time, variable(desk, 'at'), variable(desk, 'speed')]
  expect(await session.request(DESK, '/', 'keep', { as, means: 'On its way.' })).toMatchObject({ done: true, seen: [{ name: `${as}#1` }] })
  expect((await mine()).kept).toEqual([{ name: `${as}#1`, means: 'On its way.' }])
  await pass(desk, 2, 60)
  expect(variable(desk, 'at')).not.toEqual(at)
  expect(await session.request(DESK, '/', 'set', { of: `${as}#1` })).toMatchObject({ done: true })
  await comes(() => desk.time === time)
  // The look stays open, and what is held is all of the session as it is now.
  expect([desk.is, variable(desk, 'at'), variable(desk, 'speed')]).toEqual(['open', at, speed])
  const { seen } = await session.look(DESK, { component: FERRY }) as unknown as { seen: { parameters: object; variables: object } }
  expect(desk.components.get(FERRY)).toMatchObject({ parameters: seen.parameters, variables: seen.variables })

  const copy = await client.start(`${as}#1`) as Done
  expect((await mine()).sessions.map(each => [each.name, each.roles])).toEqual([[session.name, [DESK]], [copy.session!, []]])
  expect(await session.request(undefined, '/', 'end')).toMatchObject({ done: true })
  await comes(() => desk.is === 'over')
  expect((await mine()).sessions.map(each => each.name)).toEqual([copy.session!])
  await client.session(copy.session!).request(undefined, '/', 'end')
}, 30_000)

test('a mark follows what its visual names, and the map opens where a parameter of the role says', async () => {
  const { client, session } = await begin()
  await session.request(undefined, DESK, 'take')
  const watch = await watched(session, DESK), all = watch.components, vessel = all.get(FERRY)!, desk = all.get(DESK)!, [of, role] = [await client.definition(vessel.of!), await client.definition(desk.of!)]
  expect(onMap(all, new Map([[vessel.of!, of!]]))).toMatchObject([{ name: FERRY, follows: { heading: expect.any(Number) }, at: { lon: expect.any(Number) } }])
  expect(opensFrom(desk, role)).toEqual({ lon: 10.571, lat: 59.415, up: 26000 })
  watch.close()
  await session.request(undefined, '/', 'end')
  // A parameter is followed as a variable is: a label.
  const buoy: Held = { name: '/buoy', of: 'a/buoy#1', at: { lon: 10, lat: 59 }, parameters: { label: 'The outer buoy' }, contains: [] }
  const its: Definition = { form: 'definition/1', name: 'a/buoy', means: 'A buoy.', visuals: { map: { symbol: 'circle', shows: { label: 'label' } } } }
  expect(onMap(new Map([['/buoy', buoy]]), new Map([['a/buoy#1', its]]))).toMatchObject([{ follows: { label: 'The outer buoy' } }])
  // One with no place of its own is drawn between the two it is connected with, also where what it is in has a place.
  const other: Held = { ...buoy, name: '/other', at: { lon: 11, lat: 60 } }, chain: Held = { name: '/chain', of: 'a/buoy#1', connected: ['buoy', 'other'], where: { lon: 5, lat: 5 } as never, contains: [] }
  const placed = [buoy, other].map(one => ({ ...one, where: one.at }) as Held), drawn = onMap(new Map([...placed, chain].map(one => [one.name, one])), new Map([['a/buoy#1', its]]))
  expect(drawn[2]).toMatchObject({ name: '/chain', ends: [{ lon: 10, lat: 59 }, { lon: 11, lat: 60 }] })
}, 30_000)

test('a request that is held is steered by a hand: the last it did is carried out, and one line is written', async () => {
  const { session } = await begin()
  await session.request(undefined, DESK, 'take')
  await setSpeed(session, 60)
  const desk = await watched(session, DESK)
  await pass(desk, 12, 60)
  await setSpeed(session, 1)
  await session.request(undefined, BRIDGE, 'take')
  const answers: Answer[] = [], held = evenly(session.hold(BRIDGE, FERRY, 'steer', { course: 90 }, answer => answers.push(answer)), 5)
  await comes(() => answers.length === 1)
  for (let course = 91; course <= 120; course += 1) held.change({ course }), await Bun.sleep(1)
  await comes(() => variable(desk, 'ordered course') !== 90)
  // The hand lets go at once after it moved: that is what holds.
  held.change({ course: 133 }), held.close()
  await comes(() => variable(desk, 'ordered course') === 133)
  await comes(() => desk.lines.some(line => line.action === 'steer'))
  expect(desk.lines.filter(line => line.action === 'steer')).toMatchObject([{ component: FERRY, from: BRIDGE, with: { course: 133 }, answer: { done: true } }])
  desk.close()
  await session.request(undefined, '/', 'end')
}, 30_000)

test('panels: a role that is taken, one that opens by itself, one that is chosen and may be requested', async () => {
  const { client, session } = await begin()
  await session.request(undefined, DESK, 'take')
  const desk = await watched(session, DESK), definitions = new Map<string, Definition>()
  for (const { of } of desk.components.values()) if (of !== undefined) definitions.set(of, (await client.definition(of))!)
  const all = desk.components, vessel = all.get(FERRY)!
  expect(standing(all, definitions, [desk]).map(({ held }) => held.name)).toEqual(['/guide/card'])
  // From the desk the server would pass "steer" on, and the vessel refuses it: its helm stands for its bridge.
  expect(panelIn(vessel, all, definitions, [desk])).toBeUndefined()
  await session.request(undefined, BRIDGE, 'take')
  const bridge = await watched(session, BRIDGE)
  expect(panelIn(vessel, all, definitions, [desk, bridge])).toMatchObject({ visual: { code: 'helm' } })
  expect([calledIn(all.get('/')!, undefined), calledIn(vessel, definitions.get(vessel.of!))]).toEqual(['horten-moss-ferry', 'ferry'])

  // What the panels point at, and whose lines need a look of their own.
  const card: Held = { ...all.get('/guide/card')!, variables: { show: ['../ferry', '../ferry.speed'] } }, [one] = standing(new Map([['/guide/card', card]]), definitions, [desk])
  expect([...pointedAt([one!])]).toEqual([FERRY])
  const log = { ...one!, held: all.get('/log')! }
  expect(unheard([one!, log], [desk])).toEqual([{ name: '/log', from: DESK }])
  const near = await session.watch(DESK, () => undefined, '/log') as Watch
  expect([near.places, unheard([log], [desk, near])]).toEqual([['/log'], []])

  // One panel for the alarms of two units, and it knows which list is of which.
  const alarms: Definition = { form: 'definition/1', name: 'tools/alarms#1', means: 'Alarms.', visuals: { panel: { code: 'alarms', opens: 'once' } } }, held = (name: string, more: object = {}): Held => ({ ...all.get('/guide/card')!, name, contains: [], ...more })
  const both = new Map([held('/a', { parameters: { label: 'Unit 1' } }), held('/a/alarms', { of: alarms.name }), held('/b'), held('/b/alarms', { of: alarms.name })].map(each => [each.name, each])), known = new Map([[alarms.name, alarms]])
  const [list, ...others] = standing(both, known, [])
  expect([list!.held.name, others.length, togetherWith(list!.visual, both, known).map(each => partOfIn(each, both, known))]).toEqual(['/a/alarms', 0, ['Unit 1', 'b']])
  for (const watch of [desk, bridge, near]) watch.close()
  await session.request(undefined, '/', 'end')
}, 30_000)

test('the address says a session and its roles; and ways are read from data', () => {
  const address = addressOf('7kq2', ['/desk', '/ferry/bridge'])
  expect(address).toBe('?session=7kq2&role=/desk&role=/ferry/bridge')
  expect(readAddress(address)).toEqual({ session: '7kq2', scenario: '', roles: ['/desk', '/ferry/bridge'] })
  const at = { lon: 10, lat: 59 }
  expect(linesIn({ lines: [{ points: [{ at, name: 'A' }, { at, stop: { name: 'B' } }, { at }] }, { points: 3 }] })).toEqual([[{ at, name: 'A' }, { at, name: 'B' }, { at }]])
})

test('no two panels, and no two drawings, have one name', () => {
  for (const what of ['panels/*.svelte', 'drawings/*.ts']) {
    const names = [`engines/*/${what}`, `views/scenario/${what}`].flatMap(files => [...new Bun.Glob(files).scanSync(REAL)].map(file => file.replace(/^.*[\\/]/, '')))
    expect(names).toEqual([...new Set(names)])
  }
})

test('what an answer says that differs is laid over what is held', () => {
  const before: Use = { of: 'a/plant#1', contains: { a: { of: 'a/pump#1', parameters: { load: 1, of: 2 }, variables: { flow: 1, on: true }, connected: ['b'] }, b: { of: 'a/bus#1' } } }
  const now = laidOver(before, { contains: { a: { variables: { flow: 2 }, parameters: { load: null } }, b: null, c: { of: 'a/bus#1' } } })
  // Of data null is "not set"; of a component it is "not there".
  expect(now).toEqual({ of: 'a/plant#1', contains: { a: { of: 'a/pump#1', parameters: { load: null, of: 2 }, variables: { flow: 2, on: true }, connected: ['b'] }, c: { of: 'a/bus#1' } } })
  expect(between(allIn('/', before), allIn('/', now))).toEqual({ came: ['/c'], went: ['/b'], changed: ['/', '/a'] })
  // Another definition is told as far as it differs too, and what stands under "engine" is told whole.
  expect(laidOver(before, { contains: { a: { of: 'a/pump#2', variables: { flow: 3 } } } }).contains!.a).toEqual({ ...before.contains!.a, of: 'a/pump#2', variables: { flow: 3, on: true } })
  expect(laidOver({ engine: { 'computed to': 3, stands: { time: 3, why: 'it failed' } } }, { engine: { 'computed to': 4 } })).toEqual({ engine: { 'computed to': 4 } })
  expect(laidOver(before, {}).contains).toEqual(before.contains)
})

/** A way to the server by hand: what is sent is held, and each open look is told or broken by the test. */
const byHand = (answers: (message: Message) => Answer | Error) => {
  const sent: Message[] = [], open: { readonly look: Message; readonly again: Message[]; readonly told: (answer: Answer) => void; readonly broken: (why: string) => void; closed: boolean }[] = []
  const transport: Transport = {
    send: async message => { sent.push(message); const answer = answers(message); if (answer instanceof Error) throw answer; return answer },
    open: (look, told, broken) => { const one = { look, again: [] as Message[], told, broken, closed: false }; open.push(one); return { send: message => { one.again.push(message) }, close: () => { one.closed = true } } },
  }
  return { sent, open, client: clientOver(transport) }
}
const settle = (): Promise<void> => new Promise(done => setTimeout(done, 0))

test('a broken look is opened again from the first line that is held, and the view is told what came meanwhile', async () => {
  const { open, client } = byHand(() => ({ done: true, seen: [{ name: '/a' }, { name: '/a/b' }], n: 1, time: 0 })), told: Told[] = [], line4 = { n: 4, time: 2, component: '/a', variables: { on: false } }
  const watching = client.session('s').watch('/desk', each => told.push(each))
  await settle()
  expect(open.map(({ look }) => look)).toEqual([{ do: 'look', session: 's', from: '/desk', component: '/a', open: true }])
  open[0]!.told({ done: true, seen: { name: '/a', contains: { b: { of: 'x/y#1' } } }, written: [line4], n: 4, time: 2 })
  const watch = await watching as Watch
  open[0]!.broken('lost')
  expect([watch.is, watch.why, watch.components.size]).toEqual(['broken', 'lost', 2])
  await settle()
  expect(open[1]!.look).toMatchObject({ component: '/a', open: true, since: 3 })
  open[1]!.told({ done: true, seen: { name: '/a', contains: { c: { of: 'x/y#1' } } }, written: [line4, { n: 5, time: 3, component: '/a', variables: { on: true } }], n: 5, time: 3 })
  expect([watch.is, watch.why, watch.time]).toEqual(['open', undefined, 3])
  expect(told.at(-1)).toMatchObject({ came: ['/a/c'], went: ['/a/b'] })
  expect([told.at(-1)!.written.map(({ n }) => n), watch.lines.map(({ n }) => n)]).toEqual([[5], [4, 5]])
  open[1]!.told({ done: false, why: 'The role is gone.', instead: 'Take it again.', because: 'role' })
  expect([watch.is, watch.why, open[1]!.closed, watch.components.size]).toEqual(['over', 'The role is gone.', true, 0])
})

test('after a server that ended hard an open page misses no line, also where the server is past the number and the time that were held', async () => {
  const line = (n: number, time: number, on: boolean, component = '/a') => ({ n, time, component, variables: { on } }), part = (name: string) => ({ name, of: 'x/y#1' }), told: Told[] = []
  const { open, client } = byHand(() => ({ done: true, seen: [{ name: '/a' }, { name: '/b' }], n: 1, time: 0 })), watching = client.session('s').watch('/desk', each => told.push(each))
  await settle()
  const sinces = (from: number) => open.slice(from).map(({ look }) => (look as { since?: number }).since)
  open[0]!.told({ done: true, seen: part('/a'), written: [line(3, 30, true)], n: 4, time: 40 }); open[1]!.told({ done: true, seen: part('/b'), written: [line(4, 40, true, '/b')], n: 4, time: 40 })
  const watch = await watching as Watch
  open[0]!.told({ done: true, written: [line(5, 50, true), line(6, 60, true)], n: 6, time: 60 })
  open[0]!.broken('lost'); open[1]!.broken('lost')
  await settle()
  expect(sinces(2)).toEqual([2, 3])
  // It was written last at line 4, and has long gone on from there: lines 5 and 6 are others now, and 7 is new.
  const anew = [line(3, 30, true), line(5, 45, false), line(6, 62, true), line(7, 70, false)]
  open[2]!.told({ done: true, seen: part('/a'), written: anew, n: 8, time: 80 })
  expect([told.at(-1)!.written, watch.lines]).toEqual([anew.slice(1), [anew[0]!, line(4, 40, true, '/b'), ...anew.slice(1)]])
  // Where the first line that is held is gone too, everything is looked at anew.
  open[3]!.told({ done: true, seen: part('/b'), written: [line(8, 80, true, '/b')], n: 8, time: 80 })
  expect([open[3]!.closed, sinces(4)]).toEqual([true, [0]])
  open[4]!.told({ done: true, seen: part('/b'), written: [line(4, 41, false, '/b')], n: 8, time: 80, cut: { after: '' } })
  open[4]!.told({ done: true, written: [line(8, 80, true, '/b')], n: 8, time: 80 })
  expect(watch.lines).toEqual([anew[0]!, line(4, 41, false, '/b'), ...anew.slice(1), line(8, 80, true, '/b')])
  expect([watch.is, watch.n, watch.time]).toEqual(['open', 8, 80])
  // It went back, and is not there yet: the number and the time held are the server's.
  open[2]!.broken('lost')
  await settle()
  open[5]!.told({ done: true, seen: part('/a'), written: anew.slice(0, 2), n: 5, time: 45 })
  expect([watch.n, watch.time, watch.lines.filter(({ component }) => component === '/a')]).toEqual([5, 45, anew.slice(0, 2)])
})

test('a text whose session went on from an earlier time tells its lines again', async () => {
  const line = (n: number, on: boolean) => ({ n, time: n, component: '/a', variables: { on } })
  let lines = [line(1, true), line(2, true)]
  const { client } = byHand(message => ({ done: true, seen: [], n: 9, time: 9, written: lines.filter(({ n }) => n > ((message as { since?: number }).since ?? 0)) }))
  const view = createTextView(client, { session: 's', from: '/desk' })
  expect((await view.enter('lines')).split('\n').length).toBe(2)
  expect(await view.enter('lines')).toBe('Nothing since.')
  lines = [line(1, true), line(2, false), line(3, true)]
  expect(await view.enter('lines')).toMatch(/^The session went on from an earlier time[^]*\n2 [^]*on no[^]*\n3 /)
})

test('a first answer in several is told once, whole, and nothing is sent for the rest', async () => {
  const { sent, open, client } = byHand(() => ({ done: true, seen: [{ name: '/a' }], n: 1, time: 0 })), told: Told[] = []
  const watching = client.session('s').watch('/desk', each => told.push(each))
  await settle()
  open[0]!.told({ done: true, seen: { name: '/a', contains: { b: { of: 'x/y#1' } } }, written: [{ n: 2, time: 0, component: '/a', variables: { on: true } }], n: 3, time: 1, cut: { after: 'b' } })
  expect(told).toEqual([])
  open[0]!.told({ done: true, seen: { name: '/a', contains: { c: { of: 'x/y#1' } } }, written: [{ n: 3, time: 1, component: '/a', variables: { on: false } }], n: 3, time: 1 })
  expect(told).toMatchObject([{ came: ['/a', '/a/b', '/a/c'], written: [{ n: 2 }, { n: 3 }] }])
  expect([...(await watching as Watch).components.keys()]).toEqual(['/a', '/a/b', '/a/c'])
  expect(sent.length).toBe(1)
})

test('a request that did not get through is sent again under its name; requests go in the order given', async () => {
  let fails = 1
  const { sent, client } = byHand(() => (fails-- > 0 ? new Error('no way') : { done: true, told: 'Done.' })), session = client.session('s')
  const both = await Promise.all([session.request('/r', '/a', 'stop'), session.request('/r', '/a', 'start')])
  expect(both.every(answer => answer.done)).toBe(true)
  expect(sent.map(message => (message as { action: string }).action)).toEqual(['stop', 'stop', 'start'])
  expect((sent[0] as { once: string }).once).toBe((sent[1] as { once: string }).once)
  fails = 9
  expect(await session.request('/r', '/a', 'stop')).toMatchObject({ done: false, because: 'server' })
})

test('a request that is held follows what is sent under one name, and is not taken up again by itself', async () => {
  const { open, client } = byHand(() => new Error('not asked')), told: Answer[] = []
  const held = client.session('s').hold('/r', '/a', 'steer', { course: 10 }, answer => told.push(answer))
  held.change({ course: 20 })
  expect(open[0]!.look).toMatchObject({ do: 'request', open: true, with: { course: 10 } })
  expect(open[0]!.again).toEqual([{ ...open[0]!.look, with: { course: 20 } } as Message])
  open[0]!.broken('lost')
  await settle()
  expect([open.length, told[0]]).toMatchObject([1, { done: false, because: 'server' }])
  held.close()
  expect(open[0]!.closed).toBe(true)
})

test('a list that was cut is asked for to its end, and a definition is told with what it is of', async () => {
  const { client } = byHand(message => {
    if (message.do !== 'look at definitions') throw new Error('not asked')
    if (message.name === undefined) return message.after === undefined ? { done: true, seen: [{ name: 'a' }], cut: { after: 'a' } } : { done: true, seen: [{ name: 'b' }] }
    if (message.name === 'x/base') return { done: true, seen: { form: 'definition/1', name: 'x/base#2', means: 'Base.', variables: { on: { is: true, means: 'whether it is on' } }, visuals: { map: { symbol: 'ship' } } } }
    return { done: true, seen: { form: 'definition/1', name: 'x/own#1', means: 'Own.', of: 'x/base', visuals: { text: {} } } }
  })
  expect(namesIn(await client.definitions())).toEqual(['a', 'b'])
  expect(await client.definition('x/own#1')).toMatchObject({ name: 'x/own#1', means: 'Own.', variables: { on: { is: true } }, visuals: { map: { symbol: 'ship' }, text: {} } })
})

test('words for the time and for a line', () => {
  expect([timeInWords(3725), timeInWords(60, '2026-06-15T08:00:00Z'), timeInWords(0, '2027-01-12T00:30:00+01:00')]).toEqual(['01:02:05', '08:01:00', '00:30:00'])
  expect(lineInWords({ n: 1, time: 0, component: '/a', variables: { flow: 12, on: true } })).toBe('/a: flow 12, on yes')
})

test('a share has no unit in words', () => { expect([inWords(0.5, '1'), inWords(3, 'count'), inWords(2, 'MW')]).toEqual(['0.5', '3', '2 MW']) })
