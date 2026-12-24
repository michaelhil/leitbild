import type { Country } from '../engine/country.ts'
import type { Route } from '../engine/network.ts'
import type { Railway, TrainState } from '../engine/railway.ts'
import type { Forecast } from './forecast.ts'

/**
 * The automatic dispatcher: it works while nobody has the dispatcher's seat, and gives only orders a person could give. A
 * train gets its next route in time not to brake for a signal. No train is let out onto a single track unless every train
 * can still reach its last station afterwards, each past the others, so that trains never end up facing each other. What
 * the interlocking refuses is asked for again a second later.
 */
export interface Directs {
  readonly railway: Railway
  readonly country: Country
  /** The stations of a train's timetable, with the ms of the run at which it is due there; the last one is where its run ends. */
  readonly due: (train: string) => ReadonlyMap<string, number | undefined>
  /** When a train is expected at the stations before it, as the dispatcher reckons. */
  readonly expected: (train: string) => ReadonlyArray<Forecast>
  /** When a train that stands was said to be ready, or is planned to be; ms of the run. */
  readonly readyAt: (train: string) => number
  /** Somebody or something is at its controls. */
  readonly driven: (train: string) => boolean
  /** Asks for a route; whether it was given. */
  readonly set: (route: string) => boolean
  readonly takeBack: (route: string) => void
  /** Trains that did not go when their signal was clear and others waited: they come last until they move. */
  readonly missed: Set<string>
}

/** ms a train may stand before a clear signal while another waits for the same track. */
const SLEEPS_MS = 120_000
/** s added to what points and barriers need, so that the lamps have changed before a driver can see them. */
const SPARE_S = 10
/** States looked at before a question is given up as too large; the train then waits. */
const MOST = 20_000

/** Where a train is among the stations: an even number is a station, 0, 2, 4 …, an odd one the single track between two. */
type Spot = number
interface Runs { readonly at: Spot; readonly way: 1 | -1; readonly goal: Spot }

/** Whether all these trains can get to their last stations: at most one on each single track, and no more in a station than it has tracks. */
export const canAllArrive = (trains: ReadonlyArray<Runs>, tracks: ReadonlyArray<number>): boolean => {
  const seen = new Set<string>(), open: Spot[][] = [trains.map(x => x.at)]
  while (open.length > 0) {
    const now = open.pop()!, key = now.join()
    if (seen.has(key)) continue
    if (seen.size >= MOST) return false
    seen.add(key)
    if (now.every((at, k) => at === trains[k]!.goal)) return true
    now.forEach((at, k) => {
      const { way, goal } = trains[k]!, to = at + way
      if (at === goal) return
      const there = now.filter(other => other === to).length
      if (there < (to % 2 === 0 ? tracks[to / 2]! : 1)) open.push(now.map((old, n) => n === k ? to : old))
    })
  }
  return false
}

interface Wish { readonly x: TrainState; readonly routes: ReadonlyArray<Route>; readonly to: Spot; readonly from: Spot }

export const direct = (p: Directs): void => {
  const { railway: r, country } = p, { net, state } = r, t = state.t
  const stations = [...net.line.stations].sort((a, b) => a.km - b.km), spotOf = (station: string): Spot => stations.findIndex(s => s.id === station) * 2
  const tracks = stations.map(s => net.line.tracks.filter(o => o.station === s.id && o.number !== undefined).length)
  const lead = country.pointsS + country.crossingClosesS + SPARE_S
  const wayOf = (x: TrainState): 1 | -1 => x.direction === 'down' ? 1 : -1
  const routeAt = (signal: string) => { const set = r.interlocking.routeFrom(signal); return set?.state === 'leaving' ? undefined : set }

  const places = new Map<string, Runs>(), wishes: Wish[] = []
  for (const x of Object.values(state.trains)) {
    if (x.stands !== 'coming' && x.stands !== 'here') continue
    if (x.motion.speed > 0) p.missed.delete(x.id)
    const way = wayOf(x), begins = net.track(x.comes.track).station
    if (x.stuck !== undefined) continue
    const signals = x.stop.past === undefined ? r.ahead(x.id, 60_000).signals : [{ signal: net.signal(x.stop.past), metres: 0 }], next = signals[0]
    // Before it comes, a train keeps its track at its first station.
    const near = x.stands === 'coming' ? begins === undefined ? undefined : spotOf(begins) : next === undefined ? undefined : spotOf(next.signal.station)
    if (near === undefined) continue
    // A run that ends at a halt needs its way free as far as the station past it.
    const past = (stop: string): Spot => { const { km } = net.stop(stop), spot = spotOf(stop); if (spot >= 0) return spot; const before = stations.filter(s => s.km < km).length; return Math.max(0, Math.min(stations.length - 1, way > 0 ? before : before - 1)) * 2 }
    const due = [...p.due(x.id).keys()].map(past), last = due.length === 0 ? way > 0 ? (stations.length - 1) * 2 : 0 : way > 0 ? Math.max(...due) : Math.min(...due)
    const inside = x.stands === 'coming' || next!.signal.kind !== 'entry', let_ = x.stands === 'here' && routeAt(next!.signal.id) !== undefined
    // A route that is set counts as run: its track is kept for this train.
    const at = inside ? let_ ? near + way : near : let_ ? near : near - way, goal = (last - at) * way >= 0 ? last : at % 2 === 0 ? at : at + way
    places.set(x.id, { at, way, goal })
    if (x.stands === 'coming' || at === goal) continue
    const stands = x.motion.speed === 0, ready = p.driven(x.id) && !x.held && (!stands || !inside || x.driver === 'hand' || p.readyAt(x.id) <= t + lead * 1_000)
    if (!ready) continue
    // The next signal; or, where that one is set already, the one after it, whose distant signal a driver may see sooner.
    const wanted = let_ ? signals[1] : next!
    if (wanted === undefined || wanted.signal.kind === 'end' || routeAt(wanted.signal.id) !== undefined) continue
    // A short stop has its way out from the start; while a train stands longer, others may have the track.
    const call = x.calls?.[0]
    if (call?.standsMs != null && call.standsMs > SLEEPS_MS / 2 && wanted.signal.kind === 'exit' && wanted.signal.station === call.station && (x.leavesAt === undefined || x.leavesAt > t + lead * 1_000)) continue
    const { distant } = wanted.signal, seenAt = distant === undefined ? wanted.metres : 'mast' in distant ? signals.find(s => s.signal.id === distant.mast)?.metres ?? 0 : wanted.metres - (net.warnsAt(wanted.signal.id) ?? country.distantM)
    const fast = Math.max(x.motion.speed, r.limit(x.id) / 3.6)
    if (seenAt - country.sightM > fast * lead) continue
    const from = let_ ? spotOf(wanted.signal.station) - (wanted.signal.kind === 'entry' ? way : 0) : at
    if (from !== at) continue
    wishes.push({ x, from, to: from + way, routes: net.routes.filter(route => route.from.id === wanted.signal.id).sort((a, b) => Number(a.diverging) - Number(b.diverging)) })
  }

  const ids = [...places.keys()]
  const works = (moved?: string, to?: Spot): boolean => canAllArrive(ids.map(id => id === moved ? { ...places.get(id)!, at: to! } : places.get(id)!), tracks)
  const dueAt = (x: string, spot: Spot): number | undefined => { const s = stations[spot / 2]; return s === undefined ? undefined : p.due(x).get(s.id) }
  const arrives = (x: string, spot: Spot): number | undefined => p.expected(x).find(f => f.station === stations[spot / 2]?.id)?.expectedMs

  /** Another train is due on this single track first, comes the other way, and will be there before this one is through. */
  const waitsFor = (w: Wish): boolean => {
    if (w.to % 2 === 0) return false
    const way = wayOf(w.x), far = w.to + way, mine = dueAt(w.x.id, w.from), through = arrives(w.x.id, far)
    if (mine === undefined || through === undefined) return false
    return ids.some(id => {
      const o = places.get(id)!, other = state.trains[id]!
      if (o.way === way || p.missed.has(id) || (far - o.at) * o.way < 0 || (o.goal - w.to) * o.way < 0) return false
      const its = dueAt(id, far)
      if (its === undefined || its >= mine) return false
      // One that stands without a word of when it goes is not waited for.
      if (other.motion.speed === 0 && (other.driver === 'hand' || other.held || p.readyAt(id) <= t)) return false
      const comes = o.at === far ? t : arrives(id, far)
      return comes !== undefined && comes <= through && works(id, w.to)
    })
  }

  // By the timetable; whoever let a clear signal go by comes last.
  const order = (w: Wish): number => (p.missed.has(w.x.id) ? 1e12 : 0) + (dueAt(w.x.id, w.from % 2 === 0 ? w.from : w.to) ?? 0)
  const waiting: Wish[] = []
  for (const w of wishes.sort((a, b) => order(a) - order(b) || (a.x.id < b.x.id ? -1 : 1))) {
    // Where a person has left things so that not all can arrive, whatever can still move does.
    if ((works(w.x.id, w.to) || !works()) && !waitsFor(w) && w.routes.some(route => p.set(route.id))) places.set(w.x.id, { ...places.get(w.x.id)!, at: w.to })
    else waiting.push(w)
  }

  // A train that stands before a clear signal keeps the track from the others only so long.
  for (const set of Object.values(state.interlocking.routes)) {
    const route = net.route(set.id), since = state.interlocking.holds[route.sections[0]!]?.since
    if (set.state !== 'set' || route.from.kind !== 'exit' || since === undefined || t - since < SLEEPS_MS) continue
    const sleeper = Object.values(state.trains).find(x => x.stands === 'here' && x.motion.speed === 0 && r.ahead(x.id, 60_000).signals[0]?.signal.id === route.from.id)
    if (sleeper === undefined) continue
    const kept = spotOf(route.from.station) + wayOf(sleeper)
    if (waiting.some(w => w.x.id !== sleeper.id && w.to === kept)) { p.missed.add(sleeper.id); p.takeBack(set.id) }
  }
}
