// What the page works out before it draws: marks that lie on each other, the order of the panels, and what is said with labels.
import { expect, test } from 'bun:test'
import type { Answer, Definition } from '@leitbild/scenario'
import { type Held, saidBy } from '@leitbild/view'
import { type Lies, fan } from '../scenario/fan.ts'
import { orderOf } from '../scenario/order.ts'
import { type Panel, onMap, opensAround, opensOver } from '../scenario/shown.ts'
import { inLabels } from '../scenario/words.ts'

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
})

test('what changed is said with labels, and the words of an engine and of the session stay', () => {
  const answer: Answer = { done: true, told: 'Now: does "goes", to "/unit-2". It was: does "waits", to not set.', now: { variables: { does: 'goes', to: '/unit-2', speed: 12, plan: { list: [] } } }, was: { variables: { does: 'waits', to: null, speed: 0, plan: null } } }
  expect(saidBy(inLabels(answer, '/unit-1', 'order', all, definitions))).toBe('Now: does “goes” (was “waits”), to Engine 2 (was not set), speed 12 m/s (was 0 m/s). Changed too: plan.')
  expect(saidBy(inLabels({ ...answer, told: 'Passed on as go of /unit-1. It would be: does "goes".' }, '/unit-1', 'order', all, definitions))).toStartWith('Passed on as go of /unit-1. It would be: does “goes”')
  expect(inLabels({ ...answer, told: 'It goes.' }, '/unit-1', 'order', all, definitions)).toMatchObject({ told: 'It goes.' })
  expect(inLabels(answer, '/unit-1', 'set', all, definitions)).toBe(answer)
})
test('a map opens over a component where it is, over all of what it contains where it has no place, and of a role as that opens', () => {
  const held = (name: string, more: object = {}): [string, Held] => [name, { name, contains: [], of: 'try/it#1', ...more } as Held]
  const all = new Map([held('/net'), held('/net/a', { where: { lon: 10, lat: 60 } }), held('/net/b', { where: { lon: 12, lat: 60 }, variables: { at: { lon: 11, lat: 62 } } }), held('/none'), held('/desk', { of: 'try/desk#1', role: { for: ['person'] } })])
  const definitions = new Map<string, Definition>([['try/desk#1', { form: 'definition/1', name: 'try/desk#1', means: 'A desk.', visuals: { map: { opens: { lon: 5, lat: 58, up: 900 } } } }]]), opens = (name: string) => opensOver(all.get(name)!, all, definitions, 4000)
  // Where its engine says it is counts, and not where it was put.
  expect(opens('/net/b')).toEqual({ lon: 11, lat: 62, up: 4000 })
  expect(opens('/net')).toMatchObject({ lon: 10.5, lat: 61 })
  expect(opens('/net')!.up).toBeWithin(200_000, 260_000)
  expect([opens('/none'), opens('/desk')]).toEqual([undefined, { lon: 5, lat: 58, up: 900 }])
})
test('what an engine moves on the earth says its place in "at" alone, and no part of the map loses it', () => {
  const one = (name: string, more: object): [string, Held] => [name, { name, contains: [], of: 'try/it#1', ...more } as Held], moved = (lon: number) => ({ variables: { at: { lon, lat: 60, turn: 0 } } })
  const all = new Map([one('/tug', moved(10)), one('/barge', { where: { lon: 10.01, lat: 60 } }), one('/line', { of: 'try/line#1', connected: ['tug', 'barge'] }), one('/tug/driver', { role: {} })])
  const lines = new Map<string, Definition>([['try/line#1', { form: 'definition/1', name: 'try/line', means: 'A line.', visuals: { map: { line: 2 } } }]])
  expect(onMap(all, lines)).toMatchObject([{ name: '/line', ends: [{ lon: 10, lat: 60 }, { lon: 10.01, lat: 60 }] }])
  // Over the machine, so near that the one beside it lies apart; and what lies beside one that is put counts where it was moved to.
  expect(opensAround('/tug/driver', all)).toMatchObject({ lon: 10, lat: 60, up: expect.closeTo(5560, -1) })
  expect(opensAround('/barge/driver', all)).toMatchObject({ lon: 10.01, lat: 60, up: expect.closeTo(5560, -1) })
})
