// One way to read components: a library and the plugins of a program answer what a scene is checked with and brought to
// today with: test components and test plugins, and the shared folder as it is read.
import { describe, expect, test } from 'bun:test'
import { answers, component, COMMON, faults, inForce, player, read, today, type Comp, type Finding, type Library, type Plugin, type Scene, type Settings } from '../src/index.ts'

const origin = { made: 'person', class: 'invented', evidence: 'a test' }
const library = (raw: Record<string, object>): Library => {
  const findings: Finding[] = [], comps = new Map<string, Comp>(Object.entries(raw).map(([id, x]) => [id, component(id, { origin, ...x }, `${id}/component.toml`, findings)]))
  return { comps, findings, words: { units: { m: { of: 'length' }, kg: { of: 'mass' } }, roles: {} } }
}
const lib = library({
  desk: {
    label: 'Desk', was: ['table'], properties: { height: { value: '0.72 m', allowed: [0.65, 1.3], label: 'Height' } },
    frames: { top: { joint: { type: 'prismatic', axis: [0, 0, 1], use: 'adjustment', position: 'height' } }, S_left: {}, S_right: {} },
    ports: { power: { kind: 'power.c14', dir: 'in', count: 2 } },
    offers: { finish: { values: ['light', 'dark'] } },
  },
  truck: { label: 'Truck', properties: { payload: { value: '500 kg', allowed: [100, 2000], label: 'Payload' } }, offers: { payload: { property: 'payload' } } },
  board: { label: 'Board', offers: { left: { holds: 'thing' } } },
  crew: { label: 'Crew', roles: ['crew'] },
})
/** A program's plugins: one adds a lamp to everything and owns the light; the other plays trucks. */
const lamps: Plugin = { id: 'lamps', words: () => ({ light: { holds: 'table' } }), conditions: { light: { holds: 'table' } } }
const yard: Plugin = {
  id: 'yard', words: is => is === 'truck' ? { side: { values: ['blue', 'red'] } } : undefined, conditions: { weather: { holds: 'table' } }, roles: ['crew'],
  whole: (is, set) => is === 'truck' && set.side === 'red' && (set.payload as number) > 500 ? 'a red truck carries 500 kg at most' : undefined,
  // asked by the roles of the component and its bases, as well as by its name
  tells: (is, roles) => is === 'truck' ? ['go', 'stop'] : roles.includes('crew') ? ['stand-down'] : undefined, pluginTells: ['close-road'],
}
const app = answers(lib, [lamps, yard])

test("a component's settings are its own and the words its plugins add", () => {
  expect(app.findings).toEqual([])
  expect(Object.keys(app.settings!('desk')!)).toEqual(['top', 'finish', 'light'])
  expect(app.settings!('truck')).toEqual({ payload: { property: 'payload', allowed: [100, 2000], unit: 'kg' }, light: { holds: 'table' }, side: { values: ['blue', 'red'] } })
  expect(app.settings!('sofa')).toBeUndefined()
  // where it can be placed and joined, and looked at: its frames and ports
  expect(app.offer!('desk')).toEqual({ frames: { top: { moves: true }, S_left: { moves: false }, S_right: { moves: false } }, ports: { power: { count: 2 } } })
  expect(app.views!('desk')).toEqual(['top', 'S_left', 'S_right'])
  expect(app.offer!('sofa')).toBeUndefined()
  // what a thing, or a plugin itself, can be told
  expect(app.tells!('truck')).toEqual(['go', 'stop']); expect(app.tells!('desk')).toEqual([]); expect(app.tells!('yard')).toEqual([])
  expect(app.pluginTells!('yard')).toEqual(['close-road']); expect(app.pluginTells!('lamps')).toEqual([]); expect(app.pluginTells!('truck')).toEqual([])
})

describe('settings in force', () => {
  const lift = library({
    truck: { label: 'Truck', properties: { payload: { value: '500 kg', allowed: [100, 2000], label: 'Payload' } }, offers: { payload: { property: 'payload' } } },
    'heavy-truck': { label: 'Heavy truck', is: 'truck', properties: { payload: { value: '900 kg' } } },
    'overloaded-truck': { label: 'Overloaded truck', is: 'truck', properties: { payload: { value: '3000 kg' } } },
  })
  const seen: Settings[] = []
  const judge = answers(lift, [{ id: 'judge', whole: (_, set) => { seen.push(set); return undefined } }])
  const scene = (parts: Scene['parts']): Scene => ({ format: 'scene/1', id: 'lift', label: 'Lift', conditions: {}, types: { light: { is: 'heavy-truck', set: { payload: 300 } } }, parts })

  test("are a thing's own and its kept settings' over what its component's library gives, and the plugins judge those", () => {
    expect(judge.values!('heavy-truck')).toEqual({ set: { payload: 900 }, faults: [] })
    expect(inForce(scene({}), { is: 'light', set: { payload: 1200 } }, judge)).toEqual({ is: 'heavy-truck', set: { payload: 1200 }, faults: [] })
    seen.length = 0
    expect(faults(scene({ a: { is: 'heavy-truck' }, b: { is: 'light' }, c: { is: 'light', set: { payload: 1200 } } }), judge)).toEqual([])
    expect(seen).toEqual([{ payload: 900 }, { payload: 300 }, { payload: 1200 }])
  })

  test('a value the library cannot give is left out and stops the scene, said once where it is first used; nothing is judged on what is left', () => {
    expect(judge.values!('overloaded-truck')).toEqual({ set: {}, faults: [expect.stringContaining('payload: the library\'s value is out of its limits')] })
    seen.length = 0
    const found = faults(scene({ a: { is: 'overloaded-truck' }, b: { is: 'overloaded-truck', set: { payload: 600 } } }), judge)
    expect(found.map(f => f.code + ' ' + f.where)).toEqual(['library-fault parts.a'])
    expect(found[0]!.text).toStartWith("parts.a: overloaded-truck's payload: the library's value is out of its limits")
    expect(seen).toEqual([])
  })
})

test('one word has one owner: a word two say is a fault, and so is one plugin named twice', () => {
  const paint: Plugin = { id: 'paint', words: is => is === 'desk' ? { finish: { values: ['oak'] } } : undefined, conditions: { light: { holds: 'text' } } }
  const said = answers(lib, [lamps, paint, { id: 'lamps' }]).findings.map(f => f.code + ' ' + f.where + ' ' + f.text)
  expect(said).toEqual([
    'same-name lamps lamps: two plugins have this name',
    'same-name the plugin paint the plugin paint: "finish" is a word of desk already',
    'same-name the plugin paint the plugin paint: "light" is a word of the plugin lamps already',
  ])
})

test('a scene is checked with them', () => {
  const scene: Scene = {
    format: 'scene/1', id: 'yard', label: 'Yard', conditions: { light: { level: 0.4 }, weather: { rain: true } },
    parts: {
      'desk-1': { is: 'desk', at: { pos: [0, 0, 0] }, set: { top: 0.8, finish: 'dark', light: { on: true } } },
      'truck-1': { is: 'truck', at: { pos: [9, 0, 0] }, set: { side: 'red', payload: 400 } },
      board: { is: 'board', set: { left: { to: 'desk-1', view: 'S_left' } } },
      'crew-1': { is: 'crew' },
    },
    roles: { driver: { label: 'Driver', sees: 'all' }, both: { label: 'Driver and crew', plays: ['driver', 'crew-1'] } },
    events: { start: { at: 10, do: [{ tell: 'go', to: 'truck-1' }, { tell: 'close-road', by: 'yard' }] } },
  }
  const codes = (x: object) => faults({ ...scene, ...x }, app).map(f => f.code + ' ' + f.where)
  expect(codes({})).toEqual([])
  const thing = (id: string, t: object) => codes({ parts: { ...scene.parts, [id]: t } })
  expect(thing('truck-1', { is: 'truck', set: { side: 'green' } })).toEqual(['not-allowed parts.truck-1.set.side'])
  expect(thing('truck-1', { is: 'truck', set: { side: 'red', payload: 900 } })).toEqual(['not-allowed parts.truck-1'])
  expect(thing('desk-1', { is: 'desk', set: { top: 2, wheels: 4 } })).toEqual(['not-allowed parts.desk-1.set.top', 'not-offered parts.desk-1.set.wheels'])
  expect(thing('x', { is: 'sofa' })).toEqual(['no-such-component parts.x'])
  expect(thing('board', { is: 'board', set: { left: { to: 'desk-1', view: 'S_middle' } } })).toEqual(['no-view parts.board.set'])
  expect(codes({ conditions: { fog: 1, weather: 3 } })).toEqual(['bad-condition conditions.fog', 'bad-condition conditions.weather'])
  // a role plays other roles, or things a person may play: a crew, not a truck
  expect(codes({ roles: { ...scene.roles, two: { label: 'Two', plays: ['pilot'] } } })).toEqual(['no-role roles.two'])
  expect(codes({ roles: { ...scene.roles, two: { label: 'Two', plays: ['truck-1'] } } })).toEqual(['no-role roles.two'])
  expect(app.tells!('crew')).toEqual(['stand-down'])
  expect(codes({ events: { start: { at: 10, do: [{ tell: 'fly', to: 'truck-1' }, { tell: 'open-road', by: 'yard' }] } } })).toEqual(['cannot-be-told events.start', 'cannot-be-told events.start'])
  expect(codes({ connections: { cord: { a: { part: 'desk-1', port: 'power#3' }, b: { part: 'desk-1', port: 'power#1' } } } })).toEqual(['bad-socket connections.cord'])
})

test("a scene is brought to today's names by them: a component asked by an earlier name", () => {
  expect(app.names!('table')!.type).toEqual({ desk: ['table'] })
  expect(app.names!('chair')).toBeUndefined()
  const old: Scene = { format: 'scene/1', id: 'old', label: 'Old', conditions: {}, parts: { t: { is: 'table', set: { finish: 'light' } } } }
  const read = today(old, app)
  expect(read.renamed).toEqual(['t: table is desk now'])
  expect(read.scene.parts.t).toEqual({ is: 'desk', set: { finish: 'light' } })
  expect(faults(read.scene, app)).toEqual([])
})

test('the shared components, read from their folder: another scene on a screen names its program and its scene', () => {
  const shared = answers(read([COMMON]))
  expect(shared.findings).toEqual([])
  expect(shared.settings!('another-scene')).toEqual({ app: { holds: 'text', label: 'Program' }, item: { holds: 'text', label: 'Scene' } })
  // what a screen shows of another scene or a page is a view of that program or page: any is taken
  expect(['another-scene', 'web-page', 'room'].map(is => shared.views!(is))).toEqual([undefined, undefined, []])
  const room = (set: Settings): Scene => ({ format: 'scene/1', id: 'room', label: 'Room', conditions: {}, parts: { shown: { is: 'another-scene', label: 'Supply run', set } } })
  expect(faults(room({ app: 'world', item: 'supply-run' }), shared)).toEqual([])
  expect(faults(room({ app: 'world', run: 'r-1' }), shared).map(f => f.code + ' ' + f.where)).toEqual(['not-offered parts.shown.set.run'])
})

test('a thing has one player: the plugin or engine that plays one of its roles, its base\'s included, says what it calls it', () => {
  const roles = library({
    vehicle: { label: 'Vehicle', roles: ['moves'] },
    van: { label: 'Van', is: 'vehicle', roles: ['carries'] },
    cone: { label: 'Cone' },
  })
  const fleet = { id: 'fleet', plays: { carries: { as: 'unit' } } }, roads = { id: 'roads', plays: { moves: { as: 'mover' } } }
  // one player, by the component's own role or by its base's
  expect(player(roles, 'van', [fleet])).toEqual({ player: fleet, role: 'carries', as: 'unit' })
  expect(player(roles, 'vehicle', [fleet, roads])).toEqual({ player: roads, role: 'moves', as: 'mover' })
  // none: no given plays a role of it, or the library has no such component
  expect(player(roles, 'cone', [fleet, roads])).toBeUndefined()
  expect(player(roles, 'sofa', [fleet])).toBeUndefined()
  // two would play it: each is named, never the first heard
  const both = player(roles, 'van', [fleet, roads])
  expect(both).toEqual({ finding: { level: 'error', code: 'two-players', where: 'van', text: 'van: fleet plays carries, roads plays moves; a thing has one player' } })
  // one that plays two of its roles is two claims too
  expect(player(roles, 'van', [{ id: 'depot', plays: { carries: { as: 'unit' }, moves: { as: 'mover' } } }])).toHaveProperty('finding.code', 'two-players')
})
