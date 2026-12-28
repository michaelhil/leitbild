// The roads of an area: read from an edition of the map, the one a view draws, square by square as the street package reads it. And the way
// between degrees and the metres of the grid the law counts in.
//
// An edition is a folder of files and a list of them, `edition.json`, which says each file's name and SHA-256. A region of 50 by 50 km is one file,
// `<name>.facts`; its first bytes say where each square of one kilometre begins. The engine reads the list and, of the files, only the squares it
// wants: no more than those near its area and its vehicles.
import { addRoads, fromUtm, network, type Roads, toUtm, type XY } from '@leitbild/street'
import { Files, FORM, SQUARE, ZONE } from '@leitbild/street/map'
import type { Data } from '@leitbild/scenario'

/** What the engine reads of an edition's list. */
type Edition = { readonly form: number; readonly files: { readonly [name: string]: string } }
export type Area = { readonly middle: XY; readonly radius: number }
/** A point on the earth as the law takes it. Undefined: that is no such point. */
export const pointOf = (x: Data | undefined): XY | undefined => {
  const { lon, lat } = (typeof x === 'object' && x !== null ? x : {}) as { readonly lon?: unknown; readonly lat?: unknown }
  return typeof lon === 'number' && typeof lat === 'number' ? toUtm(lon, lat, ZONE) : undefined
}
export const areaOf = (x: Data | undefined): Area => {
  const middle = pointOf(x), radius = (x as { readonly radius?: unknown } | undefined)?.radius
  if (middle === undefined || typeof radius !== 'number' || !(radius > 0)) throw new Error('its area says no "lon", "lat" and "radius"')
  return { middle, radius }
}
/** Which way true north lies on the grid at a point, in radians from east. */
export const northAt = ([east, north]: XY): number => {
  const [lon, lat] = fromUtm(east, north, ZONE), up = toUtm(lon, lat + 0.001, ZONE)
  return Math.atan2(up[1] - north, up[0] - east)
}
/** Where a vehicle is and points, as variables: `turn` counts to the left from north, a heading to the right. */
export const placeOf = (east: number, north: number, yaw: number, up: number): { readonly at: { readonly lon: number; readonly lat: number; readonly turn: number }; readonly heading: number } => {
  const [lon, lat] = fromUtm(east, north, ZONE), heading = (Math.round((up - yaw) * 1800 / Math.PI) / 10 % 360 + 360) % 360
  return { at: { lon: +lon.toFixed(7), lat: +lat.toFixed(7), turn: +((360 - heading) % 360).toFixed(1) }, heading: +heading.toFixed(1) }
}

/** m: so much further than its area the engine takes roads, so that a road at the edge knows all that meets at its far end. */
const ROUND = 300
/** A file of an engine, whole or a part of it: bytes from `from` up to, not including, `to`. */
export type ReadFile = (name: string, from?: number, to?: number) => Promise<Uint8Array>
/** The squares of an edition's roads. `files`: the names the engine's definition gives it; one of them is the edition's list, and the files the list
 *  says are read by its folder and their name. Of a region's file only the bytes of a square are read. */
export const editionOf = async (files: readonly string[], read: ReadFile): Promise<{ readonly squares: Files; readonly folder: string }> => {
  const list = files.find(name => name === 'edition.json' || name.endsWith('/edition.json'))
  if (list === undefined) throw new Error(`none of its files is the list of an edition of the map ("edition.json"): ${files.join(', ')}`)
  const folder = list.slice(0, -'edition.json'.length), { form, files: listed } = JSON.parse(new TextDecoder().decode(await read(list))) as Edition
  if (form !== FORM) throw new Error(`its edition of the map is of form ${form}, and this engine reads form ${FORM}`)
  // A region the list does not say has no squares: open sea, another country. A file the list says and that is not there fails, and so refuses.
  return { folder, squares: new Files(async (file, from, to) => (listed[file] === undefined ? undefined : read(folder + file, from, to))) }
}
/** The squares that lie within so many metres of a point, by their kilometres east and north. */
export const squaresAbout = ([east, north]: XY, reach: number): (readonly [number, number])[] => {
  const all: (readonly [number, number])[] = []
  for (let j = Math.floor((north - reach) / SQUARE); j <= Math.floor((north + reach) / SQUARE); j++) for (let i = Math.floor((east - reach) / SQUARE); i <= Math.floor((east + reach) / SQUARE); i++) all.push([i, j])
  return all
}
/** The roads of an area and a little round it, of the edition among its files. */
export const roadsFor = async (files: readonly string[], area: Area, read: ReadFile): Promise<Roads> => {
  const { squares, folder } = await editionOf(files, read), roads = network(), about = squaresAbout(area.middle, area.radius + ROUND)
  const parcels = await Promise.all(about.map(([i, j]) => squares.parcel(i, j)))
  for (const parcel of parcels) addRoads(roads, parcel)
  if (parcels.every(({ roads: of }) => of.length === 0)) throw new Error(`the edition of the map in "${folder}" has no road within ${area.radius + ROUND} metres of the middle of its area`)
  return roads
}
