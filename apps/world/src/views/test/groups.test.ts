// Many places near each other on the map are one disc with their number, and coming nearer opens it.
import { expect, test } from 'bun:test'
import type { Visual } from '@leitbild/scenario'
import camera from '../../engines/monitor/definitions/monitor/report/camera.json' with { type: 'json' }
import car from '../../engines/traffic/definitions/traffic/car.json' with { type: 'json' }
import { isNameless } from '../scenario/crowd.ts'
import { APART, type Dot, type Group, edgesOf, groupsAt, saysOf } from '../scenario/groups.ts'

const dot = (name: string, lon: number, lat: number): Dot => ({ name, at: { lon, lat } }), namesOf = (groups: readonly Group[]) => groups.map(({ all }) => all.map(({ name }) => name))
/** 2,000 places over all of Norway, many of them in one town; the same ones each time. */
const many = Array.from({ length: 2000 }, (_, i) => (i % 3 === 0 ? dot(`r${i}`, 10.6 + ((i * 7) % 100) / 500, 59.85 + ((i * 13) % 100) / 900) : dot(`r${i}`, 5 + ((i * 37) % 1000) / 50, 58 + ((i * 91) % 1300) / 100)))
/** Pixels between two places at a zoom; up to a tenth too few where they lie far apart to the north. */
const pixels = (a: Dot['at'], b: Dot['at'], zoom: number): number => { const one = (512 * 2 ** zoom) / 360; return Math.hypot((a.lon - b.lon) * one, ((a.lat - b.lat) * one) / Math.cos((a.lat * Math.PI) / 180)) }

test('what lies near is one group, what lies alone is none, and from nearer they come apart', () => {
  const [a, b, far] = [dot('a', 10, 60), dot('b', 10.01, 60), dot('far', 12, 60)]
  expect(namesOf(groupsAt([b, far, a], 6))).toEqual([['a', 'b']])
  expect(groupsAt([b, far, a], 6)[0]!.at).toEqual(a.at)
  expect(groupsAt([a, b, far], 14)).toEqual([])
  expect(groupsAt([], 6)).toEqual([])
})
test('the groups go by the places alone: in whatever order they are told, the same ones; none is in two; and no two discs lie on each other', () => {
  for (const zoom of [3, 4.5, 7, 10]) {
    const groups = groupsAt(many, zoom), inOne = groups.flatMap(({ all }) => all.map(({ name }) => name))
    expect(groups.length).toBeGreaterThan(0); expect(groups.every(({ all }) => all.length > 1)).toBe(true)
    expect(new Set(inOne).size).toBe(inOne.length)
    expect(namesOf(groupsAt([...many].reverse(), zoom))).toEqual(namesOf(groups))
    for (const [i, one] of groups.entries()) for (const other of groups.slice(i + 1)) expect(pixels(one.at, other.at, zoom)).toBeGreaterThan(APART * 0.9)
  }
})
test('a group knows its edges, so that a press shows all of it', () => {
  expect(edgesOf(groupsAt([dot('a', 10, 60), dot('b', 10.02, 59.99), dot('c', 9.99, 60.01)], 5)[0]!)).toEqual([9.99, 59.99, 10.02, 60.01])
})
test('its words name the first few and count the rest', () => {
  expect(saysOf(['Moss', 'Rygge'])).toBe('2 near each other: Moss, Rygge. Press to come nearer.')
  expect(saysOf(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'])).toBe('8 near each other: a, b, c, d, e and 3 more. Press to come nearer.')
})
test('the reports of the monitor have names and are put together; cars have none and stay dots', () => {
  expect([camera, car].map(({ visuals }) => isNameless(visuals.map as unknown as Visual))).toEqual([false, true])
})
