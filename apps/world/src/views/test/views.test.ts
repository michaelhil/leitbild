// The one client and the view as text, on the server of the sessions with the real ferry: a person and a text sail it, take it over
// and give it back.
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { join } from 'node:path'
import { type Answer, type Data, type Definition, type Done, type Line, type Named, type Proven, timeInWords } from '@leitbild/scenario'
import { REAL, type Running, ada, one, proofOf, start, temporary } from '../../session-server/test/room.ts'
import { type Held, type Told, type Transport, type Watch, createClient, mineIn, namesIn, overTheNet } from '@leitbild/view'
import { createTextView } from '../text-view.ts'
import { addressAt, addressOf, readAddress } from '../scenario/address.ts'
import { evenly } from '../scenario/evenly.ts'
import { orderOf } from '../scenario/order.ts'
import { calledIn, linesIn, onMap, opensFrom, panelIn, partOfIn, pointedAt, requestable, roleFor, speedFrom, standing, togetherWith, unheard } from '../scenario/shown.ts'
import { decimalsOf, inWords, lineInWords, opensInWords, otherViews, recordedInWords } from '../visuals.ts'

const FERRY = '/ferry', BRIDGE = '/ferry/bridge', DESK = '/desk'
let names = 0, running: Running, place: Awaited<ReturnType<typeof temporary>>
beforeAll(async () => { place = await temporary(), running = await start(place.folder, {}, REAL) }, 60_000)
afterAll(async () => { await running.close(); await place.clean() })
/** It waits for nothing, but where something is held: that is sent again each time it has waited. */
const clientOver = (transport: Transport, wait: (seconds: number) => Promise<void> = async () => undefined) => createClient({ transport, wait, newName: () => `name-${++names}` })
/** An agent on the net, as a program is: with the proof of who it is. */
const clientOf = async (agent: Proven, wait?: (seconds: number) => Promise<void>) => clientOver(overTheNet(`http://${running.at}`, (await proofOf(agent)).replace('Bearer ', '')), wait)
const begin = async (wait?: (seconds: number) => Promise<void>) => {
  const client = await clientOf(one, wait), started = await client.start('horten-moss-ferry') as Done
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
  expect(namesIn(await session.roles())).toEqual([DESK, BRIDGE, '/ashore-horten', '/ashore-moss', '/engine-desk'])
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
  expect(await mine()).toEqual({ sessions: [{ name: session.name, scenario: 'horten-moss-ferry#1', is: 'running', roles: [DESK], may: 'in charge' }], kept: [], under: 'agent/one' })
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
  expect(onMap(all, new Map([[vessel.of!, of!]]), 0)).toMatchObject([{ name: FERRY, follows: { heading: expect.any(Number) }, at: { lon: expect.any(Number) } }])
  expect(opensFrom(desk, role)).toEqual({ lon: 10.571, lat: 59.415, up: 26000 })
  watch.close()
  await session.request(undefined, '/', 'end')
  // A parameter is followed as a variable is: a label.
  const buoy: Held = { name: '/buoy', of: 'a/buoy#1', at: { lon: 10, lat: 59 }, where: { lon: 10, lat: 59 }, parameters: { label: 'The outer buoy' }, contains: [] }
  const its: Definition = { form: 'definition/1', name: 'a/buoy', means: 'A buoy.', visuals: { map: { symbol: 'circle', shows: { label: 'label' } } } }
  expect(onMap(new Map([['/buoy', buoy]]), new Map([['a/buoy#1', its]]), 0)).toMatchObject([{ follows: { label: 'The outer buoy' }, at: { lon: 10, lat: 59 } }])
  // One with no place of its own is drawn between the two it is connected with, also where what it is in has a place.
  const other: Held = { ...buoy, name: '/other', at: { lon: 11, lat: 60 } }, chain: Held = { name: '/chain', of: 'a/buoy#1', connected: ['buoy', 'other'], where: { lon: 5, lat: 5 } as never, contains: [] }
  const placed = [buoy, other].map(one => ({ ...one, where: one.at }) as Held), drawn = onMap(new Map([...placed, chain].map(one => [one.name, one])), new Map([['a/buoy#1', its]]), 0)
  expect(drawn[2]).toMatchObject({ name: '/chain', ends: [{ lon: 10, lat: 59 }, { lon: 11, lat: 60 }] })
}, 30_000)

test('a request that is held is steered by a hand: the last it did is carried out, and one line is written', async () => {
  const { session } = await begin(seconds => Bun.sleep(seconds * 1000))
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
  // Whoever takes the bridge has its helm at once, and it is a panel of that role.
  const own = standing(all, definitions, [desk, bridge])
  expect([...own.map(({ held }) => held.name)].sort()).toEqual([FERRY, '/guide/card'])
  expect(orderOf(own, new Set([DESK, BRIDGE]), [], all, definitions).roles.map(({ held }) => held.name)).toEqual([FERRY])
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
  expect(readAddress(address)).toEqual({ session: '7kq2', scenario: '', roles: ['/desk', '/ferry/bridge'], component: undefined, theme: undefined })
  expect([addressOf('7kq2', ['/desk'], 'dark'), addressOf(undefined, [], 'dark'), addressOf(), addressAt('map', '7kq2', '/a', '/desk', 'dark')]).toEqual(['?session=7kq2&role=/desk&theme=dark', '?theme=dark', '?', '../map/?session=7kq2&component=/a&role=/desk&theme=dark'])
  expect(['dark', 'light', 'blue'].map(theme => readAddress(`?theme=${theme}`).theme)).toEqual(['dark', 'light', undefined])
  const at = { lon: 10, lat: 59 }
  expect(linesIn({ lines: [{ points: [{ at, name: 'A' }, { at, stop: { name: 'B' } }, { at }] }, { points: 3 }] })).toEqual([[{ at, name: 'A' }, { at, name: 'B' }, { at }]])
})

test('a component is opened in another view that its definition has a visual for, and every such view is there', async () => {
  const at = addressAt('3d', '7kq2', '/exercise/lorry', '/desk')
  expect(at).toBe('../3d/?session=7kq2&component=/exercise/lorry&role=/desk')
  expect(readAddress(at.slice(at.indexOf('?')))).toMatchObject({ session: '7kq2', roles: ['/desk'], component: '/exercise/lorry' })
  const written = [...new Bun.Glob('{scenarios,engines}/**/*.json').scanSync(REAL)], sorts = new Set<string>()
  for (const file of written) { const said = await Bun.file(join(REAL, file)).json().catch(() => undefined) as Definition | undefined; if (said?.form === 'definition/1') for (const view of otherViews(said)) sorts.add(view) }
  expect(sorts).toContain('display')
  expect(['3d', 'map', 'display', 'other'].map(opensInWords)).toEqual(['Open in 3D', 'Open on the map', 'Open as a display', 'Open in “other”'])
  for (const view of sorts) expect({ view, is: await Bun.file(join(REAL, 'views', view, 'index.html')).exists() }).toEqual({ view, is: true })
  expect(otherViews(undefined)).toEqual([])
})

test('no two panels, and no two drawings, have one name', () => {
  for (const what of ['panels/*.svelte', 'drawings/*.ts']) {
    const names = [`engines/*/${what}`, `views/scenario/${what}`].flatMap(files => [...new Bun.Glob(files).scanSync(REAL)].map(file => file.replace(/^.*[\\/]/, '')))
    expect(names).toEqual([...new Set(names)])
  }
})

test('a text whose session went on from an earlier time tells its lines again', async () => {
  const line = (n: number, on: boolean) => ({ n, time: n, component: '/a', variables: { on } })
  let lines = [line(1, true), line(2, true)]
  const client = clientOver({ open: () => { throw new Error('nothing stays open here') }, send: async message => ({ done: true, seen: [], n: 9, time: 9, written: lines.filter(({ n }) => n > ((message as { since?: number }).since ?? 0)) }) })
  const view = createTextView(client, { session: 's', from: '/desk' })
  expect((await view.enter('lines')).split('\n').length).toBe(2)
  expect(await view.enter('lines')).toBe('Nothing since.')
  lines = [line(1, true), line(2, false), line(3, true)]
  expect(await view.enter('lines')).toMatch(/^The session went on from an earlier time[^]*\n2 [^]*on no[^]*\n3 /)
})

test('words for the time and for a line', () => {
  expect([timeInWords(3725), timeInWords(60, '2026-06-15T08:00:00Z'), timeInWords(0, '2027-01-12T00:30:00+01:00')]).toEqual(['01:02:05', '08:01:00', '00:30:00'])
  // A time that is not now has its day where that is another than today's, in the zone that the scenario says.
  const day = 86_400, tuesday = '2027-01-12T07:00:00+01:00', newYear = '2026-12-31T23:00:00-05:00'
  expect(timeInWords(10, tuesday, 3 * day)).toBe('12 Jan 07:00:10')
  expect(timeInWords(3 * day, tuesday, 3 * day + 60)).toBe('07:00:00')
  // A stop after midnight, before and after it is midnight there; in Greenwich it is another day an hour later.
  expect([timeInWords(17 * 3600 + 300, tuesday, 16 * 3600), timeInWords(17 * 3600 + 300, tuesday, 17 * 3600)]).toEqual(['13 Jan 00:05:00', '00:05:00'])
  expect([timeInWords(0, newYear, 7200), timeInWords(7200, newYear, 0), timeInWords(0, newYear, 3599)]).toEqual(['31 Dec 2026 23:00:00', '1 Jan 2027 01:00:00', '23:00:00'])
  expect(timeInWords(3 * day + 5, undefined, 0)).toBe('3 d 00:00:05')
  // When it was written in real time and under which release is said as far as it is known, and nothing is guessed.
  const at = '2026-12-31T09:12:05Z', releases = [{ 'first line': 4, release: 'r-1' }, { 'first line': 9 }]
  expect([recordedInWords({ n: 5, 'written at': at }, releases), recordedInWords({ n: 3, 'written at': at }, releases), recordedInWords({ n: 9, 'written at': at }, releases), recordedInWords({ n: 5 }, releases)]).toEqual([
    '31 Dec 2026 09:12:05 UTC, release r-1', '31 Dec 2026 09:12:05 UTC, release not recorded', '31 Dec 2026 09:12:05 UTC, release not recorded', 'real time not recorded, release r-1'])
  expect(lineInWords({ n: 1, time: 0, component: '/a', variables: { flow: 12, on: true } })).toBe('/a: flow 12, on yes')
  // A session set back says to when, and not what was sent (76); refused or tried it is as any other line.
  const goes = { n: 9, time: 500, component: '/', by: 'person one', from: '/instructor', action: 'set', with: { of: 'session/ab/time 240' } }, date = '2027-01-12T07:00:00+01:00'
  const to = (now: number, was: number) => ({ ...goes, time: was, answer: { done: true as const, now: { session: { time: now } }, was: { session: { time: was } } } })
  expect(lineInWords(to(240, 500.25), date, 240)).toBe('/: went back to 07:04:00, requested by person one from /instructor.')
  expect(lineInWords(to(500, 240), date, 500)).toBe('/: went forward again to 07:08:20, requested by person one from /instructor.')
  expect(lineInWords({ ...to(240, 500), tried: true }, date)).toContain('set with {"of"')
  expect(lineInWords({ ...goes, with: { of: 'site/town' }, answer: { done: true, now: { of: 'site/town#1' }, was: { of: 'site/town#1' } } })).toBe('/: started again, requested by person one from /instructor.')
  // So is the speed, where nothing else was set with it.
  const sets = (session: Named<Data>, more: Partial<Line> = {}) => lineInWords({ n: 10, time: 5, component: '/', by: 'person one', action: 'set', with: { session }, answer: { done: true }, ...more })
  expect([sets({ speed: 60 }), sets({ speed: 0 })]).toEqual(['/: speed × 60, requested by person one.', '/: stands, requested by person one.'])
  // From the component for it too; a pump's is a share of how fast it turns, and stands as it was sent.
  const from = (component: string, sent: Named<Data>): string => lineInWords({ n: 1, time: 0, component, by: 'person one', from: '/desk', action: 'set speed', with: sent, answer: { done: true } })
  expect([from('/moments/speed', { speed: 10 }), from('/moments/speed', { speed: 0 }), from('/pump', { to: 0.5 })]).toEqual([
    '/moments/speed: speed × 10, requested by person one from /desk.', '/moments/speed: stands, requested by person one from /desk.', '/pump: set speed with {"to":0.5}, requested by person one from /desk.'])
  expect(sets({ speed: 60, 'keep writes': 'all' })).toContain('set with {"session"')
  expect(sets({ speed: 60 }, { tried: true })).toContain('set with {"session"')
  expect(sets({ speed: 900 }, { answer: { done: false, why: 'The time runs at most 60 times as fast as it is', instead: 'Send less.', because: 'limit' } })).toContain('Refused: The time runs')
  expect(lineInWords({ ...goes, with: { of: 'session/ab/mine' }, answer: { done: true, now: { of: 'session/ab/mine#1', session: { time: 240 } }, was: { of: 'site/town#1', session: { time: 500 } } } }, date, 240))
    .toBe('/: set to session/ab/mine#1, at 07:04:00, requested by person one from /instructor.')
})

test('a share has no unit in words, and a difference of temperatures is in kelvin', () => { expect([inWords(0.5, '1'), inWords(3, 'count'), inWords(2, 'MW'), inWords(-3, 'dK')]).toEqual(['0.5', '3', '2 MW', '-3 K']) })
test('a temperature is told in degrees Celsius, one or a list of them, and nothing is taken from what is no temperature', () => {
  expect([693, 693.15, 273.15, 253.15, 295.65].map(x => inWords(x, 'K'))).toEqual(['420 °C', '420 °C', '0 °C', '-20 °C', '22.5 °C'])
  expect(inWords([253.15, 318.15], 'K')).toBe('-20, 45 °C')
  expect([inWords(['a', 'b']), inWords(['One thing is so.', 'Another too.'])]).toEqual(['a, b', 'One thing is so. Another too.'])
  expect([inWords(20, 'dK'), inWords(693, 'kPa'), inWords(3, 'W/K'), inWords(693)]).toEqual(['20 K', '693 kPa', '3 W/K', '693'])
  expect([inWords(undefined, 'K'), inWords(null, 'K'), inWords('no reading', 'K')]).toEqual(['not set', 'not set', 'no reading'])
})
test('a visual says how many digits a number has after the point; the scale of its unit comes first', () => {
  expect([inWords(49.9, 'Hz', 3), inWords(49.96281, 'Hz', 3), inWords(49.96281, 'Hz'), inWords(1080.4, 'MW', 0), inWords([1, 2.25], 'm', 1)]).toEqual(['49.900 Hz', '49.963 Hz', '50 Hz', '1080 MW', '1.0, 2.3 m'])
  expect([inWords(295.654, 'K', 1), inWords(12.34, 'deg', 1), inWords(null, 'Hz', 3), inWords('none', 'Hz', 3)]).toEqual(['22.5 °C', '12.3°', 'not set', 'none'])
  const visual = { shows: { frequency: 'frequency', demand: 'demand' }, decimals: { frequency: 3 } }
  expect([decimalsOf(visual, 'frequency'), decimalsOf(visual, 'demand'), decimalsOf({}, 'frequency'), decimalsOf(undefined, 'frequency')]).toEqual([3, undefined, undefined, undefined])
})
test('a list is told as words', () => { expect([inWords([]), inWords(['head', 'blue']), inWords([1, 2.5], 'm'), inWords([{ a: 1 }])]).toEqual(['none', 'head, blue', '1, 2.5 m', '[{"a":1}]']) })

test('where no role may change "/", the speed is set from the component that offers it, by a role that may request it', () => {
  const seeing = (may: readonly string[]) => ({ components: new Map([['/moments/speed', { name: '/moments/speed', of: 'tools/moments/speed#1', contains: [], 'may be requested': may }], ['/unit', { name: '/unit', contains: [], 'may be requested': ['order'] }]]) }) as unknown as Watch
  expect(speedFrom([seeing([]), seeing(['set speed'])])).toBe('/moments/speed')
  expect(speedFrom([seeing([])])).toBeUndefined()
  // A pump has an action of that name too, and the session is not set from it.
  expect(speedFrom([{ components: new Map([['/pump', { name: '/pump', of: 'plant/part/centrifugal-pump#1', contains: [], 'may be requested': ['set speed'] }]]) } as unknown as Watch])).toBeUndefined()
})
