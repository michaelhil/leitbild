// The form of a scene: what it may say, what is a fault, and what arranging, playing and Reset do to it.
import { expect, test } from 'bun:test'
import { another, behind, change, changed, faults, play, reset, things, type Offer, type Offered, type Scene, type Stand } from '../src/index.ts'

const none: Offer = { frames: {}, ports: {} }
const LIBRARY: Record<string, Offer> = {
  room: none, desk: { frames: {}, ports: { power: { count: 2 } } }, plant: { frames: {}, ports: { out: { count: 1 } } }, grid: { frames: {}, ports: { in: { count: 1 } } }, building: none, ambulance: none, call: none, tray: none,
}
const SETTINGS: Record<string, Record<string, Offered>> = { ambulance: { colour: { values: ['yellow', 'blue'] }, crew: { allowed: [1, 4] } } }
const app = { offer: (is: string) => LIBRARY[is], settings: (is: string) => SETTINGS[is], rules: (p: string) => p === 'fieldwork', condition: (c: string) => c === 'weather' || c === 'light' }
const codes = (x: unknown) => faults(x, app).map(f => `${f.code} ${f.where}`)

const halden: Scene = {
  format: 'scene/1', id: 'halden', label: 'Halden', conditions: { date: '2026-10-30T04:00:00Z', weather: { visibilityM: 4500 } },
  parts: {
    'unit-2': { is: 'plant', label: 'Halden Unit 2', at: { lon: 11.477, lat: 59.085 }, parts: { building: { is: 'building', at: { pos: [10, 0, 0], turn: 90 }, parts: { desk: { is: 'desk', at: { pos: [1, 0, 0] } } } } } },
    grid: { is: 'grid', at: { lon: 11.4, lat: 59.1 } },
    'ambulance-1': { is: 'blue-ambulance', at: { lon: 11.39, lat: 59.12 }, set: { crew: 3 } },
  },
  types: { 'blue-ambulance': { is: 'ambulance', label: 'Blue ambulance', set: { colour: 'blue', crew: 2 } } },
  connections: { line: { a: { part: 'unit-2', port: 'out' }, b: { part: 'grid', port: 'in' }, by: 'electrical' } },
  sides: { blue: { label: 'Blue', colour: '#2563eb' } }, roles: { controller: { label: 'Controller', class: 'controller', sees: 'all' }, driver: { label: 'Driver', sees: ['blue'] } },
  events: [
    { id: 'answer', at: 60, do: [{ tell: 'dispatch', to: 'ambulance-1', with: { call: 'c-1' } }, { set: { 'c-1': { priority: 'P1' } } }] },
    { id: 'call', at: 30, label: 'A call', do: [{ add: { 'c-1': { is: 'call', at: { lon: 11.375, lat: 59.118 } } } }] },
  ],
  rules: { fieldwork: { priorities: ['P1', 'P2'] } }, opens: { lon: 11.4, lat: 59.1, zoom: 12 },
}

test('a scene of every kind of thing has no faults', () => expect(codes(halden)).toEqual([]))

test('a whole floor: several rooms, each with what stands in it, and a cable from one to the other', () => {
  const floor: Scene = {
    format: 'scene/1', id: 'floor', label: 'Second floor', conditions: {},
    parts: {
      'room-a': { is: 'room', at: { pos: [0, 0, 0] }, set: { width: 6, depth: 4 }, parts: { 'desk-a': { is: 'desk', at: { pos: [1, 1, 0] } } } },
      'room-b': { is: 'room', at: { pos: [6, 0, 0], turn: 90 }, set: { width: 4, depth: 4 }, parts: { 'desk-b': { is: 'desk', at: { pos: [1, 0, 0] } } } },
      tray: { is: 'tray' },
    },
    connections: { cable: { a: { part: 'desk-a', port: 'power#2' }, b: { part: 'desk-b', port: 'power#1' }, via: ['tray'] } },
  }
  expect(codes(floor)).toEqual([])
  const pos = things(floor).parts.get('desk-b')!.pose!.pos
  expect(pos[0]).toBeCloseTo(6, 12); expect(pos[1]).toBeCloseTo(1, 12)
  // No room at all is a scene too.
  expect(codes({ ...floor, parts: {}, connections: {} })).toEqual([])
})

test('what stands in a thing on the earth is placed in metres in its frame', () => {
  const t = things(halden).parts, desk = t.get('desk')!
  expect(t.get('unit-2')).toMatchObject({ earth: { lon: 11.477, lat: 59.085 }, ground: 'unit-2', pose: { pos: [0, 0, 0], turn: 0 } })
  expect(desk.ground).toBe('unit-2'); expect(desk.earth).toBeUndefined()
  expect(desk.pose!.pos[0]).toBeCloseTo(10, 12); expect(desk.pose!.pos[1]).toBeCloseTo(1, 12); expect(desk.pose!.turn).toBe(90)
})

test('a kept setting stands for its component; the thing has the last word', () => {
  expect(behind(halden, halden.parts['ambulance-1']!)).toEqual({ is: 'ambulance', set: { colour: 'blue', crew: 3 } })
  const types = { a: { is: 'b' }, b: { is: 'a' } }
  expect(codes({ ...halden, types: { ...halden.types, ...types } })).toEqual(['in-a-circle types.a', 'in-a-circle types.b'])
})

test('what nobody offers or knows is a fault, never dropped', () => {
  const with1 = (part: object) => codes({ ...halden, parts: { ...halden.parts, x: part } })
  expect(with1({ is: 'airship' })).toEqual(['no-such-component x'])
  expect(with1({ is: 'ambulance', set: { colour: 'pink' } })).toEqual(['not-allowed parts.x.set.colour'])
  expect(with1({ is: 'ambulance', set: { wings: 2 } })).toEqual(['not-offered parts.x.set.wings'])
  expect(with1({ is: 'ambulance', at: { lon: 200, lat: 0 } })).toEqual(['bad-at x'])
  expect(with1({ is: 'ambulance', at: { lon: 11, lat: 59, pos: [0, 0, 0] } })).toEqual(['bad-at x'])
  expect(with1({ is: 'ambulance', hue: 1 })).toEqual(['unknown-key parts.x'])
  expect(codes({ ...halden, packs: [] })).toEqual(['unknown-key scene'])
  expect(codes({ ...halden, conditions: { date: 'tomorrow', tide: 1 } })).toEqual(['bad-date conditions.date', 'unknown-key conditions.tide'])
  expect(codes({ ...halden, roles: { r: { label: 'R', sees: ['red'] } } })).toEqual(['no-side roles.r'])
  expect(codes({ ...halden, format: 'scene/0' })).toEqual(['bad-format format'])
  expect(codes({ ...halden, connections: { c: { a: { part: 'unit-2', port: 'out' }, b: { part: 'gird', port: 'in' } } } })).toEqual(['no-part connections.c'])
})

test('an event speaks of what is there at its time', () => {
  const early = { id: 'early', at: 10, do: [{ tell: 'dispatch', to: 'c-1' }] }
  expect(codes({ ...halden, events: [...halden.events!, early] })).toEqual(['no-part events.early'])
  expect(codes({ ...halden, events: [{ id: 'twice', at: 5, do: [{ add: { grid: { is: 'grid' } } }] }] })).toEqual(['same-name events.twice'])
  expect(codes({ ...halden, events: [{ id: 'both', at: 5, do: [{ tell: 'x', set: {} }] }] })).toEqual(['bad-event events.both'])
})

test('before Play everything arranges; afterwards only arranging stays, and Reset returns to it', () => {
  const crew = (n: number) => (s: Scene): Scene => ({ ...s, parts: { ...s.parts, 'ambulance-1': { ...s.parts['ambulance-1']!, set: { crew: n } } } })
  const without = (s: Scene): Scene => { const { grid: _, ...parts } = s.parts; return { ...s, parts } }
  let s: Stand = change({ arranged: halden }, crew(1))
  expect(s.now).toBeUndefined(); expect(s.arranged.parts['ambulance-1']!.set).toEqual({ crew: 1 }); expect(changed(s)).toEqual({ came: [], gone: [], other: [] })
  s = play(s)
  expect(play(s)).toBe(s)
  s = change(s, crew(4)); s = change(s, without)
  expect(s.arranged.parts['ambulance-1']!.set).toEqual({ crew: 1 })
  expect(changed(s)).toEqual({ came: [], gone: ['grid'], other: ['ambulance-1'] })
  // Arranged while it plays: in both, and Reset keeps it.
  s = change(s, x => ({ ...x, parts: { ...x.parts, new: { is: 'desk' } } }), true)
  s = reset(s)
  expect(s.now).toBeUndefined(); expect(Object.keys(s.arranged.parts)).toEqual(['unit-2', 'grid', 'ambulance-1', 'new'])
})

test('a new scene from the middle begins there, and returns there', () => {
  const begun = play({ arranged: halden }), tripped: Stand = { ...begun, now: { ...begun.now!, time: 75, done: ['call', 'answer'], states: { plant: { tripped: true } } } }
  const b = another(tripped, 'after-the-trip', 'After the trip')
  expect(b.arranged).toMatchObject({ id: 'after-the-trip', from: { scene: 'halden', at: 75 } })
  const later: Stand = { ...play(b), now: { ...play(b).now!, time: 900, states: {} } }
  expect(play(b).now).toMatchObject({ time: 75, done: ['call', 'answer'], states: { plant: { tripped: true } } })
  expect(play(reset(later)).now).toEqual(play(b).now!)
  // From one that has not played: as arranged, and it begins at the beginning.
  expect(another({ arranged: halden }, 'copy', 'Copy')).toEqual({ arranged: { ...halden, id: 'copy', label: 'Copy', from: { scene: 'halden' } } })
})
