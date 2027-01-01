import { STANDS_BEFORE, type Network, type Place } from '../engine/network.ts'
import { RULES } from '../line/build.ts'
import type { TrainSettings } from '../model.ts'

/** m a train on its way begins at least before the signal of the next station. */
const ENDS_BEFORE = 200
/** Where a train on its way is when the scene begins: on the open line past a station, all of it. */
const onTheWay = (net: Network, id: string, s: Begins, { past: named, km }: NonNullable<TrainSettings['on-the-way']>): Place => {
  // Past a station where trains change ends the line goes on from the track they leave by.
  const past = net.line.tracks.filter(t => t.station === named).map(t => net.turnAt(t.id)?.station).find(other => other !== undefined) ?? named
  const { stations, tracks } = net.line, station = stations.find(x => x.id === past), down = s.direction === 'down', back = down ? 'up' : 'down'
  if (station === undefined) throw new Error(`${id}: the line has no station ${past}; it has ${stations.map(x => x.id).join(', ')}`)
  const open = tracks.find(t => {
    const met = t.station === undefined ? net.joinAt(t.id, back) : undefined
    return met !== undefined && ('on' in met ? net.track(met.on) : met.points).station === past
  })
  if (open === undefined) throw new Error(`${id}: the line does not go on past ${station.label} for a train that runs ${s.direction}`)
  const ahead = net.signalsOn(open.id, s.direction).at(-1)!, gone = (at: number): number => Math.abs(net.km({ track: open.id, at }) - station.km)
  const least = s.length + RULES.lead, first = down ? least : open.lengthM - least, last = down ? ahead.at - ENDS_BEFORE : ahead.at + ENDS_BEFORE
  if ((last - first) * (down ? 1 : -1) < 0) throw new Error(`${id}: the line past ${station.label} is too short for a train of ${s.length} m to begin on`)
  if (km === undefined) return { track: open.id, at: first }
  const at = first + (km - gone(first)) * 1_000 * (down ? 1 : -1)
  if (km < gone(first) || km > gone(last)) throw new Error(`${id}: between ${station.label} and ${ahead.label} a train of ${s.length} m can begin ${(Math.ceil(gone(first) * 10) / 10).toFixed(1)} to ${(Math.floor(gone(last) * 10) / 10).toFixed(1)} km past ${station.label}, not ${km}`)
  return { track: open.id, at }
}
type Begins = Pick<TrainSettings, 'from' | 'direction' | 'on-the-way' | 'length'>
export const beginsAt = (net: Network, id: string, s: Begins): Place => {
  const way = s['on-the-way']
  for (const { from } of net.line.turns ?? []) {
    const { station } = net.track(from), stands = net.standsAt(station!, from, 'down', s.length)!
    if (net.turned({ track: from, at: stands }, s.length) === undefined) throw new Error(`${id}: a train of ${s.length} m is too long to change ends at ${net.stop(station!).label}`)
  }
  if ((s.from === undefined) === (way === undefined)) throw new Error(`${id}: say where it begins, either from, a station track, or on-the-way, past a station`)
  if (way !== undefined) return onTheWay(net, id, s, way)
  const from = net.line.tracks.find(t => t.id === s.from && t.number !== undefined)
  if (from === undefined) throw new Error(`${id}: ${s.from} is no station track; a train begins standing on one of ${net.line.tracks.filter(t => t.number !== undefined).map(t => t.id).join(', ')}, or on its way with on-the-way`)
  const signal = net.signalsOn(from.id, s.direction).at(-1)
  if (signal === undefined || signal.kind !== 'exit') throw new Error(`${id}: there is no signal at the end of track ${from.id} for a train that runs ${s.direction}`)
  return { track: from.id, at: signal.at + (s.direction === 'down' ? -STANDS_BEFORE : STANDS_BEFORE) }
}
