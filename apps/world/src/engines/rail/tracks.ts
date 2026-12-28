// How the tracks of a line lie on the earth, for a map: each track as a line, and each station as a point with its name. A point is
// left out where the line passes it by less than a few metres, so that a trip across the country stays small.
import type { Data } from '@leitbild/scenario'
import type { Network } from '../../plugins/railway/engine/network.ts'
import { lonLatAt } from '../../plugins/railway/line/places.ts'
import { rounded } from './built.ts'

/** m a point may lie beside the line that is drawn without it. */
const WITHIN = 4
type Place = readonly [lon: number, lat: number, ...unknown[]]
/** The points of a line that say how it bends: the first, the last, and whichever lies farthest beside the line between two that stay. */
const thinned = (all: readonly Place[]): Place[] => {
  const stays = new Uint8Array(all.length), wide = Math.cos(all[0]![1] * Math.PI / 180) * 111_195
  const beside = ([lon, lat]: Place, [fromLon, fromLat]: Place, [toLon, toLat]: Place): number => {
    const x = (toLon - fromLon) * wide, y = (toLat - fromLat) * 111_195, px = (lon - fromLon) * wide, py = (lat - fromLat) * 111_195, long = x * x + y * y
    const along = long === 0 ? 0 : Math.max(0, Math.min(1, (px * x + py * y) / long))
    return Math.hypot(px - along * x, py - along * y)
  }
  const open: [number, number][] = [[0, all.length - 1]]
  stays[0] = stays[all.length - 1] = 1
  while (open.length > 0) {
    const [from, to] = open.pop()!
    let far = 0, at = -1
    for (let k = from + 1; k < to; k++) { const is = beside(all[k]!, all[from]!, all[to]!); if (is > far) far = is, at = k }
    if (far > WITHIN) { stays[at] = 1; open.push([from, at], [at, to]) }
  }
  return all.filter((_, k) => stays[k] === 1)
}
const at = ([lon, lat]: Place): { readonly lon: number; readonly lat: number } => ({ lon: rounded(lon, 6), lat: rounded(lat, 6) })

/** The tracks under "lines", each with its "points", and a line of one point with its "name" for each station: as a map draws a line. */
export const tracksOn = (net: Network): Data => ({ lines: [
  ...net.line.tracks.map(({ shape }) => ({ points: thinned(shape).map(place => ({ at: at(place) })) })),
  ...net.line.stations.flatMap(({ id, label }) => {
    const track = net.line.tracks.find(one => one.station === id && one.number !== undefined)
    return track === undefined ? [] : [{ points: [{ at: at(lonLatAt(net, { track: track.id, at: track.lengthM / 2 })), name: label }] }]
  }),
] })
