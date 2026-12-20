// What a component offers a scene, and that a scene is held to it.
import { expect, test } from 'bun:test'
import { body, check, component, faults, joined, offers, type Comp, type Finding, type Library, type Scene } from '../src/index.ts'

const origin = { made: 'person', class: 'invented', evidence: 'a test' }
const library = (raw: Record<string, object>): Library => {
  const findings: Finding[] = [], comps = new Map<string, Comp>(Object.entries(raw).map(([id, x]) => [id, component(id, { origin, ...x }, `${id}/component.toml`, findings)]))
  return { comps, findings, words: { units: { m: { of: 'length' }, '1': { of: 'number' } }, roles: {} } }
}
const lib = library({
  desk: {
    label: 'Desk', properties: { height: { value: '0.72 m', allowed: [0.65, 1.3] }, lever: { value: '0 m', allowed: [-1, 1] }, crew: { value: 2, allowed: [1, 4] } },
    frames: { top: { label: 'Height of the top', joint: { type: 'prismatic', axis: [0, 0, 1], use: 'adjustment', position: 'height' } }, stick: { joint: { type: 'prismatic', axis: [0, 0, 1], use: 'control', position: 'lever' } }, stuck: { joint: { type: 'prismatic', axis: [0, 0, 1], locked: true, position: 'height' } } },
    offers: { finish: { label: 'Finish of the top', values: ['light', 'dark'] }, crew: { property: 'crew', allowed: [1, 2] } },
  },
  'long-desk': { label: 'Long desk', is: 'desk', offers: { length: { allowed: [1.6, 2.4] } } },
})
const codes = (l: Library, id: string) => check(l, id).map(f => f.code)

test('a joint that is not locked is offered by itself; the rest is named', () => {
  const { settings } = offers(lib, lib.comps.get('desk')!, body(lib, 'desk').frames)
  expect(settings).toEqual({
    top: { label: 'Height of the top', property: 'height', allowed: [0.65, 1.3], unit: 'm' }, stick: { property: 'lever', allowed: [-1, 1], unit: 'm' },
    finish: { label: 'Finish of the top', values: ['light', 'dark'] }, crew: expect.objectContaining({ property: 'crew', allowed: [1, 2] }),
  })
  expect(codes(lib, 'desk')).toEqual([])
  // What its base offers, it offers too.
  expect(Object.keys(offers(lib, lib.comps.get('long-desk')!).settings)).toEqual(['length', 'finish', 'crew'])
  expect(codes(lib, 'long-desk')).toEqual([])
})

test('a locked joint whose lock is assumed is offered all the same; assumed is true or left out', () => {
  const desk = (joint: object) => library({ d: { label: 'D', properties: { height: { value: '0.72 m', allowed: [0.65, 1.3] } }, frames: { top: { joint: { type: 'prismatic', axis: [0, 0, 1], locked: true, position: 'height', ...joint } } } } })
  const offered = (l: Library) => offers(l, l.comps.get('d')!, body(l, 'd').frames).settings
  expect([offered(desk({})), offered(desk({ assumed: true }))]).toEqual([{}, { top: { property: 'height', allowed: [0.65, 1.3], unit: 'm' } }])
  expect([codes(desk({ assumed: true }), 'd'), codes(desk({ assumed: false }), 'd')]).toEqual([[], ['bad-joint']])
})

test('an offer that means nothing is a fault', () => {
  const wrong = (offer: object) => codes(library({ a: { label: 'A', properties: { crew: { value: 2, allowed: [1, 4] } }, offers: offer as never } }), 'a')
  expect(wrong({ x: {} })).toEqual(['bad-shape']); expect(wrong({ x: { property: 'wings' } })).toEqual(['undeclared'])
  expect(wrong({ x: { property: 'crew', allowed: [0, 9] } })).toEqual(['out-of-limits']); expect(wrong({ x: { values: [] } })).toEqual(['bad-shape'])
  expect(wrong({ x: { values: ['a'], hue: 1 } })).toEqual(['unknown-key']); expect(wrong({ 'a b': { values: ['a'] } })).toEqual(['bad-name'])
})

test('a scene may set what is offered, and nothing else', () => {
  const settings = (is: string) => lib.comps.has(is) ? offers(lib, lib.comps.get(is)!, body(lib, is).frames).settings : undefined
  const scene = (set: object): Scene => ({ format: 'scene/1', id: 's', label: 'S', conditions: {}, parts: { d: { is: 'dark-desk', set: set as never } }, types: { 'dark-desk': { is: 'desk', set: { finish: 'dark' } } } })
  const said = (set: object) => faults(scene(set), { settings }).map(f => f.code)
  expect(said({ top: 1.1, crew: 1 })).toEqual([]); expect(said({ top: 1.5 })).toEqual(['not-allowed']); expect(said({ finish: 'pink' })).toEqual(['not-allowed']); expect(said({ stuck: 1 })).toEqual(['not-offered'])
})

test('one word has one owner: a lamp and a joint of the same name are a fault', () => {
  const { settings, findings } = joined({ desk: { top: { allowed: [0, 1] }, light: { allowed: [0, 9] } }, 'the room': { light: {}, shows: {} } })
  expect(findings.map(f => f.code + ' ' + f.where)).toEqual(['same-name the room']); expect(settings).toEqual({ top: { allowed: [0, 1] }, light: { allowed: [0, 9] }, shows: {} })
})

test('a setting may be a list, a pair, a text, a truth, a thing or a table', () => {
  const room = { corners: { count: 2, list: true }, walls: { holds: 'thing', list: true }, tone: { holds: 'text' }, on: { holds: 'truth' }, body: { holds: 'table' }, wide: { unit: 'm' } } as const
  const said = (set: object, whole?: string) => faults({ format: 'scene/1', id: 's', label: 'S', conditions: {}, parts: { w: { is: 'wall' }, r: { is: 'room', set } } }, { settings: is => is === 'room' ? room : {}, ...(whole && { whole: (is: string) => is === 'room' ? whole : undefined }) }).map(f => f.text.replace(/^[^:]*: /, ''))
  const right = { corners: [[0, 0], [1, 0], [1, 1]], walls: [{ to: 'w' }], tone: 'a', on: false, body: { mass: 1 }, wide: 3 }
  expect(said(right)).toEqual([]); expect(said(right, 'its corners cross')).toEqual(['its corners cross'])
  expect(said({ corners: [[0, 0], [1]] })).toEqual(['is a list, of which each is 2 numbers']); expect(said({ corners: 'round' })).toEqual(['is a list']); expect(said({ walls: ['w'] })).toEqual(['is a list, of which each is a thing, written { to: "its name" }'])
  for (const wrong of [{ tone: 1 }, { on: 'yes' }, { body: 'small' }, { wide: 'very' }]) expect(said(wrong, 'never asked')).toHaveLength(1)
})
