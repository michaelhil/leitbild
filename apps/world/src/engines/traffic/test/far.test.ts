// A vehicle beyond the area: the engine takes the roads of the squares near it as it comes there, and goes on from what was kept on the same roads.
// The traffic's own cars stay in the area: beyond it a vehicle meets only what else was put there.
import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { checkEngine, type Use } from '@leitbild/scenario'
import { fromUtm } from '@leitbild/street'
import { Files, ZONE } from '@leitbild/street/map'
import { areaOf, squaresAbout } from '../roads.ts'
import { AREA, code, definitions, files, metres, scenario, start, VAN, written } from './definitions.ts'

const folder = join(import.meta.dir, '../roads/norway-small')
const squares = new Files(async (file, from, to) => new Uint8Array(await Bun.file(join(folder, file)).slice(from, to).arrayBuffer()))
const middle = areaOf(AREA).middle, there = [Math.floor((middle[0] + 2000) / 1000), Math.floor(middle[1] / 1000)] as const
/** A place on a street two kilometres east of the middle of the area, in a square the engine does not read when it starts. */
const street = (await squares.parcel(...there)).roads.find(({ kind, line }) => /^(residential|tertiary|secondary|unclassified)/.test(kind) && Math.floor(line[0]![0] / 1000) === there[0] && Math.floor(line[0]![1] / 1000) === there[1])!
const [lon, lat] = fromUtm(street.line[0]![0], street.line[0]![1], ZONE)
const FAR: Use = { of: 'traffic/vehicle', at: { lon, lat, turn: 0 } }
const both = () => definitions(scenario({ van: VAN, far: FAR }))

test('the place lies in none of the squares of the area', () => {
  expect(squaresAbout(middle, AREA.radius + 300).map(String)).not.toContain(String(there))
})

test('a vehicle put beyond the area is on a road there, and tells which', async () => {
  const { session, variables, faults } = await start(both())
  await session.pass(3)
  const far = await variables('/traffic/far')
  expect(far).toMatchObject({ on: expect.stringMatching(/^\d+:\d+$/), along: expect.any(Number) })
  expect(['drives', 'stands']).toContain(far.does as string)
  expect(metres(far.at, { lon, lat })).toBeLessThan(200)
  expect(await faults()).toBeUndefined()
}, 60_000)

test('driving on beyond the area it takes the roads of more squares as it comes near them, and stays on a road', async () => {
  const parts: string[] = []
  const counted: typeof files = (named, part) => { if (part?.from !== undefined) parts.push(`${part.listed} ${part.from}`); return files(named, part) }
  const { session, variables } = await start(both(), undefined, counted)
  await session.pass(1)
  const first = new Set(parts).size, began = (await variables('/traffic/far')).at
  // By itself it goes by its own ways: after some minutes it has come near squares it did not know.
  await session.pass(400)
  const far = await variables('/traffic/far')
  expect(new Set(parts).size).toBeGreaterThan(first)
  expect(parts.length).toBe(new Set(parts).size)   // no square is read twice
  expect(far).toMatchObject({ does: 'drives', on: expect.stringMatching(/^\d+:\d+$/) })
  expect(metres(far.at, began)).toBeGreaterThan(50)
}, 120_000)

test('steered beyond the area it goes by the roads there', async () => {
  const { session, variables } = await start(both())
  await session.pass(1)
  await session.request('person two', { component: '/traffic/far/cab', action: 'take' })
  expect(await session.request('person two', { from: '/traffic/far/cab', component: '/traffic/far', action: 'steer', with: { wheel: 0, go: 0.6 } })).toMatchObject({ done: true })
  const began = (await variables('/traffic/far')).at
  // Whoever steers goes on looking, and is not let go.
  for (let n = 0; n < 4; n++) { await session.look('person two', { from: '/traffic/far/cab', component: '/traffic/far' }); await session.pass(5) }
  const far = await variables('/traffic/far')
  expect(far).toMatchObject({ does: 'steered', on: expect.stringMatching(/^\d+:\d+$/) })
  expect(metres(far.at, began)).toBeGreaterThan(30)
}, 120_000)

test('kept with roads taken since the start and on its way, and started from what was kept, it equals a run never kept', async () => {
  expect(await checkEngine({ definitions: both(), code, files, scenario: 'halden roads', 'kept at': 380, further: 60 })).toEqual([])
}, 120_000)

test('a scenario says the body of a vehicle as a parameter, which its picture follows; a vehicle with a body drives and is steered as any', async () => {
  const vehicle = written.find(one => one.name === 'traffic/vehicle') as { readonly parameters: { readonly body: object }; readonly visuals: { readonly '3d': { readonly shows: { readonly body: string } } } }
  expect(vehicle.visuals['3d'].shows.body).toBe('body'); expect(vehicle.parameters.body).toMatchObject({ sort: 'text' })
  const truck: Use = { of: 'traffic/vehicle', at: { lon: 11.388, lat: 59.1235, turn: 0 }, parameters: { label: 'Tipper truck', length: 8.71, body: 'machine/tipper-truck' } }
  const { answer, session, variables, look } = await start(definitions(scenario({ van: VAN, truck })))
  expect(answer).not.toHaveProperty('faults')
  await session.pass(5)
  expect((await look('/traffic/truck'))!.parameters).toMatchObject({ body: 'machine/tipper-truck', length: 8.71 })
  expect((await look('/traffic/van'))!.parameters).not.toHaveProperty('body')
  expect(await variables('/traffic/truck')).toMatchObject({ does: 'drives', on: expect.stringMatching(/^\d+:\d+$/) })
  await session.request('person two', { component: '/traffic/truck/cab', action: 'take' })
  expect(await session.request('person two', { from: '/traffic/truck/cab', component: '/traffic/truck', action: 'steer', with: { wheel: 0, go: 0.4 } })).toMatchObject({ done: true })
  await session.pass(2)
  expect(await variables('/traffic/truck')).toMatchObject({ does: 'steered' })
}, 60_000)
