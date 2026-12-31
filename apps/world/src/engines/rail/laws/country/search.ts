import { LIMITS, type CountryNetwork, type PieceEnd, type Spot } from './network.ts'

/**
 * The rule by which a train's way is chosen: the quickest by the map's speeds, a siding costing three times its time and
 * the left one of two tracks four times (both from the count over the whole country, 24 December 2026).
 */
export const RULE = {
  /** km/h where the map has no speed. */
  unknownKmh: 50,
  /** m without a speed over which the one that is known before and after, if it is the same, is taken to hold as well. */
  sameSpeedM: 2_000,
  siding: 3, wrongSide: 4,
  /** A track that no passenger train is known to use, where the way for passengers is asked for. */
  noPassengers: 3,
  /** s, a train that turns round at a station: the driver walks to the other end. decided */
  turnS: 600,
  /** s that a way over tracks for passengers may take longer, turns and all, and still come before one over a link for freight trains. decided */
  passengersFirstS: 1_800,
  /** m without a known passenger train from which on it is such a link; shorter, it is a gap in what the map tells. decided */
  linkM: 1_000,
  /** s, for changing track at a crossing of which the map does not say whether that can be done. decided */
  unsureS: 30,
} as const

/** Part of a piece that a train runs over: `from` and `to` in metres from the piece's `a` end, the way it runs. */
export interface Leg { readonly piece: number; readonly back: boolean; readonly from: number; readonly to: number; /** The train turned round before it. */ readonly turned: boolean }
/** `passengers`: only over tracks passenger trains are known on, rather over those, or over any. `turns`: whether it may turn round at a station. */
export interface Search { readonly passengers: 'only' | 'rather' | 'any'; readonly turns: boolean }
export interface Found { readonly legs: ReadonlyArray<Leg>; readonly cost: number }

export const speedOn = (net: CountryNetwork, piece: number, back: boolean): number | undefined => {
  const { way } = net.pieces[piece]!
  return (back ? way.speedBackward : way.speedForward) ?? way.speed
}
const SIDINGS: ReadonlyArray<string | undefined> = ['siding', 'yard', 'spur']
export const isSiding = (net: CountryNetwork, piece: number): boolean => SIDINGS.includes(net.pieces[piece]!.way.service)
const FREIGHT: ReadonlyArray<string | undefined> = ['freight', 'industrial', 'military']
/** `freight`: the map says so. `unknown`: it knows passenger trains elsewhere and none here. */
export const passengersOn = (net: CountryNetwork, piece: number): 'yes' | 'freight' | 'unknown' => {
  const { way } = net.pieces[piece]!
  if (way.passenger === true) return 'yes'
  if (FREIGHT.includes(way.use) || way.traffic === 'freight') return 'freight'
  return net.knowsPassengers && !net.passengers(piece) ? 'unknown' : 'yes'
}

/** Whether a train that comes out of `from` can go on into `to`; `unsure`: the map does not say whether tracks that cross here are joined. */
export const leads = (net: CountryNetwork, joint: number, from: PieceEnd, to: PieceEnd): 'yes' | 'no' | 'unsure' => {
  if (from[0] === to[0] && from[1] === to[1]) return 'no'
  if (net.pieces[from[0]]!.way.kind !== net.pieces[to[0]]!.way.kind) return 'no'
  const { ends, row } = net.joints[joint]!, bend = net.bend(from, to)
  if (bend > LIMITS.bend) return 'no'
  if (ends.length < 4) return 'yes'
  const straightest = (one: PieceEnd, other: PieceEnd): boolean => ends.every(end => end === other || end === one || (end[0] === one[0] && end[1] === one[1]) || (end[0] === other[0] && end[1] === other[1]) || net.bend(one, end) >= bend)
  if (straightest(from, to) && straightest(to, from)) return 'yes'
  if (row.kind?.includes('switch') === true) return row.points === 'single_slip' ? 'unsure' : 'yes'
  if (row.kind?.includes('crossing') === true) return row.points === undefined ? 'no' : row.points === 'single_slip' ? 'unsure' : 'yes'
  return 'unsure'
}

/** The smallest first; of equals the one with the smaller number, so that the same question always has the same answer. */
const queue = () => {
  const all: [cost: number, state: number][] = [], before = (a: readonly [number, number], b: readonly [number, number]): boolean => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1])
  return {
    get size(): number { return all.length },
    push: (cost: number, state: number): void => {
      all.push([cost, state]); let k = all.length - 1
      while (k > 0) { const up = (k - 1) >> 1; if (!before(all[k]!, all[up]!)) break; [all[k], all[up]] = [all[up]!, all[k]!]; k = up }
    },
    pop: (): readonly [number, number] => {
      const top = all[0]!, last = all.pop()!
      if (all.length > 0) { all[0] = last; let k = 0; for (;;) { let m = k * 2 + 1; if (m >= all.length) break; if (m + 1 < all.length && before(all[m + 1]!, all[m]!)) m++; if (!before(all[m]!, all[k]!)) break; [all[k], all[m]] = [all[m]!, all[k]!]; k = m } }
      return top
    },
  }
}

/** Seconds, by the rule, for the whole of a run. */
const costs = (net: CountryNetwork, { passengers }: Search) => {
  const kept = new Map<number, number>()
  return (run: number): number => {
    const had = kept.get(run)
    if (had !== undefined) return had
    const k = run >> 1, piece = net.pieces[k]!
    const cost = piece.lengthM * 3.6 / (speedOn(net, k, (run & 1) === 1) ?? RULE.unknownKmh) * (isSiding(net, k) ? RULE.siding : 1) * (1 + (RULE.wrongSide - 1) * net.wrong[run]!) * (passengers !== 'any' && passengersOn(net, k) !== 'yes' ? RULE.noPassengers : 1)
    kept.set(run, cost); return cost
  }
}

/**
 * The best way from one of some places to one of others, by Dijkstra. A run can be entered at its beginning, or be begun at
 * a place of its own: where the train starts, or where it turned round at a station.
 */
export const search = (net: CountryNetwork, starts: ReadonlyArray<Spot>, goals: ReadonlyArray<Spot>, how: Search): Found | undefined => {
  const cost = costs(net, how)
  const start = new Map(starts.map(spot => [spot.piece, spot.at])), goal = new Map(goals.map(spot => [spot.piece, spot.at]))
  /** Where a train can turn round, and by piece which of those places lie on it. */
  const turns: Spot[] = [], turn = new Map<number, number[]>()
  if (how.turns) for (const station of net.stations) if (station.kind === 'station') for (const spot of station.spots) if (net.pieces[spot.piece]!.main) turn.set(spot.piece, [...turn.get(spot.piece) ?? [], turns.push(spot) - 1])
  // A state is a run entered at its beginning, one begun at a turn, one begun at the start, or the end of one of these.
  const TURNED = net.pieces.length * 2, STARTED = TURNED + turns.length * 2, END = STARTED + TURNED
  const runOf = (state: number): number => state >= STARTED ? state - STARTED : state >= TURNED ? turns[(state - TURNED) >> 1]!.piece * 2 + ((state - TURNED) & 1) : state
  const best = new Map<number, number>(), was = new Map<number, number>(), done = new Set<number>(), open = queue()
  const reach = (state: number, at: number, from: number | undefined): void => { if (at < (best.get(state) ?? Infinity)) { best.set(state, at); if (from === undefined) was.delete(state); else was.set(state, from); open.push(at, state) } }
  /** How far along its own way a state begins, 0 to the length of the piece. */
  const begins = (state: number): number => {
    const run = runOf(state), k = run >> 1, { lengthM } = net.pieces[k]!, at = state >= STARTED ? start.get(k)! : state >= TURNED ? turns[(state - TURNED) >> 1]!.at : undefined
    return at === undefined ? 0 : (run & 1) === 1 ? lengthM - at : at
  }
  const ahead = (run: number, at: number): number => (run & 1) === 1 ? net.pieces[run >> 1]!.lengthM - at : at
  for (const piece of start.keys()) for (const back of [0, 1]) reach(STARTED + piece * 2 + back, 0, undefined)
  while (open.size > 0) {
    const [at, state] = open.pop()
    if (done.has(state)) continue
    done.add(state)
    if (state >= END) {
      const legs: Leg[] = []; let on: number | undefined = state - END, to = ahead(runOf(on), goal.get(runOf(on) >> 1)!)
      while (on !== undefined) {
        const run: number = runOf(on), k = run >> 1, back = (run & 1) === 1, { lengthM } = net.pieces[k]!, from = begins(on), place = (m: number): number => back ? lengthM - m : m
        legs.unshift({ piece: k, back, from: place(from), to: place(to), turned: on >= TURNED && on < STARTED })
        const before: number | undefined = was.get(on)
        if (before !== undefined) { const last = runOf(before); to = on >= TURNED && on < STARTED ? ahead(last, turns[(on - TURNED) >> 1]!.at) : net.pieces[last >> 1]!.lengthM }
        on = before
      }
      // A leg of no length goes; that the train turned round before it stays with the next.
      const kept: Leg[] = []; let turned = false
      for (const leg of legs) { turned ||= leg.turned; if (leg.from === leg.to && legs.length > 1) continue; kept.push({ ...leg, turned }); turned = false }
      return { legs: kept, cost: at }
    }
    const run = runOf(state), k = run >> 1, piece = net.pieces[k]!, from = begins(state), rate = piece.lengthM > 0 ? cost(run) / piece.lengthM : 0
    const end = goal.get(k)
    if (end !== undefined && ahead(run, end) >= from) reach(END + state, at + (ahead(run, end) - from) * rate, state)
    if (state < TURNED || state >= STARTED) for (const n of turn.get(k) ?? []) { const place = ahead(run, turns[n]!.at); if (place >= from) reach(TURNED + n * 2 + ((run & 1) ^ 1), at + (place - from) * rate + RULE.turnS, state) }
    const out: PieceEnd = [k, (run & 1) === 1 ? 0 : 1], joint = out[1] === 0 ? piece.a : piece.b, left = at + (piece.lengthM - from) * rate
    for (const next of net.joints[joint]!.ends) {
      const can = leads(net, joint, out, next)
      if (can === 'no' || (how.passengers === 'only' && passengersOn(net, next[0]) !== 'yes')) continue
      reach(next[0] * 2 + next[1], left + (can === 'unsure' ? RULE.unsureS : 0), state)
    }
  }
  return undefined
}
