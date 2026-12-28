import { expect, test } from 'bun:test'
import { definitionOver, type Definition } from '@leitbild/scenario'
import { geoPointFromLonLat, routeDistanceMeters } from '../../../core/model/index.ts'
import { hasUnits, inTwoCases, people, runsThrough, SCENARIOS, usesOf } from '../../../scenarios/test/run-through.ts'

const WITH_UNITS = SCENARIOS.filter(hasUnits)
test('units are sent in five scenarios', () => expect(WITH_UNITS).toEqual(['fire-desk', 'halden-border', 'halden-emergency', 'ports-emergency', 'supply-run']))
const whole = (name: string): Definition => { const own = people.get(name) as Definition; return own.of === undefined ? own : definitionOver(whole(own.of), own) }
/** The units of a scenario that go somewhere, each where it is put; a site stays where it is and has no body. */
const unitsOf = (name: string) => usesOf(people.get(name)!).flatMap(([unit, { of, at }]) => (of === undefined || whole(of).parameters?.['mobility-mode']?.is === undefined ? [] : [{ unit, at: at as { lon: number; lat: number; turn?: number } }]))
test.each(WITH_UNITS)('every unit of %s says how it is turned at its start', name => {
  expect(unitsOf(name).length).toBeGreaterThan(2)
  expect(unitsOf(name).filter(({ at }) => at.turn === undefined)).toEqual([])
})
test.each(WITH_UNITS)('no two units of %s begin within three metres of each other, or go back to one spot', name => {
  const all = unitsOf(name).map(({ unit, at }) => ({ unit, spots: [at, usesOf(people.get(name)!).find(([one]) => one === unit)![1].parameters?.base as typeof at | undefined ?? at] }))
  const near = all.flatMap((a, i) => all.slice(0, i).flatMap(b => [0, 1].filter(k => routeDistanceMeters(geoPointFromLonLat(a.spots[k]!.lon, a.spots[k]!.lat), geoPointFromLonLat(b.spots[k]!.lon, b.spots[k]!.lat)) < 3).map(k => ({ a: a.unit, b: b.unit, k }))))
  expect(near).toEqual([])
})
/** The two long exercises: the one session of each is run in two cases, cut at this second of it. */
const LONG = { 'halden-emergency': 600, 'ports-emergency': 1_200 }
test.each(WITH_UNITS.filter(name => !Object.hasOwn(LONG, name)))('%s runs: every moment comes, and each guide leads from its first step to its end', runsThrough, 30_000)
for (const [name, cut] of Object.entries(LONG)) {
  const { first, rest } = inTwoCases(name, cut)
  test(`${name} starts, and runs for its first ${cut / 60} minutes`, first, 30_000)
  test(`${name} runs on: every moment comes, and each guide leads from its first step to its end`, rest, 30_000)
}
