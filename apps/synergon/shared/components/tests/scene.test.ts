// The form of a scene: what it may say, and what is a fault.
import { expect, test } from 'bun:test'
import { behind, faults, things, type Scene } from '../src/index.ts'
import { app, halden, quarry } from './scene-example.ts'

const codes = (x: unknown, done?: string[]) => faults(x, app, done).map(f => f.code + ' ' + f.where)
const part = (p: object) => codes({ ...halden, parts: { ...halden.parts, x: p } })
const event = (...acts: object[]) => codes({ ...halden, events: { ...halden.events, e: { at: 10, do: acts } } })

test('a scene of every kind of thing has no faults', () => expect(codes(halden)).toEqual([]))

test('a whole floor: two rooms share a wall with a door in it, and a cable goes through', () => {
  const walls = (...ids: string[]) => ids.map(to => ({ to })), wall = { is: 'wall' }
  const floor: Scene = {
    format: 'scene/1', id: 'floor', label: 'Second floor', conditions: {},
    parts: {
      'room-a': { is: 'room', at: { pos: [0, 0, 0] }, set: { outline: [[0, 0], [6, 0], [6, 4], [0, 4]], walls: walls('south', 'between', 'north', 'west') } },
      'room-b': { is: 'room', at: { pos: [6.1, 0, 0] }, set: { outline: [[0, 0], [4, 0], [4, 4], [0, 4]], walls: walls('south-b', 'east', 'north-b', 'between') } },
      south: wall, north: wall, west: wall, 'south-b': wall, east: wall, 'north-b': wall, between: { is: 'wall', set: { thickness: 0.1 }, parts: { 'door-1': { is: 'door', at: { pos: [1, 0, 0] }, set: { width: 0.9 } } } },
      'desk-a': { is: 'desk', at: { pos: [1, 1, 0] } }, 'board-b': { is: 'board', at: { pos: [9, 1, 0] } }, tray: { is: 'tray' },
    },
    connections: { cable: { a: { part: 'desk-a', port: 'power#2' }, b: { part: 'board-b', port: 'feed#1' }, via: ['tray'] } },
  }
  expect(codes(floor)).toEqual([])
  const { between: _, ...open } = floor.parts
  expect(codes({ ...floor, parts: open })).toEqual(['no-part parts.room-a.set', 'no-part parts.room-b.set'])
  // No room at all is a scene too.
  expect(codes({ ...floor, parts: {}, connections: {} })).toEqual([])
})

test('a scene in a scene: what stands in it has an address, and a place in the outer one', () => {
  const t = things(halden, app).parts, a = t.get('quarry/loader-a')!
  expect(a).toMatchObject({ is: 'loader', parent: 'quarry', ground: 'quarry', pose: { pos: [10, 0, 0], turn: 0 } })
  // Placed in metres, the inner scene moves and turns what stands in it.
  const yard: Scene = { ...quarry, id: 'yard', parts: { q: { is: 'quarry', at: { pos: [100, 0, 0], turn: 90 } } }, events: {} }, p = things(yard, app).parts.get('q/loader-a')!.pose!
  expect(p.pos[0]).toBeCloseTo(100, 12); expect(p.pos[1]).toBeCloseTo(10, 12); expect(p.turn).toBe(90)
  expect(event({ tell: 'dig', to: 'quarry/loader-z' })).toEqual(['no-part events.e']); expect(event({ tell: 'dig', to: 'loader-a' })).toEqual(['no-part events.e'])
  // It may not stand in itself, however long the way round.
  const round = { ...app, scene: (is: string) => is === 'quarry' ? { ...quarry, parts: { h: { is: 'halden' } } } : is === 'halden' ? halden : undefined }
  expect(faults(halden, round).some(f => f.code === 'in-a-circle')).toBe(true)
})

test('what stands in a thing on the earth is placed in metres in its frame', () => {
  const t = things(halden).parts, desk = t.get('desk')!
  expect(t.get('unit-2')).toMatchObject({ earth: { lon: 11.477, lat: 59.085 }, ground: 'unit-2', pose: { pos: [0, 0, 0], turn: 0 } })
  expect(desk.ground).toBe('unit-2'); expect(desk.earth).toBeUndefined()
  expect(desk.pose!.pos[0]).toBeCloseTo(10, 12); expect(desk.pose!.pos[1]).toBeCloseTo(1, 12); expect(desk.pose!.turn).toBe(90)
  // Metres and degrees side by side need to know where the scene lies.
  expect(part({ is: 'desk', at: { pos: [0, 0, 0] } })).toEqual(['no-ground place'])
  expect(codes({ ...halden, place: { lon: 11.4, lat: 59.1 }, parts: { ...halden.parts, x: { is: 'desk', at: { pos: [0, 0, 0] } } } })).toEqual([])
})

test('a kept setting stands for its component; the thing has the last word', () => {
  expect(behind(halden, halden.parts['ambulance-1']!)).toEqual({ is: 'ambulance', set: { colour: 'blue', crew: 3 } })
  const types = (t: object) => codes({ ...halden, types: { ...halden.types, ...t } })
  expect(types({ a: { is: 'b' }, b: { is: 'a' } })).toEqual(['in-a-circle types.a', 'in-a-circle types.b'])
  expect(types({ grid: { is: 'plant' } })).toContain('same-name types.grid')
})

test('what nobody offers or knows is a fault, never dropped', () => {
  expect(part({ is: 'airship' })).toEqual(['no-such-component parts.x']); expect(part({ is: 'ambulance', hue: 1 })).toEqual(['unknown-key parts.x'])
  expect(part({ is: 'ambulance', set: { colour: 'pink' } })).toEqual(['not-allowed parts.x.set.colour']); expect(part({ is: 'ambulance', set: { wings: 2 } })).toEqual(['not-offered parts.x.set.wings'])
  expect(part({ is: 'ambulance', at: { lon: 200, lat: 0 } })).toEqual(['bad-at x']); expect(part({ is: 'ambulance', at: { lon: 11, lat: 59, pos: [0, 0, 0] } })).toEqual(['bad-at x', 'no-ground place'])
  expect(part({ is: 'screen', set: { left: { to: 'nobody' } } })).toEqual(['no-part parts.x.set'])
  expect(codes({ ...halden, parts: { ...halden.parts, Grid: { is: 'desk' } } })).toEqual(['same-name Grid'])
  const top = (x: object) => codes({ ...halden, ...x })
  expect(top({ plugins: [] })).toEqual(['unknown-key scene']); expect(top({ format: 'scene/0' })).toEqual(['bad-format format'])
  expect(top({ place: 'here' })).toEqual(['bad-at place']); expect(top({ opens: 'north' })).toEqual(['bad-at opens'])
  for (const date of ['1', 'tomorrow', '2026-10-30', '2026-10-30T04:00:00']) expect(top({ conditions: { date } })).toEqual(['bad-date conditions.date'])
  expect(top({ conditions: { tide: 1 } })).toEqual(['bad-condition conditions.tide']); expect(top({ rules: { tide: {} } })).toEqual(['unknown-key scene'])
  // a side fights other sides of the scene
  expect(top({ sides: { blue: { label: 'Blue', colour: '#2563eb', hostile: ['green'] } } })).toEqual(['no-side sides.blue'])
  expect(top({ sides: { blue: { label: 'Blue', colour: '#2563eb', hostile: ['blue'] } } })).toEqual(['no-side sides.blue'])
  expect(top({ roles: { r: { label: 'R', sees: ['green'] } } })).toEqual(['no-side roles.r']); expect(top({ roles: { r: { label: 'R', plays: ['ghost'] } } })).toEqual(['no-role roles.r']); expect(top({ roles: { r: { label: 'R' } } })).toEqual(['bad-shape roles.r'])
  const line = halden.connections!.line!
  expect(top({ connections: { c: { ...line, b: { part: 'gird', port: 'in' } } } })).toEqual(['no-part connections.c'])
  expect(top({ connections: { line, again: { a: { part: 'desk', port: 'power#1' }, b: { part: 'grid', port: 'in' } } } })).toEqual(['socket-taken connections.again'])
  // An outlet has a cable behind it and a cord in front.
  const box = { part: 'x', port: 'feed#1' }
  expect(codes({ ...halden, parts: { ...halden.parts, x: { is: 'board' } }, connections: { line, behind: { a: { part: 'desk', port: 'power#1' }, b: box }, front: { a: box, b: { part: 'desk', port: 'power#2' } } } })).toEqual([])
})

test('an event speaks of what is there at its time, and of what can be told', () => {
  expect(event({ tell: 'drive', to: 'c-1' })).toEqual(['no-part events.e']); expect(event({ add: { grid: { is: 'grid' } } })).toEqual(['same-name events.e'])
  expect(event({ tell: 'fly', to: 'ambulance-1' })).toEqual(['cannot-be-told events.e']); expect(event({ tell: 'clear-up' })).toEqual(['bad-event events.e'])
  expect(event({ tell: 'x', add: {} })).toEqual(['bad-event events.e']); expect(event({ write: { rules: {} } })).toEqual(['bad-event events.e'])
  expect(event({ add: { y: { is: 'ambulance', set: { crew: 9 } } } })).toEqual(['not-allowed events.e.add.y.set.crew'])
  expect(event({ add: { y: { is: 'ambulance' } } }, { alter: { y: { set: { crew: 9 } } } })).toEqual(['not-allowed events.e.y.set.crew'])
})
