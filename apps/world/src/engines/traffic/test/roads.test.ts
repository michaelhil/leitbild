// The roads of an edition of the map, as the engine reads them: by the list, square by square, and refused with the reason where something is missing.
import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { traffic } from '@leitbild/street'
import { Files } from '@leitbild/street/map'
import { netsHeld } from '../nets.ts'
import { areaOf, editionOf, roadsFor, squaresAbout } from '../roads.ts'

const folder = join(import.meta.dir, '../roads'), LIST = 'norway-small/edition.json'
/** A file beside the engine, whole or a part of it, as the session gives it. */
const onDisk = async (name: string, from?: number, to?: number): Promise<Uint8Array> => new Uint8Array(await Bun.file(join(folder, name)).slice(from, to).arrayBuffer())
const HALDEN = areaOf({ lon: 11.39, lat: 59.125, radius: 600 })
const text = (x: object): Uint8Array => new TextEncoder().encode(JSON.stringify(x))

test('the list says its files with their SHA-256, and each is as it says', async () => {
  const { files } = JSON.parse(new TextDecoder().decode(await onDisk(LIST))) as { readonly files: { readonly [name: string]: string } }
  expect(Object.keys(files)).toEqual(['25_131.facts'])
  for (const [name, checksum] of Object.entries(files)) expect(new Bun.CryptoHasher('sha256').update(await onDisk(`norway-small/${name}`)).digest('hex')).toBe(checksum)
})

test('the roads of an area are those of its squares, as the street package reads them', async () => {
  const { net: { roads }, letGo } = await roadsFor([LIST], HALDEN, onDisk), squares = new Files((file, from, to) => onDisk(`norway-small/${file}`, from, to))
  const about = squaresAbout(HALDEN.middle, HALDEN.radius + 300), parcels = await Promise.all(about.map(([i, j]) => squares.parcel(i, j)))
  expect(about.length).toBeGreaterThanOrEqual(4)
  expect(parcels.reduce((sum, { roads: of }) => sum + of.length, 0)).toBeGreaterThan(500)
  expect(roads.edges.length).toBeGreaterThan(200)
  letGo()
})

test('without a list, with a list of another form, with a file that is not there: refused, and why', async () => {
  expect(editionOf(['norway-small/roads.json'], onDisk)).rejects.toThrow('none of its files is the list')
  expect(editionOf(['e/edition.json'], async () => text({ form: 4, files: {} }))).rejects.toThrow('is of form 4')
  const gone = async (name: string): Promise<Uint8Array> => (name === LIST ? onDisk(name) : Promise.reject(new Error(`its definition names no file "${name}"`)))
  expect(roadsFor([LIST], HALDEN, gone)).rejects.toThrow('names no file "norway-small/25_131.facts"')
})

test('an area the edition has no roads in is refused, and a region the list does not say has none', async () => {
  expect(roadsFor([LIST], areaOf({ lon: 5, lat: 60, radius: 500 }), onDisk)).rejects.toThrow('has no road within 800 metres')
})

test('squares near a point further out are missing until they are taken, and taken again in their order they give the same roads', async () => {
  const known = await roadsFor([LIST], HALDEN, onDisk), far = [HALDEN.middle[0] + 2000, HALDEN.middle[1]] as const
  expect(known.missing([HALDEN.middle], 500)).toEqual([])
  const missing = known.missing([far, far], 500), before = known.net.roads.edges.length
  expect(missing.length).toBeGreaterThanOrEqual(1)
  expect(new Set(missing.map(String)).size).toBe(missing.length)
  const parcels = await known.take(missing)
  expect(parcels.reduce((sum, { roads }) => sum + roads.length, 0)).toBeGreaterThan(0)
  expect(known.net.roads.edges.length).toBe(before)   // the law takes them: `fill`
  expect(known.missing([far], 500)).toEqual([])
  expect(known.since).toEqual(missing)
  const again = await roadsFor([LIST], HALDEN, onDisk, known.since)
  expect(again.since).toEqual(missing)
  expect(again.net.roads.edges.length).toBeGreaterThan(before)
  expect(again.net.roads.fills.length).toBe(known.net.roads.fills.length + missing.length)
  expect(again.missing([far], 500)).toEqual([])
  known.letGo(); again.letGo()
  expect(netsHeld()).toBe(0)
})

test('two sessions of one area drive on one net; one that takes more roads has roads of its own from then on, and those of the other stay as they are', async () => {
  const [stays, leaves] = await Promise.all([roadsFor([LIST], HALDEN, onDisk), roadsFor([LIST], HALDEN, onDisk)])
  expect(leaves.net).toBe(stays.net); expect([netsHeld(), stays.isShared, leaves.isShared]).toEqual([1, true, true])
  const { net } = stays, { roads } = net, was = Bun.hash(JSON.stringify(roads.edges)), edges = roads.edges.length
  await leaves.makeOwn()
  // Not the lanes alone: a parcel is put into the roads, and those of the other must be another object.
  expect(leaves.isShared).toBe(false); expect(leaves.net.roads).not.toBe(roads); expect(leaves.net.lanes).not.toBe(net.lanes)
  const law = traffic({ roads: leaves.net.roads, net: leaves.net, own: true, seed: 'one', cars: 0 })
  for (const parcel of await leaves.take(leaves.missing([[HALDEN.middle[0] + 2000, HALDEN.middle[1]]], 500))) law.fill(parcel)
  expect(leaves.net.roads.edges.length).toBeGreaterThan(edges)
  expect(stays.net).toBe(net); expect([roads.edges.length, Bun.hash(JSON.stringify(roads.edges))]).toEqual([edges, was])
  // With the last session on it a net goes.
  leaves.letGo(); expect(netsHeld()).toBe(1)
  stays.letGo(); expect(netsHeld()).toBe(0)
})

test('two sessions on one net: a road that is closed in one is open in the other, which drives as if it were alone, and the net stays as it was', async () => {
  const [closes, other] = await Promise.all([roadsFor([LIST], HALDEN, onDisk), roadsFor([LIST], HALDEN, onDisk)])
  expect(other.net).toBe(closes.net)
  const { net } = closes, told = () => Bun.hash(JSON.stringify([net.roads.edges, net.lanes.pieces])), was = told()
  const begin = () => traffic({ roads: net.roads, net, seed: 'one', cars: 20 }), one = begin(), two = begin(), alone = begin()
  const drive = (law: typeof one): void => { for (let step = 0; step < 100; step += 1) law.step() }
  drive(one); drive(two); drive(alone)
  // The road that most of its cars have ahead of them: that it is closed is felt.
  const ahead = new Map<number, number>()
  for (const car of one.cars) for (const id of car.path.slice(1)) { const piece = one.lanes.pieces[id]!, road = one.roads.edges[piece.kind === 'lane' ? piece.edge : piece.to]!.piece; ahead.set(road, (ahead.get(road) ?? 0) + 1) }
  const road = [...ahead].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]![0]
  one.close(road)
  for (let i = 0; i < 6; i += 1) { drive(one); drive(two); drive(alone) }
  expect([one.closed.size, two.closed.size]).toEqual([1, 0])
  expect(two.kept()).toBe(alone.kept()); expect(one.kept()).not.toBe(alone.kept())
  expect(told()).toBe(was)
  closes.letGo(); other.letGo(); expect(netsHeld()).toBe(0)
})
