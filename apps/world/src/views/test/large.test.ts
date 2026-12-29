// Where the large panels stand: what a page shows that nobody has arranged yet, what a person chose, and the way back to the map.
import { expect, test } from 'bun:test'
import type { Definition } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import desk from '../../engines/dispatch/definitions/dispatch/desk.json' with { type: 'json' }
import leader from '../../engines/dispatch/definitions/dispatch/leader.json' with { type: 'json' }
import grid from '../../engines/grid/definitions/grid/norway.json' with { type: 'json' }
import monitor from '../../engines/monitor/definitions/monitor/monitor.json' with { type: 'json' }
import schedule from '../../engines/planning/definitions/planning/schedule.json' with { type: 'json' }
import dispatcher from '../../engines/rail/definitions/rail/dispatcher.json' with { type: 'json' }
import procedure from '../../engines/procedure/definitions/tools/procedure.json' with { type: 'json' }
import display from '../../scenarios/definitions/tools/display.json' with { type: 'json' }
import { COLUMN, type Choice, choicesIn, frontOf, isLarge, madeLarge, placeOf, placesOn, rememberedAs, roomsOf, shareAt, shareBy, shareOf } from '../scenario/large.ts'
import { aboutIn, firstsIn, isOfTheWhole } from '../scenario/shown.ts'

const WIDE = 1600, SMALL = 1100, PHONE = 390
const at = (visual: { readonly wide: string }): readonly string[] => [WIDE, SMALL, PHONE].map(width => placeOf(visual, width))

test('who opens a session for the first time has a desk beside the map, a schedule or a display in its place, and a line under it', () => {
  for (const { visuals: { panel } } of [desk, leader, grid, monitor]) expect(at(panel)).toEqual(['beside', 'across', 'across'])
  for (const { visuals: { panel } } of [schedule, display]) expect(at(panel)).toEqual(['alone', 'alone', 'alone'])
  expect(at(dispatcher.visuals.panel)).toEqual(['across', 'across', 'across'])
  // A session kept from before says `true`, and looks as it did; without the word a panel stands in the column.
  expect([isLarge({ wide: true }), placeOf({ wide: true }, WIDE), isLarge({}), isLarge({ wide: false })]).toEqual([true, 'across', false, false])
  // One that is open only because its component was pressed on the map does not take the map away.
  expect(placeOf(display.visuals.panel, WIDE, {}, true)).toBe('across')
})

test('a procedure stands in the column until somebody makes it large, and goes back there by the same choice', () => {
  const { panel } = procedure.visuals, chosen = [undefined, 'side', 'across', 'beside', 'alone'].map(place => (place === undefined ? {} : { place }) as Choice)
  expect(chosen.map(choice => isLarge(panel, choice))).toEqual([false, false, true, true, true])
  // Beside the map where there is room for both; a phone has no beside, and still shows it large.
  expect([WIDE, SMALL, PHONE].map(width => placeOf(panel, width, { place: madeLarge(width) }))).toEqual(['beside', 'across', 'across'])
  expect([isLarge(panel, { place: 'beside' }), placeOf(panel, PHONE, { place: 'beside' })]).toEqual([true, 'across'])
  expect([placesOn(WIDE, panel), placesOn(PHONE, panel)]).toEqual([['side', 'across', 'beside', 'alone'], ['side', 'across', 'alone']])
  // No other panel is offered the column, and one that was sent there by a broken memory stands where it did.
  expect([isLarge(desk.visuals.panel, { place: 'side' }), placeOf(desk.visuals.panel, WIDE, { place: 'side' })]).toEqual([true, 'beside'])
})

test('what a person chose holds, but for a place that a narrow page has not got', () => {
  expect(placeOf(schedule.visuals.panel, SMALL, { place: 'beside' })).toBe('beside')
  expect(placeOf(desk.visuals.panel, PHONE, { place: 'beside' })).toBe('across')
  expect([placesOn(WIDE), placesOn(PHONE)]).toEqual([['across', 'beside', 'alone'], ['across', 'alone']])
  expect([shareOf('beside', WIDE), shareOf('across', WIDE), shareOf('across', PHONE), shareOf('beside', WIDE, { beside: 0.3 })]).toEqual([0.5, 0.45, 0.6, 0.3])
})

test('the border is drawn to where the hand is, and stops before the map or the panel is gone', () => {
  const page = { right: 1360, bottom: 1000, width: 1360, height: 1000 }
  expect(shareAt('beside', page, { x: 1060, y: 0 })).toBeCloseTo(0.3)
  expect(shareAt('across', page, { x: 0, y: 400 })).toBeCloseTo(0.6)
  expect([shareAt('across', page, { x: 0, y: -50 }), shareAt('beside', page, { x: 1355, y: 0 })]).toEqual([0.8, 0.2])
  expect([shareBy('across', 'ArrowUp', 0.5), shareBy('beside', 'ArrowRight', 0.2), shareBy('beside', 'ArrowUp', 0.5)]).toEqual([0.55, 0.2, undefined])
})

test('the map is whole when only the bar is there, and the bar is there wherever a panel is', () => {
  expect(roomsOf(undefined, 0.5, false, WIDE)).toEqual({ columns: '360px minmax(0, 1fr)', rows: 'minmax(0, 1fr)' })
  expect(roomsOf('beside', 0.25, false, WIDE)).toEqual({ columns: '360px minmax(0, 0.75fr) minmax(0, 0.25fr)', rows: 'minmax(0, 1fr)' })
  for (const place of ['across', 'beside', 'alone'] as const) expect(roomsOf(place, 0.5, true, WIDE).rows).toBe('minmax(0, 1fr) auto')
  expect([roomsOf('across', 0.5, false, PHONE).rows, roomsOf('alone', 0.5, false, PHONE).rows, roomsOf('across', 0.5, true, PHONE).rows]).toEqual(['minmax(0, 0.5fr) auto minmax(0, 0.5fr)', '0 auto minmax(0, 1fr)', 'minmax(0, 1fr) auto 0'])
})

test('in front is what was asked for last and is still there; on a phone it begins with the column', () => {
  expect(frontOf(['/desk', '/plant/overview'], [], WIDE)).toBe('/desk')
  expect(frontOf(['/desk', '/plant/overview'], [COLUMN, '/plant/overview'], WIDE)).toBe('/plant/overview')
  expect(frontOf(['/desk'], ['/plant/overview', '/desk'], WIDE)).toBe('/desk')
  expect([frontOf(['/desk'], [], PHONE), frontOf(['/desk'], ['/desk', COLUMN], PHONE), frontOf([], [], WIDE)]).toEqual([COLUMN, '/desk', undefined])
})

test('a browser remembers it for the panel, whichever session or edition, and one that keeps nothing forgets it without a fault', () => {
  const kept = new Map<string, string>(), storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) }
  const choices: Record<string, Choice> = { [rememberedAs('dispatch/desk#3')]: { place: 'across', across: 0.6 } }
  choicesIn(() => storage).keep(choices)
  expect(choicesIn(() => storage).all()).toEqual({ 'dispatch/desk': { place: 'across', across: 0.6 } })
  for (const broken of ['{', '[]', 'null', '{"dispatch/desk":{"place":"gone","across":7,"beside":"x"}}']) { kept.set([...kept.keys()][0]!, broken); expect(Object.values(choicesIn(() => storage).all()).flatMap(Object.keys)).toEqual([]) }
  const none = choicesIn(() => { throw new Error('refused') })
  none.keep(choices)
  expect(none.all()).toEqual({})
})

test('the card of a plant opens its overview with one press, and shows it where it is open already', () => {
  const shelf: Definition = { form: 'definition/1', name: 't/displays', means: 'Displays.', properties: { offers: { sort: 'data', means: 'what it offers', is: { list: [{ of: 't/displays/overview', label: 'Overview' }, { of: 't/displays/core', label: 'Core' }] } } } }
  const seen = (inside: readonly string[]): ReadonlyMap<string, Held> => new Map([{ name: '/unit', contains: ['/unit/displays', '/unit/pump'] }, { name: '/unit/displays', of: 't/displays#1', contains: inside }, { name: '/unit/pump', contains: [] },
    ...inside.map(name => ({ name, of: 't/displays/overview#4', contains: [] }))].map(held => [held.name, held]))
  const firsts = (inside: readonly string[]) => { const all = seen(inside); return firstsIn(all.get('/unit')!, all, new Map([['t/displays#1', shelf]])) }
  const first = { shelf: '/unit/displays', name: 'overview', offer: { of: 't/displays/overview', label: 'Overview' } }
  expect(firsts([])).toEqual([{ ...first, open: undefined }])
  expect(firsts(['/unit/displays/mine'])).toEqual([{ ...first, open: '/unit/displays/mine' }])
})

test('the card of a part opens the display of it: its own first, then those of what is in it, and none of the unit beside it', () => {
  const list = [{ of: 't/displays/overview', label: 'Overview' }, { of: 't/displays/tank', label: 'Tank', about: ['../plant/tank', '../plant/lid'] }, { of: 't/displays/valve', label: 'Its valve', about: ['../plant/tank'] }]
  const shelf: Definition = { form: 'definition/1', name: 't/displays', means: 'Displays.', properties: { offers: { sort: 'data', means: 'what it offers', is: { list } } } }
  const all: ReadonlyMap<string, Held> = new Map(['one', 'two'].flatMap(unit => [{ name: `/${unit}/displays`, of: 't/displays#1', contains: unit === 'two' ? [`/${unit}/displays/tank`] : [] }, ...['tank', 'lid', 'pump'].map(part => ({ name: `/${unit}/plant/${part}`, contains: [] })),
    ...(unit === 'two' ? [{ name: `/${unit}/displays/tank`, of: 't/displays/tank#2', contains: [] }] : [])]).map(held => [held.name, held]))
  const its = (name: string) => aboutIn(all.get(name)!, all, new Map([['t/displays#1', shelf]])).map(({ shelf, name, open }) => [shelf, name, open])
  expect(its('/one/plant/tank')).toEqual([['/one/displays', 'tank', undefined], ['/one/displays', 'valve', undefined]])
  expect(its('/two/plant/tank')).toEqual([['/two/displays', 'tank', '/two/displays/tank'], ['/two/displays', 'valve', undefined]])
  expect(its('/one/plant/lid')).toEqual([['/one/displays', 'tank', undefined]])
  expect(its('/one/plant/pump')).toEqual([])
})

test('a display is of the whole plant where its shelf says which part each of the others is of, and of this one none', () => {
  const shelfOf = (list: readonly { readonly of: string; readonly about?: readonly string[] }[]): Definition =>
    ({ form: 'definition/1', name: 't/displays', means: 'Displays.', properties: { offers: { sort: 'data', means: 'what it offers', is: { list: list.map(one => ({ label: one.of, ...one })) } } } })
  const open = (name: string): Held => ({ name: `/one/displays/${name}`, of: `t/displays/${name}#3`, contains: [] }), all: ReadonlyMap<string, Held> = new Map([['/one/displays', { name: '/one/displays', of: 't/displays#1', contains: [] }]])
  const told = (shelf: Definition) => ['overview', 'tank', 'elsewhere'].map(name => isOfTheWhole(open(name), all, new Map([['t/displays#1', shelf]])))
  expect(told(shelfOf([{ of: 't/displays/overview' }, { of: 't/displays/tank', about: ['../plant/tank'] }]))).toEqual([true, false, false])
  // A shelf that was kept from before says it of none.
  expect(told(shelfOf([{ of: 't/displays/overview' }, { of: 't/displays/tank' }]))).toEqual([false, false, false])
})
