// The roads of an area: read from a file the definition names, and settled by the street package as the law wants them. And the way
// between degrees and the metres of the grid the law counts in.
import { addRoads, fromUtm, network, type RoadLine, type Roads, settled, type Sign, toUtm, type XY } from '@leitbild/street'
import { ZONE } from '@leitbild/street/map'
import type { Data } from '@leitbild/scenario'

/** A file of roads: a square of the grid, `reach` metres from its middle to each side. Points are in tenths of a metre from the middle, east and north. */
type RoadsFile = {
  readonly from: string; readonly middle: XY; readonly reach: number
  readonly signs: readonly { readonly at: readonly number[]; readonly kind: string }[]
  readonly roads: readonly (Omit<RoadLine, 'line'> & { readonly line: readonly number[] })[]
}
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

const covers = ({ middle: [east, north], reach }: RoadsFile, { middle, radius }: Area): boolean => Math.max(Math.abs(middle[0] - east), Math.abs(middle[1] - north)) + radius <= reach
/** The roads of the first file that has the whole area. */
export const roadsFor = async (files: readonly string[], area: Area, read: (file: string) => Promise<Uint8Array>): Promise<Roads> => {
  for (const file of files) {
    const all = JSON.parse(new TextDecoder().decode(await read(file))) as RoadsFile
    if (!covers(all, area)) continue
    const [east, north] = all.middle
    // `settled` takes lines as they are drawn: southwards is more.
    const points = (line: readonly number[]): number[][] => Array.from({ length: line.length / 2 }, (_, k) => [east + line[k * 2]! / 10, -(north + line[k * 2 + 1]! / 10)])
    const signs: Sign[] = all.signs.map(({ at, kind }) => ({ p: points(at)[0]!, kind })), roads = network()
    addRoads(roads, settled(all.roads.map(road => ({ ...road, line: points(road.line) })), signs).parcel)
    return roads
  }
  throw new Error(`none of its files of roads has the whole area: ${files.join(', ')}`)
}
