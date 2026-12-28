// The track as a picture is told of it (the railway's own TrackView), a stretch at a time: a trip across the country is too long to
// tell at once. A stretch is so many tracks of the line, in the order a train runs over them, with the masts, boards, barriers, gaps,
// bridges, tunnels and platforms on them, and the name of the track the next stretch begins with.
import type { Data } from '@leitbild/scenario'
import { norway } from '../../plugins/railway/engine/country.ts'
import type { Network } from '../../plugins/railway/engine/network.ts'
import type { Shape } from '../../plugins/railway/line/shape.ts'
import { trackView, type TrackView } from '../../plugins/railway/run/sight.ts'
import { toldTracks } from '../../plugins/railway/run/told-tracks.ts'

/** m of track a stretch has at least, where the line has as much; so many tracks behind where a train is go with its first one. */
const STRETCH_M = 50_000, BEHIND = 2
type Whole = { readonly view: TrackView; readonly order: readonly string[]; readonly floorOn: ReadonlyMap<string, string> }
const known = new WeakMap<Network, Whole>()
const wholeOf = (net: Network, shape: Shape): Whole => {
  const had = known.get(net)
  if (had !== undefined) return had
  const view = trackView(net, shape, norway), order = Object.keys(view.tracks), floorOn = new Map<string, string>()
  // A platform goes with the track it lies nearest to.
  for (const { id, at: [lon, lat] } of view.floors) {
    let best = Infinity, on = order[0]!
    for (const track of order) { const { at } = view.tracks[track]!; for (let k = 0; k < at.length; k += 3) { const far = Math.hypot((at[k]! - lon!) * 0.5, at[k + 1]! - lat!); if (far < best) best = far, on = track } }
    floorOn.set(id, on)
  }
  const whole = { view, order, floorOn }
  known.set(net, whole)
  return whole
}

export type Ahead = { readonly from: string | undefined; readonly on: { readonly track: string; readonly at: number }; readonly direction: 'down' | 'up' }
/** A stretch from the track `from`, or from a little behind where the train is. Undefined: the line has no such track. */
export const trackAhead = (net: Network, shape: Shape, { from, on, direction }: Ahead): Data | undefined => {
  const { view, order, floorOn } = wholeOf(net, shape), step = direction === 'down' ? 1 : -1
  const first = from === undefined ? Math.max(0, Math.min(order.length - 1, order.indexOf(toldTracks(net).place(on.track, on.at).track) - step * BEHIND)) : order.indexOf(from)
  if (first < 0) return undefined
  const told = new Set<string>()
  let long = 0, k = first
  for (; k >= 0 && k < order.length && (told.size === 0 || long < STRETCH_M); k += step) told.add(order[k]!), long += view.tracks[order[k]!]!.long
  const has = <T extends { readonly track: string }>(all: readonly T[]): T[] => all.filter(({ track }) => told.has(track))
  return {
    tracks: Object.fromEntries([...told].map(track => [track, view.tracks[track]!])), spans: view.spans.filter(([track]) => told.has(track)),
    masts: has(view.masts), signs: has(view.signs), gates: has(view.gates), gaps: view.gaps.filter(([track]) => told.has(track)),
    floors: view.floors.filter(({ id }) => told.has(floorOn.get(id)!)), next: order[k] ?? null,
  } as unknown as Data
}
