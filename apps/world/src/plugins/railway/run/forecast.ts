import type { TrainState } from '../engine/railway.ts'
import type { Network } from '../engine/network.ts'
import type { TrainSettings } from '../model.ts'
import type { Known } from './views.ts'

/** When a train is expected at the stations before it, reckoned from what the dispatcher knows: the section it is in, since when, and what was said about when it is ready. */
export interface Forecast { readonly station: string; readonly dueMs: number | null; readonly expectedMs: number }

/** m/s² a train gains and loses, taken together, for a start from standing. */
const PICKS_UP = 0.45
/** ms such a start costs. */
const STARTS_MS = (100 / 3.6 / PICKS_UP / 2) * 1_000
/** A train runs a little under the speed the line allows. */
const KEEPS = 0.95

/** ms from one kilometre of the line to another at the speed of the straight way. */
const runs = (net: Network, fromKm: number, toKm: number): number => {
  const [low, high] = [Math.min(fromKm, toKm), Math.max(fromKm, toKm)]
  let ms = 0
  for (const t of net.line.tracks) {
    // One track of each station stands for the straight way through it.
    if (t.station !== undefined && (t.number === undefined || net.line.tracks.find(o => o.station === t.station && o.number !== undefined)!.id !== t.id)) continue
    t.speeds.forEach(([from, kmh], n) => {
      const a = Math.max(low, t.km + from / 1_000), b = Math.min(high, t.km + (t.speeds[n + 1]?.[0] ?? t.lengthM) / 1_000)
      if (b > a) ms += (b - a) / (kmh * KEEPS) * 3_600_000
    })
  }
  return ms
}

export const forecast = (known: Known, x: TrainState, settings: TrainSettings): Forecast[] => {
  const { net } = known.railway, sign = x.direction === 'down' ? 1 : -1, now = known.railway.state.t
  const start = net.km(x.comes), entered = known.entered[x.id], begun = x.motion.run > 0
  const section = entered === undefined ? undefined : net.section(entered.section), part = section?.parts[0]
  // It is somewhere in its section: no nearer to the next than its time in it allows.
  const ends = section === undefined ? [start] : section.parts.flatMap(p => [net.km({ track: p.track, at: p.from }), net.km({ track: p.track, at: p.to })])
  const came = part === undefined || !begun ? start : sign > 0 ? Math.min(...ends) : Math.max(...ends), leaves = sign > 0 ? Math.max(...ends) : Math.min(...ends)
  const since = !begun ? Math.max(now, x.comesAt, known.estimates[x.id] ?? 0) : entered?.at ?? now
  const loses = begun && entered !== undefined && section?.kind !== 'track' ? 0 : settings['top-speed'] === 0 ? 0 : STARTS_MS
  /** What the stops before a station cost: standing there, and braking and starting. */
  const stopping = (km: number): number => (x.calls ?? []).reduce((sum, call) => { const at = net.stop(call.station).km; return (km - at) * sign > 0.05 && call.standsMs !== null ? sum + call.standsMs + STARTS_MS : sum }, 0)
  /** What changing ends on the way there costs. */
  const turning = (km: number): number => (net.line.turns ?? []).reduce((sum, { to }) => { const at = net.track(to).km; return (km - at) * sign > 0 && (at - came) * sign > 0 ? sum + known.railway.turnsMs(x.id) + STARTS_MS : sum }, 0)
  return net.line.stations.filter(s => (s.km - came) * sign > 0.05 && (begun || s.km !== start)).sort((a, b) => (a.km - b.km) * sign).map(s => {
    const expected = since + loses + runs(net, came, s.km) + stopping(s.km) + turning(s.km), least = now + (section === undefined ? 0 : runs(net, leaves, s.km) * ((s.km - leaves) * sign > 0 ? 1 : 0))
    const due = settings.timetable.find(stop => stop.station === s.id)?.at
    return { station: s.id, dueMs: due === undefined ? null : due * 1_000, expectedMs: Math.round(Math.max(expected, least)) }
  })
}
