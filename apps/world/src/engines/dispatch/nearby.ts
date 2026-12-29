// The vehicles of the traffic near a unit that its crew steers, so that they see them. The scenario says which component they are in. They are
// read and not touched: none of them sees the unit. Which are near is looked for once a second, and only those are read at each step.
import { type Data, metresOfLat, metresOfLon, type Read } from '@leitbild/scenario'
import type { GeoJsonPoint } from '../../core/model/index.ts'
import { pointOf } from './setup.ts'

/** m: a vehicle this near is seen, and so many at the most, the nearest. */
const REACH = 250, MOST = 12
/** s: so long those that were found are read, and no others looked for. */
const LOOKS_AGAIN = 1

export type Nearby = (read: Read, unit: string, point: GeoJsonPoint, time: number) => Data
export const createNearby = (): Nearby => {
  const found = new Map<string, { readonly at: number; readonly names: readonly string[] }>()
  const metres = (a: GeoJsonPoint, b: GeoJsonPoint): number => { const [lon, lat] = a.coordinates, [lon2, lat2] = b.coordinates; return Math.hypot((lon2 - lon) * metresOfLon(lat), (lat2 - lat) * metresOfLat(lat)) }
  return (read, unit, point, time) => {
    const traffic = read.component(read.engine)!.parameters.traffic
    if (typeof traffic !== 'string') return null
    const was = found.get(unit), isFresh = was !== undefined && time >= was.at && time - was.at < LOOKS_AGAIN
    const near = (isFresh ? was.names : read.component(traffic)?.contains ?? []).flatMap(name => {
      const vehicle = read.component(name)?.variables, at = pointOf(vehicle?.at), far = at === undefined ? Infinity : metres(point, at)
      return vehicle === undefined || (!isFresh && far > REACH) || far === Infinity ? [] : [{ name, vehicle, far }]
    }).sort((a, b) => a.far - b.far).slice(0, MOST)
    if (!isFresh) found.set(unit, { at: time, names: near.map(({ name }) => name) })
    return { list: near.map(({ name, vehicle: { at, speed, on, along, lamps } }) => ({ name, at: at!, speed: speed ?? 0, on: on ?? null, along: along ?? null, lamps: lamps ?? [] })) }
  }
}
