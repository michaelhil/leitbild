// A scene follows the library: new names are carried over, a number beyond a new limit is set to it, and what has gone is taken out and named.
import { expect, test } from 'bun:test'
import { faults, successor, today, type Answers, type Names, type Offer, type Offered, type Scene } from '../src/index.ts'

const desk: Names = { type: { desk: ['table'] }, property: { lift: ['height'], tilt: [] }, frame: { left: ['S_left'], right: [], J_arm: ['J_head'] }, port: { power: ['mains'] } }
const offered: Record<string, Offered> = { lift: { allowed: [0, 0.6], unit: 'm' }, tilt: { allowed: [0, 1] }, J_arm: { count: 2, each: [[-1, 1], [0, 2]] }, shows: { holds: 'table', by: 'view' }, look: { holds: 'table' }, like: { holds: 'component' } }
const places: Record<string, Offer> = { desk: { frames: { left: { moves: false } }, ports: { power: { count: 3 } } }, page: { frames: {}, ports: {} } }
const is = (x: string) => x === 'desk' || x === 'table'
const app: Answers = {
  offer: x => places[x],
  settings: x => x === 'desk' ? offered : x === 'page' ? {} : undefined,
  views: x => x === 'desk' ? ['left', 'right'] : undefined, names: x => is(x) ? desk : undefined,
}
const at = { pos: [0, 0, 0] as [number, number, number] }
const old: Scene = {
  format: 'scene/1', id: 'office', label: 'Office', conditions: {},
  types: { high: { is: 'table', set: { height: 0.9 } } },
  parts: {
    a: { is: 'table', at, set: { height: 0.2, J_head: [0, 5], shows: { S_left: { to: 'p', view: 'front' } } }, parts: { on: { is: 'high', at, set: { look: { eyes: { to: 'a', view: 'S_left' } } } } } },
    p: { is: 'page' },
  },
  connections: { w: { a: { part: 'a', port: 'mains#2' }, b: { part: 'on', port: 'power#1' } } },
  events: { e: { at: 5, do: [{ add: { late: { is: 'table', at } } }, { alter: { late: { set: { height: 2, like: 'table' } }, a: { set: { look: { eyes: { to: 'late', view: 'S_left' } } } } } }] } },
}

test('every name a scene holds of a component is the one of today, wherever it stands, and a number is within its limits', () => {
  const { scene, renamed, limited } = today(old, app)
  expect(scene.types).toEqual({ high: { is: 'desk', set: { lift: 0.6 } } })
  expect(scene.parts.a).toEqual({ is: 'desk', at, set: { lift: 0.2, J_arm: [0, 2], shows: { left: { to: 'p', view: 'front' } } }, parts: { on: { is: 'high', at, set: { look: { eyes: { to: 'a', view: 'left' } } } } } })
  expect(scene.connections!.w).toEqual({ a: { part: 'a', port: 'power#2' }, b: { part: 'on', port: 'power#1' } })
  expect(scene.events!.e!.do).toEqual([{ add: { late: { is: 'desk', at } } }, { alter: { late: { set: { lift: 0.6, like: 'desk' } }, a: { set: { look: { eyes: { to: 'late', view: 'left' } } } } } }])
  expect(renamed).toContain('a: S_left is left now'); expect(limited).toEqual(['a: J_arm [0,5] is [0,2] now', 'high: lift 0.9 is 0.6 now', 'late: lift 2 is 0.6 now'])
  expect(faults(scene, app)).toEqual([])
  expect(today(scene, app)).toEqual({ scene, renamed: [], limited: [], lost: [] }); expect(today(scene, app).scene).toBe(scene)
})
test('what a component no longer has goes, that alone, and each is said', () => {
  const s: Scene = { ...old, types: { old: { is: 'lamp' } }, events: { e: { at: 1, do: [{ alter: { b: { set: { x: 1 } }, a: { set: { lift: 0.1 } } } }, { remove: ['b'] }] } },
    connections: { w: { a: { part: 'a', port: 'gas' }, b: { part: 'a', port: 'power#1' } }, far: { a: { part: 'a', port: 'power#9' }, b: { part: 'a', port: 'power#1' } }, cut: { a: { part: 'b', port: 'x' }, b: { part: 'a', port: 'power#1' } }, kept: { a: { part: 'a', port: 'mains#1' }, b: { part: 'a', port: 'power#2' } } },
    parts: { a: { is: 'desk', at: { ...at, frame: 'J_gone' }, set: { wheels: 4, lift: 0.3, tilt: 'steep', like: 'lamp', shows: { top: { to: 'p' }, left: { to: 'p' } }, look: { eyes: { to: 'a', view: 'back' }, hand: { to: 'b' }, foot: { to: 'a', view: 'S_left' } } } },
      b: { is: 'lamp', at, parts: { c: { is: 'desk', at } } }, p: { is: 'page' } } }
  const { scene, lost } = today(s, app)
  expect(scene.parts).toEqual({ a: { is: 'desk', at, set: { lift: 0.3, shows: { left: { to: 'p' } }, look: { foot: { to: 'a', view: 'left' } } } }, p: { is: 'page' } })
  expect([scene.types, Object.keys(scene.connections!), scene.events!.e!.do]).toEqual([{}, ['kept'], [{ alter: { a: { set: { lift: 0.1 } } } }, { remove: [] }]])
  expect([...lost].sort()).toEqual(['a: its frame J_gone has gone', 'a: like "lamp" has gone', 'a: shows on top has gone', 'a: tilt "steep" has gone', 'a: what points at b has gone', 'a: what points at back of a has gone', 'a: wheels 4 has gone', 'b: lamp has gone', 'connection cut has gone', 'connection far has gone', 'connection w has gone', 'old: lamp has gone'])
  expect(faults(scene, app)).toEqual([]); expect(today(scene, app).scene).toBe(scene)
})
test('two names that claim the same earlier one settle nothing', () => {
  const two: Answers = { ...app, names: x => is(x) ? { ...desk, frame: { left: ['S'], right: ['S'] } } : undefined }, s: Scene = { ...old, types: {}, events: {}, connections: {}, parts: { a: { is: 'desk', at, set: { look: { to: 'a', view: 'S' } } } } }
  expect([today(s, two).renamed, today(s, two).lost.length]).toEqual([[], 1])
})

test('the name of today for an earlier one is the one name that lists it, and none when two do', () => {
  const table = { desk: ['table', 'bench'], board: ['bench'], lamp: [] }
  expect(successor(table, 'table')).toBe('desk')
  expect(successor(table, 'bench')).toBeUndefined()
  expect(successor(table, 'desk')).toBeUndefined()
  expect(successor(table, 'chair')).toBeUndefined()
})
