import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { definitionOver, type Definition } from '@leitbild/scenario'
import { geoPointFromLonLat, routeDistanceMeters } from '../../../core/model/index.ts'
import { isPlainBox } from '../../../views/3d/visual.ts'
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
type At = { readonly lon: number; readonly lat: number; readonly turn?: number }
/** Those that a moment takes in later, where they are put then. */
const comeLater = (name: string) => usesOf(people.get(name)!).flatMap(([, { parameters: said }]) => {
  const { name: unit, of, at } = (said?.with ?? {}) as { readonly name?: string; readonly of?: string; readonly at?: At }
  return said?.action !== 'take in' || of === undefined || at === undefined || whole(of).parameters?.['mobility-mode']?.is === undefined ? [] : [{ unit: unit!, at }]
})
const metres = (a: At, b: At): number => routeDistanceMeters(geoPointFromLonLat(a.lon, a.lat), geoPointFromLonLat(b.lon, b.lat))
test.each(WITH_UNITS)('no two units of %s begin within three metres of each other, or go back to one spot', name => {
  const uses = new Map(usesOf(people.get(name)!)), all = [...unitsOf(name), ...comeLater(name)].map(({ unit, at }) => ({ unit, spots: [at, uses.get(unit)?.parameters?.base as At | undefined ?? at] }))
  const near = all.flatMap((a, i) => all.slice(0, i).flatMap(b => [0, 1].filter(k => metres(a.spots[k]!, b.spots[k]!) < 3).map(k => ({ a: a.unit, b: b.unit, k }))))
  expect(near).toEqual([])
})
/** Spots on a road, with the heading along it, to the right of true north. Units of one site stand on it one behind the other, 10 m apart. */
const SPOTS = {
  'halden-emergency': [[11.39212, 59.12579, 223], [11.40766, 59.14177, 236], [11.43694, 59.12829, 265], [11.43033, 59.10794, 293], [11.38773, 59.12376, 118], [11.42919, 59.13143, 226], [11.39648, 59.12263, 262], [11.36946, 59.14469, 300]],
  'supply-run': [[11.39474, 59.12275, 261], [11.35335, 59.14271, 18]],
} as const
test.each(Object.entries(SPOTS))('every unit of %s begins on a road, turned along it, and goes back there', (name, spots) => {
  const lines = spots.map(([lon, lat, heading]) => ({ heading, stands: [0, 10, 20].map(back => ({ lon: lon - back * Math.sin(heading * Math.PI / 180) / (111_320 * Math.cos(lat * Math.PI / 180)), lat: lat - back * Math.cos(heading * Math.PI / 180) / 110_540 })) }))
  const all = [...unitsOf(name), ...comeLater(name)], off = all.filter(({ at }) => !lines.some(({ heading, stands }) => at.turn === 360 - heading && stands.some(one => metres(one, at) < 2)))
  expect(off).toEqual([])
  expect(lines.filter(({ stands }) => !all.some(({ at }) => metres(stands[0]!, at) < 2))).toEqual([])
  expect(all.filter(({ unit }) => usesOf(people.get(name)!).find(([one]) => one === unit)?.[1].parameters?.base !== undefined)).toEqual([])
})
test('a unit that no shared component shows is no car by its size: a view may draw a thing of that size as one', () => {
  const units = [...people.keys()].map(whole).filter(one => one.parameters?.['mobility-mode'] !== undefined), without = units.filter(({ parameters }) => parameters!['described-by']?.is === undefined)
  expect(without.map(({ name }) => name)).toEqual(expect.arrayContaining(['dispatch/air-ambulance', 'dispatch/helicopter', 'dispatch/recce', 'dispatch/tank', 'fire-desk/part-time-water-tanker']))
  // A site shows nothing in 3D, and so has no size.
  const sizes = without.flatMap(({ name, visuals }) => (visuals?.['3d']?.size === undefined ? [] : [{ name, size: visuals['3d'].size as readonly number[] }]))
  expect(sizes.length).toBeGreaterThan(5)
  expect(sizes.filter(({ size: [long, wide, high] }) => !isPlainBox({ long: long!, wide: wide!, high: high! }))).toEqual([])
})
test('who sits in a unit that a shared component describes has their eyes as high as that says, in a body as long, wide and high as that', async () => {
  const seated = [...people.keys()].map(whole).filter(({ parameters, visuals }) => parameters?.['mobility-mode'] !== undefined && parameters['described-by']?.is !== undefined && visuals?.['3d']?.action !== undefined)
  expect(new Set(seated.map(({ parameters }) => parameters!['described-by']!.is)).size).toBe(4)
  for (const { name, parameters, visuals } of seated) {
    const file = join(import.meta.dir, '../../../../../../packages/components/src/common', String(parameters!['described-by']!.is).split('/')[1]!, 'component.toml')
    const { properties } = Bun.TOML.parse(await Bun.file(file).text()) as { readonly properties: { readonly [name: string]: { readonly value: string } } }, metres = (what: string): number => Number.parseFloat(properties[what]!.value)
    const { size, seat } = visuals!['3d'] as unknown as { readonly size: readonly number[]; readonly seat: { readonly ahead: number; readonly right: number; readonly up: number } }
    expect([name, ...['length', 'width', 'height'].map((what, i) => Math.abs(size[i]! - metres(what)) < 0.06), seat.up]).toEqual([name, true, true, true, metres('eye-height')])
    // On the left, inside the body.
    expect([name, seat.right < 0 && -seat.right < size[1]! / 2, Math.abs(seat.ahead) < size[0]! / 2]).toEqual([name, true, true])
  }
})
/** Every dispatch definition that a scenario uses, or takes in later, and that goes nowhere: sites, calls, groups and all that lies between. */
const noUnits = (name: string): Definition[] => {
  const isOfDispatch = (one: string): boolean => one.startsWith('dispatch/') || (people.get(one)?.of !== undefined && isOfDispatch(people.get(one)!.of!))
  const ofs = usesOf(people.get(name)!).flatMap(([, { of, parameters: said }]) => [of, said?.action === 'take in' ? (said.with as { readonly of?: string }).of : undefined])
  return [...new Set(ofs)].flatMap(of => (of !== undefined && isOfDispatch(of) && whole(of).parameters?.['mobility-mode']?.is === undefined ? [whole(of)] : []))
}
test('nothing that is no unit is drawn in 3D: it tells no size, no body and no heading there', () => {
  const all = [...new Map(WITH_UNITS.flatMap(noUnits).map(one => [one.name, one])).values()]
  expect(all.map(({ name }) => name)).toEqual(expect.arrayContaining(['dispatch/calls', 'dispatch/clinic', 'dispatch/depot', 'dispatch/hospital', 'dispatch/objective', 'dispatch/triage-post', 'halden-emergency/medical']))
  const drawn = all.filter(({ visuals }) => { const { size, body, shows } = visuals?.['3d'] ?? {}; return size !== undefined || body !== undefined || ['size', 'length', 'body', 'heading'].some(what => Object.hasOwn((shows ?? {}) as object, what)) })
  expect(drawn.map(({ name }) => name)).toEqual([])
})
/** The two long exercises: the one session of each is run in two cases, cut at this second of it. */
const LONG = { 'halden-emergency': 600, 'ports-emergency': 1_200 }
test.each(WITH_UNITS.filter(name => !Object.hasOwn(LONG, name)))('%s runs: every moment comes, and each guide leads from its first step to its end', runsThrough, 30_000)
for (const [name, cut] of Object.entries(LONG)) {
  const { first, rest } = inTwoCases(name, cut)
  test(`${name} starts, and runs for its first ${cut / 60} minutes`, first, 30_000)
  test(`${name} runs on: every moment comes, and each guide leads from its first step to its end`, rest, 30_000)
}
