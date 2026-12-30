// What the page works out before it draws: marks that lie on each other, the order of the panels, and what is said with labels.
import { expect, test } from 'bun:test'
import type { Answer, Definition } from '@leitbild/scenario'
import { type Client, type Held, saidBy } from '@leitbild/view'
import { alarmedIn, alarmedInWords, offOf, preparedIn } from '../at-a-glance.ts'
import { type Alone, openAlone } from '../alone.ts'
import { type Lies, type Room, fan, nameOn } from '../scenario/fan.ts'
import { countInWords, differsInWords, expectedInEach, folded, inOrder, lateInWords, stillFirst, together, unitsInWords } from '../scenario/followers.ts'
import { orderOf } from '../scenario/order.ts'
import { type Panel, onMap, opensAround, opensOver, restsOn } from '../scenario/shown.ts'
import { inLabels } from '../scenario/words.ts'
import { standsOf } from '../stands.ts'
import { componentInText } from '../text-view.ts'
import { bodyOf } from '../3d/visual.ts'
import bus from '../../engines/grid/definitions/grid/bus.json' with { type: 'json' }
import line from '../../engines/grid/definitions/grid/line.json' with { type: 'json' }
import ferry from '../../engines/sea/definitions/sea/car-ferry.json' with { type: 'json' }

const lies = (name: string, x: number, y: number, more: Partial<Lies> = {}): Lies => ({ name, label: name, x, y, size: 34, pointed: false, ...more })
const spots = (all: readonly Lies[], fanned: ReturnType<typeof fan>) => all.flatMap(({ name, x, y }) => { const its = fanned.marks.get(name)!; return its.away ? [] : [[x + its.by[0], y + its.by[1]] as const] })
const apart = (all: readonly (readonly [number, number])[]): boolean => all.every(([x, y], i) => all.every(([u, v], j) => i === j || Math.max(Math.abs(x - u), Math.abs(y - v)) >= 34))

test('marks at one place stand under each other with their names beside them, and the first where it lies', () => {
  const all = [lies('call', 100, 100), lies('fire', 100, 100), lies('engine', 103, 98), lies('far', 400, 100)], fanned = fan(all)
  expect(apart(spots(all, fanned))).toBe(true)
  expect(fanned.counts).toEqual([])
  expect(fanned.marks.get('call')).toEqual({ by: [0, 0], label: 'beside' })
  expect(fanned.marks.get('fire')).toEqual({ by: [0, 40], label: 'beside' })
  expect(fanned.marks.get('far')).toEqual({ by: [0, 0], label: 'above' })
})
test('a mark that a column would cover stands in the column', () => {
  const all = [lies('call', 100, 100), lies('fire', 100, 100), lies('near', 104, 142)], fanned = fan(all)
  expect(apart(spots(all, fanned))).toBe(true)
  expect(fanned.marks.get('near')?.label).toBe('beside')
})
test('many at one place are a count that opens, and what is pointed at is never behind it', () => {
  const all = Array.from({ length: 12 }, (_, i) => lies(`unit-${i}`, 100, 100, { pointed: i === 11 })), fanned = fan(all), [count] = fanned.counts
  expect(count).toMatchObject({ at: 'unit-0', open: false })
  expect(count!.names).toHaveLength(6)
  expect([fanned.marks.get('unit-11')?.away, fanned.marks.get('unit-8')?.away]).toEqual([undefined, true])
  const opened = fan(all, new Set(count!.names))
  expect(spots(all, opened)).toHaveLength(12)
  expect(apart([...spots(all, opened), [100 + opened.counts[0]!.by[0], 100 + opened.counts[0]!.by[1]]])).toBe(true)
  expect(opened.counts[0]).toMatchObject({ open: true, names: count!.names })
})
test('names of marks beside each other do not lie over each other', () => {
  const all = [lies('Halden 1', 100, 100), lies('Halden 2', 140, 100), lies('Halden 3', 180, 100)], fanned = fan(all)
  expect(all.map(({ name }) => fanned.marks.get(name)!.label)).toEqual(['above', 'below', 'above'])
})
/** Where the names stand, as wide as they are about. */
const named = (all: readonly Lies[], fanned: ReturnType<typeof fan>) => all.flatMap(({ name, label, x, y }) => {
  const { by, label: at } = fanned.marks.get(name)!, wide = label.length * 7, [u, v] = [x + by[0], y + by[1]]
  return at === 'beside' ? [{ left: u + 19, right: u + 19 + wide, y: v }] : at === 'left' ? [{ left: u - 19 - wide, right: u - 19, y: v }] : []
})
test('on a small map a column goes up and its names to the left where there is no more room, and nothing runs out of it', () => {
  const room: Room = { wide: 300, high: 260 }, all = Array.from({ length: 9 }, (_, i) => lies(`Engine ${i}`, 270, 190)), fanned = fan(all, new Set(), room), [count] = fanned.counts
  const at = [...spots(all, fanned), [270 + count!.by[0], 190 + count!.by[1]] as const]
  expect([at.length, apart(at), at[0]]).toEqual([6, true, [270, 190]])
  for (const [x, y] of at) expect([x, y - 17 >= 0, y + 17 <= 260]).toEqual([270, true, true])
  expect(named(all, fanned)).toHaveLength(5)
  for (const { left, right } of named(all, fanned)) expect([left >= 0, right <= 300]).toEqual([true, true])
  // On a map as low as three marks the others stand next to them, to the side where there is room.
  const few = Array.from({ length: 6 }, (_, i) => lies(`C-${i}`, 270, 60)), low = spots(few, fan(few, new Set(), { wide: 300, high: 130 }))
  expect([apart(low), low.every(([x, y]) => x >= 17 && x <= 270 && y >= 17 && y <= 113)]).toEqual([true, true])
})
test('the names of two columns near each other do not lie over the marks or the names of the other', () => {
  const all = [0, 1, 2].flatMap(i => [lies(`Halden ${i}`, 100, 100), lies(`Tistedal ${i}`, 150, 100)]), fanned = fan(all), names = named(all, fanned), marks = spots(all, fanned)
  expect(apart(marks)).toBe(true)
  expect(names).toHaveLength(6)
  for (const [i, one] of names.entries()) {
    expect(names.some((other, j) => i !== j && Math.abs(one.y - other.y) < 15 && one.left < other.right && other.left < one.right)).toBe(false)
    expect(marks.some(([x, y]) => Math.abs(one.y - y) < 24 && one.left < x + 17 && x - 17 < one.right)).toBe(false)
  }
})

const of = (name: string, more: object = {}): Definition => ({ form: 'definition/1', name, means: 'For a test.', ...more })
const definitions = new Map([
  of('t/unit', { variables: { does: { sort: 'text', means: 'It.' }, to: { sort: 'name', means: 'It.' }, plan: { sort: 'data', means: 'It.' }, speed: { sort: 'number', unit: 'm/s', means: 'It.' } }, visuals: { map: { shows: { label: 'label' } } } }),
  of('t/crew', { visuals: { panel: { code: 'unit', opens: 'by itself' } } }), of('t/guide'), of('t/card', { visuals: { panel: { code: 'guide', shows: { points: 'show' } } } }),
  of('t/procedure', { visuals: { panel: { code: 'procedure' }, text: { shows: { label: 'label' } } } }), of('t/alarms', { visuals: { panel: { code: 'alarms', opens: 'once' } } }),
].map(one => [one.name, one]))
const held = (name: string, its: string, more: object = {}): Held => ({ name, of: its, contains: [], ...more })
const units = [1, 2, 3, 4].flatMap(i => [held(`/unit-${i}`, 't/unit', { parameters: { label: `Engine ${i}` } }), held(`/unit-${i}/crew`, 't/crew')])
const all = new Map([held('/alarms', 't/alarms'), ...units, held('/guide', 't/guide', { parameters: { leads: 'lead' } }), held('/guide/card', 't/card'), held('/other', 't/guide', { parameters: { leads: 'unit-1/crew' } }), held('/other/card', 't/card'),
  held('/first', 't/procedure', { parameters: { label: 'E-0' } }), held('/second', 't/procedure', { parameters: { label: 'E-1' } })].map(one => [one.name, one]))
const own = [...all.values()].flatMap((one): Panel[] => { const definition = definitions.get(one.of!)!, visual = definition.visuals?.panel; return visual === undefined ? [] : [{ held: one, definition, visual }] })
const names = (panels: readonly Panel[]): readonly string[] => panels.map(panel => panel.held.name)

test('the guide of this agent, its roles and what was opened last stand first, and many of one sort are folded', () => {
  const lead = orderOf(own, new Set(['/lead']), ['/second', '/gone'], all, definitions)
  expect([names(lead.leads), names(lead.roles), names(lead.latest), names(lead.rest)]).toEqual([['/guide/card'], [], ['/second'], ['/alarms', '/other/card', '/first']])
  expect(lead.folded.map(({ title, each }) => [title, each.map(({ label }) => label)])).toEqual([['Unit', ['Engine 1', 'Engine 2', 'Engine 3', 'Engine 4']]])
  const crew = orderOf(own, new Set(['/unit-1/crew']), [], all, definitions)
  expect([names(crew.leads), names(crew.roles), crew.folded]).toEqual([['/other/card'], ['/unit-1/crew'], []])
  // A unit that has just arrived brings the seat of its crew, which is no thing to look at first.
  const seats = own.map((panel): Panel => (panel.held.of === 't/crew' ? { ...panel, held: { ...panel.held, role: { for: ['person'] } } as Held } : panel)), arrived = orderOf(seats, new Set(['/lead']), ['/unit-4/crew'], all, definitions)
  expect([names(arrived.latest), arrived.folded[0]?.each.length]).toEqual([[], 4])
})

test('what changed is said with labels, and the words of an engine and of the session stay', () => {
  const answer: Answer = { done: true, told: 'Now: does "goes", to "/unit-2". It was: does "waits", to not set.', now: { variables: { does: 'goes', to: '/unit-2', speed: 12, plan: { list: [] } } }, was: { variables: { does: 'waits', to: null, speed: 0, plan: null } } }
  expect(saidBy(inLabels(answer, '/unit-1', 'order', all, definitions))).toBe('Now: does “goes” (was “waits”), to Engine 2 (was not set), speed 12 m/s (was 0 m/s). Changed too: plan.')
  expect(saidBy(inLabels({ ...answer, told: 'Passed on as go of /unit-1. It would be: does "goes".' }, '/unit-1', 'order', all, definitions))).toStartWith('Passed on as go of /unit-1. It would be: does “goes”')
  expect(inLabels({ ...answer, told: 'It goes.' }, '/unit-1', 'order', all, definitions)).toMatchObject({ told: 'It goes.' })
  expect(inLabels(answer, '/unit-1', 'set', all, definitions)).toBe(answer)
})
test('a map opens over a component where it is, over all of what it contains or lies between where it has no place, and of a role as that opens', () => {
  const held = (name: string, more: object = {}): [string, Held] => [name, { name, contains: [], of: 'try/it#1', ...more } as Held]
  const all = new Map([held('/net', { contains: ['/net/a', '/net/b'] }), held('/net/a', { where: { lon: 10, lat: 60 } }), held('/net/b', { where: { lon: 12, lat: 60 }, variables: { at: { lon: 11, lat: 62 } } }), held('/none'), held('/line', { connected: ['net/a', 'net/b'] }), held('/desk', { of: 'try/desk#1', role: { for: ['person'] } })])
  const definitions = new Map<string, Definition>([['try/desk#1', { form: 'definition/1', name: 'try/desk#1', means: 'A desk.', visuals: { map: { opens: { lon: 5, lat: 58, up: 900 } } } }]]), opens = (name: string) => opensOver(all.get(name)!, all, definitions, 4000)
  // Where its engine says it is counts, and not where it was put.
  expect(opens('/net/b')).toEqual({ lon: 11, lat: 62, up: 4000 })
  expect(opens('/net')).toMatchObject({ lon: 10.5, lat: 61 })
  expect(opens('/net')!.up).toBeWithin(400_000, 520_000)
  // Over a line as over what it lies between.
  expect(opens('/line')).toEqual(opens('/net'))
  // A line in a grid that was put somewhere is told that place as its own, and lies between its ends all the same; so does the grid over what it contains.
  for (const name of ['/net', '/line']) all.set(name, { ...all.get(name)!, where: { lon: 15.5, lat: 64.7 } } as Held)
  expect(opens('/line')).toEqual(opens('/net'))
  expect(opens('/net')).toMatchObject({ lon: 10.5, lat: 61 })
  expect([opens('/none'), opens('/desk')]).toEqual([undefined, { lon: 5, lat: 58, up: 900 }])
})
test('what an engine moves on the earth says its place in "at" alone, and no part of the map loses it', () => {
  const one = (name: string, more: object): [string, Held] => [name, { name, contains: [], of: 'try/it#1', ...more } as Held], moved = (lon: number) => ({ variables: { at: { lon, lat: 60, turn: 0 } } })
  const all = new Map([one('/tug', moved(10)), one('/barge', { where: { lon: 10.01, lat: 60 } }), one('/line', { of: 'try/line#1', connected: ['tug', 'barge'] }), one('/tug/driver', { role: {} })])
  const lines = new Map<string, Definition>([['try/line#1', { form: 'definition/1', name: 'try/line', means: 'A line.', visuals: { map: { line: 2 } } }]])
  expect(onMap(all, lines, 0)).toMatchObject([{ name: '/line', ends: [{ lon: 10, lat: 60 }, { lon: 10.01, lat: 60 }] }])
  // Over the machine, so near that the one beside it lies apart; and what lies beside one that is put counts where it was moved to.
  expect(opensAround('/tug/driver', all)).toMatchObject({ lon: 10, lat: 60, up: expect.closeTo(5560, -1) })
  expect(opensAround('/barge/driver', all)).toMatchObject({ lon: 10.01, lat: 60, up: expect.closeTo(5560, -1) })
})

test('an alarm stands under the one it says it follows from, while that one stands and is in the list', () => {
  const alarm = (name: string, from?: string, standing = true) => ({ alarm: held(`/unit/alarms/${name}`, 't/alarm', { variables: { standing, ...(from === undefined ? {} : { 'follows from': `/unit/alarms/${from}` }) } }) })
  const said = (list: readonly ReturnType<typeof alarm>[]) => folded(list).map(({ one, follow }) => [one, ...follow].map(each => each.alarm.name.slice(13)))
  expect(said([alarm('flow', 'trip'), alarm('trip'), alarm('level', 'flow'), alarm('door')])).toEqual([['trip', 'flow', 'level'], ['door']])
  // Its cause has gone, or is not in the list, or each says it follows from the other: each stands by itself.
  expect(said([alarm('flow', 'trip'), alarm('trip', undefined, false), alarm('level', 'elsewhere')])).toEqual([['flow'], ['trip'], ['level']])
  expect(said([alarm('a', 'b'), alarm('b', 'a'), alarm('c', 'c')])).toEqual([['a'], ['b'], ['c']])
})

test('the same alarm in several units is one line, which says where it differs; closed, what is expected says how much still stands and is not acknowledged', () => {
  const alarm = (unit: number, name: string, more: object = {}) => ({ unit: `Halden Unit ${unit}`, alarm: held(`/halden-${unit}/alarms/${name}`, 't/alarm', { parameters: { label: name, priority: 'warning' }, variables: { standing: true, acknowledged: false, ...more } }) })
  const low = (unit: number, more: object = {}) => alarm(unit, 'low', { 'follows from': `/halden-${unit}/alarms/trip`, ...more })
  const lines = (list: readonly ReturnType<typeof alarm>[]) => together(folded(list)).map(({ each }) => ({ is: each[0]!.one.alarm.parameters!.label, in: unitsInWords(each.map(({ one }) => one.unit)), differs: differsInWords(each), expected: expectedInEach(each) }))
  expect(lines([alarm(3, 'trip'), alarm(1, 'trip'), alarm(2, 'trip'), low(1), low(2), low(3), alarm(2, 'door')])).toEqual([
    { is: 'trip', in: 'Halden Units 1 to 3', differs: undefined, expected: 'In each: 1 expected after this: all still standing, 1 not acknowledged' }, { is: 'door', in: 'Halden Unit 2', differs: undefined, expected: undefined }])
  expect(lines([alarm(1, 'trip', { acknowledged: true }), alarm(3, 'trip'), alarm(4, 'trip'), low(3, { standing: false }), low(4, { acknowledged: true })])).toEqual([
    { is: 'trip', in: 'Halden Units 1, 3 and 4', differs: undefined, expected: 'In all: 2 expected after this: 1 still standing, 1 gone, 1 not acknowledged' }])
  expect(stillFirst([low(1, { standing: false, since: 1 }), low(2, { since: 9 }), low(3, { since: 4 })]).map(({ unit }) => unit)).toEqual(['Halden Unit 3', 'Halden Unit 2', 'Halden Unit 1'])
  // What still stands is above what is gone, however much that pressed; and what somebody has seen comes last.
  const raised = (unit: number, priority: string, more: object) => { const one = alarm(unit, 'door', more); return { ...one, alarm: { ...one.alarm, parameters: { ...one.alarm.parameters, priority } } } }
  expect(inOrder([raised(1, 'alarm', { standing: false, since: 1 }), raised(2, 'alarm', { acknowledged: true, since: 2 }), raised(3, 'warning', { since: 50 }), raised(4, 'warning', { since: 90 }), raised(5, 'alarm', { since: 3 })]).map(({ unit }) => unit.at(-1))).toEqual(['5', '4', '3', '1', '2'])
  // One that stands for longer than is expected is a line of its own again, and says so.
  const late = [1, 2, 3].map(unit => alarm(unit, 'low', { since: unit * 100, 'expected after': unit === 3 ? null : `/halden-${unit}/alarms/trip` }))
  expect(lateInWords(late.map(one => one.alarm), 900, late.map(one => one.unit))).toBe('Expected, but still standing after 11 min to 13 min in Halden Units 1 and 2.')
  expect([lateInWords([late[0]!.alarm], 130), lateInWords([late[2]!.alarm], 900), lateInWords([low(1, { since: 0 }).alarm], 900)]).toEqual(['Expected, but still standing after 30 s.', undefined, undefined])
  // One that stands by itself in one unit, and is expected in another, is a line for that unit.
  expect(lines([alarm(1, 'trip'), low(1), alarm(2, 'low')]).map(one => [one.is, one.in])).toEqual([['trip', 'Halden Unit 1'], ['low', 'Halden Unit 2']])
  expect(lines([alarm(1, 'door', { standing: false }), alarm(2, 'door'), alarm(3, 'door')])[0]!.differs).toBe('gone in Halden Unit 1, stands in Halden Units 2 and 3')
  expect([unitsInWords(['Ferry 2', 'Ferry 4']), unitsInWords(['Norway grid', 'Unit 1']), countInWords(1, 0, 0), countInWords(9, 2, 11)]).toEqual(['Ferries 2 and 4', 'Norway grid and Unit 1', '1 stands', '9 stand, 2 have gone; 11 not acknowledged'])
})

test('a panel says since when an engine stands: its own, that of the train its role is in, and that of what it shows', () => {
  const unit = held('/unit', 't/unit', { engine: { 'computed to': 7, stands: { time: 7, why: 'its code failed' } } }), since = [{ engine: '/unit', time: 7, why: 'its code failed' }]
  const seen = new Map([unit, held('/unit/pump', 't/part', { 'moved by': '/unit' }), held('/unit/pump/cab', 't/cab', { role: {} }), held('/unit/shelf', 't/shelf'), held('/show', 't/show', { parameters: { shown: 'unit/pump' } }),
    held('/other', 't/unit', { engine: { 'computed to': 9 } })].map(one => [one.name, one]))
  for (const name of ['/unit', '/unit/pump', '/unit/pump/cab']) expect(standsOf([name], seen)).toEqual(since)
  for (const name of ['/unit/shelf', '/show', '/other', '/nowhere']) expect(standsOf([name], seen)).toEqual([])
  const visual = { code: 'display', shows: { shown: 'shown' } }
  expect(restsOn({ held: seen.get('/show')!, definition: of('t/show'), visual }, seen, definitions)).toEqual(['/show', '/unit/pump'])
})

test('the car ferry names the shared component whose body it is, and its size for a view that has not got it', () => {
  expect(bodyOf(ferry.visuals['3d'], held('/ferry', 'sea/car-ferry'))).toEqual({ long: 142.9, wide: 20.7, high: 23.5, colour: '#1f6f8b', of: 'double-ended-car-ferry' })
})

test('a component whose alarms are all folded is still seen to be off and in alarm, on its card and on the map', () => {
  const alarm = (name: string, variables: object, about?: string, priority = 'alarm') => held(`/unit/alarms/${name}`, 't/alarm', { parameters: { label: name, priority, ...(about === undefined ? {} : { about }) }, variables: { standing: true, ...variables } })
  const from = { 'follows from': '/unit/alarms/grid lost', since: 1 }
  const unit = held('/unit', 'try/unit', { where: { lon: 10, lat: 60 }, parameters: { label: 'Unit 1' } })
  const seen = (...alarms: readonly Held[]) => new Map([unit, held('/unit/pump', 't/pump'), held('/unit/alarms', 't/alarms', { variables: { standing: alarms.length } }), ...alarms].map(one => [one.name, one]))
  const all = seen(alarm('pump slow', from, '../pump'), alarm('pump dry', from, '../pump'), alarm('grid lost', { 'came first': true, since: 2 }), alarm('seen', { standing: false }, '../pump'))
  const alarmed = alarmedIn(all)
  // The list shows one line, and the pump both of its own.
  expect(folded([...all.values()].filter(({ of: its, variables }) => its === 't/alarm' && variables?.standing === true).map(alarm => ({ alarm })))).toHaveLength(1)
  expect(alarmedInWords(alarmed.get('/unit/pump')!)).toBe('2 alarms stand. The first to look at: pump slow (alarm).')
  expect(alarmed.get('/unit')).toEqual({ count: 3, priority: 'alarm', label: 'grid lost' })
  expect([alarmed.has('/unit/alarms'), alarmedIn(seen()).size]).toEqual([false, 0])
  // The mark of the unit has them too, and is the same data until they are others. A notice is no ring on the map.
  const known = new Map([of('try/unit', { visuals: { map: { symbol: 'atom', shows: { label: 'label' } } } })].map(one => [one.name, one])), [mark] = onMap(all, known, 0)
  expect(mark).toMatchObject({ name: '/unit', alarmed: { count: 3 } })
  expect(onMap(new Map(all), known, 0)[0]).toBe(mark!)
  expect(onMap(seen(alarm('small', {}, '../pump', 'notice')), known, 0)[0]).not.toHaveProperty('alarmed')
})
test('while an engine is being prepared the page says it, in the words of the engine or by its name, and else nothing', async () => {
  const roads = await Bun.file(new URL('../../engines/traffic/definitions/traffic/roads.json', import.meta.url)).json() as Definition, engine = { 'computed to': 5 }
  const said = (prepares: unknown, of = 'traffic/roads', more: object = { engine }) => preparedIn(new Map([['/roads', held('/roads', of, { variables: { prepares }, ...more })]]), new Map([[roads.name, roads]]))
  expect(said(true)).toEqual(['Traffic is being prepared. It goes on by itself in a moment.'])
  expect(said(true, 't/other')).toEqual(['/roads is being prepared. It goes on by itself in a moment.'])
  expect([said(null), said(false), said(true, 'traffic/roads', {})]).toEqual([[], [], []])
})
test('a component says by its own variable that it is off: its mark is called so, and a text says it, once', () => {
  const [ofBus, ofLine] = [bus, line] as unknown as readonly Definition[], is = (variables: object) => held('/grid/a', 'grid/bus', { variables })
  expect([false, true, null].map(powered => offOf(is({ powered }), ofBus))).toEqual(['No power', undefined, undefined])
  expect(['closed', 'open', 'tripped'].map(now => offOf(is({ is: now }), ofLine))).toEqual([undefined, 'open', 'tripped'])
  expect(nameOn({ name: '/grid/a', visual: {}, follows: { label: 'Bus A' }, at: undefined, means: '', off: 'No power' })).toBe('Bus A: No power')
  const text = componentInText({ name: '/grid/a', variables: { powered: false } }, ofBus)
  expect(text.split('\n').filter(row => /off|No power/.test(row))).toEqual(['  No power'])
  expect(text).toContain('powered: no')
  // What is lost by an action stands beside it, for an AI that is asked nothing more.
  expect(componentInText({ name: '/grid/l', 'may be requested': ['open', 'close'] }, ofLine).split('\n').filter(row => row.includes('Lost by it'))).toEqual([expect.stringMatching(/\/grid\/l: open .*Lost by it: Nothing flows over it/)])
})
test('a view opened while the server is away says so, and shows what it has as soon as it is answered', async () => {
  const away: Answer = { done: false, because: 'server', why: 'The server was not reached.', instead: 'Later.' }, waits: number[] = [], told: Alone[] = []
  const watch = { from: '/wall', places: ['/'], is: 'open', time: 7, n: 1, components: new Map([['/a', held('/a', 't/unit')]]), lines: [], faults: [], close: () => undefined }
  const takes: Answer[] = [away, { done: true }, { done: true }, { done: true }], watches = [away, watch, watch]
  const looks = [away, { done: true, seen: { name: '/', session: { time: 7, speed: 1, date: '2027-01-12T07:00:00+01:00' } } }]
  const client = { session: () => ({ request: async () => takes.shift(), watch: async () => watches.shift(), look: async () => looks.shift() }), definition: async () => undefined } as unknown as Client
  const shown = new Promise<void>(resolve => { openAlone(client, { session: 'try-1', component: undefined, role: '/wall' }, { learns: false }, now => { told.push(now); if (!('why' in now)) resolve() }, async seconds => { waits.push(seconds) }) })
  await shown
  expect(waits).toEqual([2, 4, 8])
  expect(told).toMatchObject([{ away: true, ended: false }, { away: true }, { away: true }, { time: 7, date: '2027-01-12T07:00:00+01:00', old: false }])
})
