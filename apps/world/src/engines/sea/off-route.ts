// How far a vessel is off its route, for whoever steers it. No shore, depth or other vessel is known to the sea or to a helm: its route is
// the only water somebody chose for it, so the warning is about that and never says that a place is clear.
import { type LonLat, toLocal } from '@leitbild/sea'
import type { Data } from '@leitbild/scenario'

/** m: from here on the helm warns. Nearer than this a ferry of 143 m still swings back to its route in one turn. */
export const FAR = 300

const placeIn = (x: unknown): LonLat | undefined => {
  const { lon, lat } = (typeof x === 'object' && x !== null ? x : {}) as { readonly lon?: unknown; readonly lat?: unknown }
  return typeof lon === 'number' && typeof lat === 'number' ? { lon, lat } : undefined
}
/** m from a place to the nearest place on a route, as a vessel's parameter `route` says it. Undefined: one of them is not said. */
export const offRoute = (at: Data | undefined, route: Data | undefined): number | undefined => {
  const here = placeIn(at), said = (route as { readonly points?: unknown } | null | undefined)?.points
  const points = Array.isArray(said) ? said.flatMap(point => placeIn((point as { readonly at?: unknown } | null)?.at) ?? []) : []
  if (here === undefined || points.length < 2) return undefined
  // Seen from the vessel itself, which is at 0, 0.
  const from = points.map(point => toLocal(here, point))
  return Math.min(...from.slice(1).map((b, i) => {
    const a = from[i]!, e = b.east - a.east, n = b.north - a.north, long = e * e + n * n
    const along = long === 0 ? 0 : Math.max(0, Math.min(1, -(a.east * e + a.north * n) / long))
    return Math.hypot(a.east + along * e, a.north + along * n)
  }))
}
/** So far, as a person says it: "640 m", "1.4 km". */
const farInWords = (metres: number): string => (metres < 995 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1000).toFixed(1)} km`)
/** What the helm says where the vessel is far off its route. Undefined: it is near it, or nothing says where. */
export const warnedOf = (off: number | undefined): string | undefined =>
  off === undefined || off < FAR ? undefined : `It is ${farInWords(off)} off its route. The shore and shallow water may be near, and nothing here knows them: look at the map.`

/** Whether somebody may steer it, by what it does (`does`): at its berths it goes on by itself. Not said: nothing speaks against it. */
export const isSteerable = (does: Data | undefined): boolean => typeof does !== 'string' || ['sails', 'stopped', 'hand'].includes(does)
