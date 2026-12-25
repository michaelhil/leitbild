import { LIMITS, between, placeAt, step, type CountryNetwork, type Spot, type Station } from './network.ts'
import { RULE, isSiding, leads, passengersOn, search, speedOn, type Found, type Leg } from './search.ts'

/** What the person is to know of a way before taking it, in plain words; `from` and `to` in metres along the way where it has a place. */
export interface Warning {
  readonly kind: 'turn' | 'speed' | 'against' | 'left' | 'freight' | 'siding' | 'unsure' | 'bend' | 'misses' | 'assumed'
  readonly text: string
  readonly metres?: number
  readonly places: ReadonlyArray<{ readonly from: number; readonly to: number }>
}
export interface StationOnWay {
  readonly id: number; readonly name: string; readonly kind: string; readonly at: number
  /** The track's number there, where the map has one. */
  readonly track: string | undefined
  /** The platform it lies along; its side as the train runs, its length as drawn, and from where to where on the way it lies. */
  readonly platform: { readonly ref: string | undefined; readonly side: 'left' | 'right'; readonly lengthM: number; readonly from: number; readonly to: number } | undefined
}
export interface TrainWay {
  readonly lengthM: number
  /** Running at the speeds of the map, with the rule's speed where it has none; no stops, no turning. */
  readonly runningS: number
  readonly legs: ReadonlyArray<Leg>
  /** From where on which speed; `undefined`: the map has none. */
  readonly speeds: ReadonlyArray<readonly [at: number, kmh: number | undefined]>
  readonly tunnels: ReadonlyArray<{ readonly from: number; readonly to: number }>
  readonly bridges: ReadonlyArray<{ readonly from: number; readonly to: number }>
  readonly crossings: ReadonlyArray<{ readonly at: number; readonly kind: 'level' | 'foot'; readonly barrier: string | undefined }>
  readonly stations: ReadonlyArray<StationOnWay>
  readonly turns: ReadonlyArray<{ readonly at: number; readonly station: string }>
  readonly warnings: ReadonlyArray<Warning>
  /** Longitude and latitude in degrees and metres along the way. */
  readonly shape: ReadonlyArray<readonly [lon: number, lat: number, at: number]>
}
export type WayAnswer = { readonly is: 'found'; /** The way for passengers first; then others worth offering. */ readonly ways: ReadonlyArray<TrainWay> } | { readonly is: 'none'; readonly why: string }

/** m of one stretch from which on it is worth a word: on the left of two tracks, without a speed, on a siding. */
const WORTH = 50
/** m on the left of two tracks from which on it is a double track: shorter, it is two tracks that part at points or cross. */
const PARTING = 100
/** m, a bend tighter than this is warned of; it is looked at over so many metres to either side. */
const TIGHT = 150, OVER = 40
/** An other way is offered if it takes at most this many times the time of the first, and is no more than this share of it the same. */
const LONGER = 1.5, SAME = 0.95
/** m to either side of a station's place in which a platform belongs to the stop there. */
const PLATFORM = 400

type Stretch = { readonly from: number; readonly to: number }
const far = (m: number): string => m >= 950 ? `${(m / 1_000).toFixed(1)} km` : `${Math.max(1, Math.round(m / 10) * 10)} m`
const list = (words: ReadonlyArray<string>): string => words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`

const measure = (net: CountryNetwork, legs: ReadonlyArray<Leg>) => {
  let run = 0
  return legs.map(leg => { const lengthM = Math.abs(leg.to - leg.from), on = { ...leg, start: run, lengthM, way: net.pieces[leg.piece]!.way }; run += lengthM; return on })
}
/** Stretches of the way for which something holds, joined where they touch. */
const stretches = (parts: Iterable<Stretch>): Stretch[] => {
  const all: { from: number; to: number }[] = []
  for (const { from, to } of parts) { const last = all.at(-1); if (last !== undefined && from - last.to < 0.5) last.to = to; else if (to > from) all.push({ from, to }) }
  return all
}

/** What there is to tell of a way that was found. */
export const describe = (net: CountryNetwork, found: Found): TrainWay => {
  const on = measure(net, found.legs), last = on.at(-1)!, lengthM = last.start + last.lengthM
  /** Metres along the way of a place on one of its legs. */
  const along = (leg: typeof on[number], at: number): number => leg.start + Math.abs(at - leg.from)
  const holds = (leg: typeof on[number], at: number): boolean => at >= Math.min(leg.from, leg.to) - 0.01 && at <= Math.max(leg.from, leg.to) + 0.01
  const where = (is: (leg: typeof on[number]) => boolean): Stretch[] => stretches(on.filter(is).map(leg => ({ from: leg.start, to: leg.start + leg.lengthM })))

  const speeds: [number, number | undefined][] = []; let runningS = 0
  for (const leg of on) {
    const kmh = speedOn(net, leg.piece, leg.back)
    runningS += leg.lengthM * 3.6 / (kmh ?? RULE.unknownKmh)
    if (speeds.length === 0 || speeds.at(-1)![1] !== kmh) speeds.push([leg.start, kmh])
  }
  // Where the map has no speed for a short stretch between two with the same one, that one is taken; a warning says where.
  const assumed: Stretch[] = []
  for (let k = speeds.length - 2; k > 0; k--) {
    const [from, kmh] = speeds[k]!, before = speeds[k - 1]![1], [to, after] = speeds[k + 1]!
    if (kmh !== undefined || before === undefined || before !== after || to - from > RULE.sameSpeedM) continue
    assumed.unshift({ from, to }); speeds.splice(k, 2); k--   // the one before is known, and may be the last one now
  }
  const shape: [number, number, number][] = []
  for (const leg of on) {
    const piece = net.pieces[leg.piece]!, inside = piece.at.filter(at => at > Math.min(leg.from, leg.to) && at < Math.max(leg.from, leg.to)), places = [leg.from, ...(leg.back ? inside.reverse() : inside), leg.to]
    for (const at of places) { const m = along(leg, at); if (shape.length > 0 && m - shape.at(-1)![2] < 0.01) continue; const [lon, lat] = placeAt(piece, at); shape.push([lon / 1e7, lat / 1e7, m]) }
  }

  // Where it comes by a station: the nearest place of the way to it.
  const passed = new Map<Station, { at: number; far: number; leg: typeof on[number] }>(), stationsOf = stationsByPiece(net)
  for (const leg of on) for (const { station, spot } of stationsOf.get(leg.piece) ?? []) {
    if (!holds(leg, spot.at) || station.name === undefined) continue
    const had = passed.get(station)
    if (had === undefined || spot.far < had.far) passed.set(station, { at: along(leg, spot.at), far: spot.far, leg })
  }
  const platformsAlong = new Map<number, { from: number; to: number; ref: string | undefined; side: 'left' | 'right'; lengthM: number }>()
  for (const leg of on) for (const platform of net.platformsAt(leg.piece)) {
    const lo = Math.max(platform.from, Math.min(leg.from, leg.to)), hi = Math.min(platform.to, Math.max(leg.from, leg.to))
    if (hi <= lo) continue
    const a = Math.min(along(leg, lo), along(leg, hi)), b = Math.max(along(leg, lo), along(leg, hi)), had = platformsAlong.get(platform.id)
    if (had !== undefined) { had.from = Math.min(had.from, a); had.to = Math.max(had.to, b) } else platformsAlong.set(platform.id, { from: a, to: b, ref: platform.ref, lengthM: platform.lengthM, side: (platform.side === 'left') !== leg.back ? 'left' : 'right' })
  }
  const stations: StationOnWay[] = [...passed].map(([station, { at, leg }]) => {
    const platform = [...platformsAlong.values()].filter(p => p.to >= at - PLATFORM && p.from <= at + PLATFORM).sort((a, b) => (b.to - b.from) - (a.to - a.from))[0]
    return { id: station.id, name: station.name!, kind: station.kind, at, track: leg.way.track, platform: platform === undefined ? undefined : { ref: platform.ref, side: platform.side, lengthM: platform.lengthM, from: platform.from, to: platform.to } }
  }).sort((a, b) => a.at - b.at || a.id - b.id)
  const near = (at: number): string => {
    const best = stations.reduce<StationOnWay | undefined>((b, s) => b === undefined || Math.abs(s.at - at) < Math.abs(b.at - at) ? s : b, undefined)
    return best === undefined ? `${far(at)} from the start` : Math.abs(best.at - at) < 1_000 ? `at ${best.name}` : `${far(Math.abs(best.at - at))} ${at > best.at ? 'after' : 'before'} ${best.name}`
  }
  const longest = (all: ReadonlyArray<Stretch>): string => list([...all].sort((a, b) => (b.to - b.from) - (a.to - a.from)).slice(0, 3).map(s => `${near((s.from + s.to) / 2)} (${far(s.to - s.from)})`))
  const total = (all: ReadonlyArray<Stretch>): number => all.reduce((sum, s) => sum + s.to - s.from, 0)

  const turns = on.filter(leg => leg.turned).map(leg => ({ at: leg.start, station: stationsOf.get(leg.piece)?.find(({ station, spot }) => station.kind === 'station' && Math.abs(spot.at - leg.from) < 1)?.station.name ?? near(leg.start) }))
  const warnings: Warning[] = [], warn = (kind: Warning['kind'], text: string, places: ReadonlyArray<Stretch>, metres?: number): void => { warnings.push({ kind, text, places, ...(metres === undefined ? {} : { metres }) }) }
  for (const turn of turns) warn('turn', `The train must turn round at ${turn.station}: it goes on the other way from there.`, [{ from: turn.at, to: turn.at }])
  const slow = where(leg => speedOn(net, leg.piece, leg.back) === undefined).filter(s => !assumed.some(a => s.from >= a.from - 0.5 && s.to <= a.to + 0.5))
  if (total(assumed) >= WORTH) warn('assumed', `No speed is known for ${far(total(assumed))} of the way, and the one before and after, the same on both sides, is taken there: ${longest(assumed)}.`, assumed, total(assumed))
  if (total(slow) >= WORTH) warn('speed', `No speed is known for ${far(total(slow))} of the way, where trains keep to ${RULE.unknownKmh} km/h; the longest stretches are ${longest(slow)}.`, slow, total(slow))
  const directed = (leg: typeof on[number]): boolean => leg.way.prefers === 'forward' || leg.way.prefers === 'backward'
  const against = where(leg => directed(leg) && net.wrong[leg.piece * 2 + (leg.back ? 1 : 0)] === 1).filter(s => s.to - s.from >= PARTING)
  if (against.length > 0) warn('against', `${far(total(against))} of the way run against the direction the map gives the track: ${longest(against)}.`, against, total(against))
  const left = stretches(function* () {
    for (const leg of on) {
      if (directed(leg)) continue
      for (const look of net.sides(leg.piece * 2 + (leg.back ? 1 : 0))) if (look.side === 'left' && holds(leg, look.at)) { const m = along(leg, look.at); yield { from: Math.max(leg.start, m - LIMITS.lookM / 2), to: Math.min(leg.start + leg.lengthM, m + LIMITS.lookM / 2) } }
    }
  }()).filter(s => s.to - s.from >= PARTING)
  if (left.length > 0) warn('left', `${far(total(left))} of the way run on the left one of two tracks: ${longest(left)}. The map does not say there which track is for which direction.`, left, total(left))
  const freight = where(leg => passengersOn(net, leg.piece) === 'freight'), unknown = where(leg => passengersOn(net, leg.piece) === 'unknown')
  if (total(freight) >= WORTH) warn('freight', `${far(total(freight))} of the way are for freight trains, by the map: ${longest(freight)}.`, freight, total(freight))
  if (total(unknown) >= WORTH) warn('freight', `On ${far(total(unknown))} of the way the map knows of no passenger train: ${longest(unknown)}.`, unknown, total(unknown))
  const sidings = where(leg => isSiding(net, leg.piece))
  if (total(sidings) >= WORTH) warn('siding', `${far(total(sidings))} of the way are on sidings: ${longest(sidings)}.`, sidings, total(sidings))
  const unsure: Stretch[] = []
  on.forEach((leg, k) => {
    const before = on[k - 1]
    if (before === undefined || leg.turned) return
    const piece = net.pieces[leg.piece]!, joint = leg.back ? piece.b : piece.a
    if (leads(net, joint, [before.piece, before.back ? 0 : 1], [leg.piece, leg.back ? 1 : 0]) === 'unsure') unsure.push({ from: leg.start, to: leg.start })
  })
  if (unsure.length > 0) warn('unsure', `Where tracks cross, the map does not say whether a train can change from one to the other, and this way does: ${list(unsure.slice(0, 3).map(s => near(s.from)))}.`, unsure)
  const bends = tight(shape, turns.map(turn => turn.at))
  if (bends.length > 0) warn('bend', `The rails bend more sharply than a radius of ${TIGHT} m in ${bends.length === 1 ? 'one place' : `${bends.length} places`}: ${list(bends.slice(0, 3).map(s => near(s.from)))}. The map may be drawn roughly there.`, bends)

  const crossings = on.flatMap((leg, k) => {
    const piece = net.pieces[leg.piece]!, joint = net.joints[leg.back ? piece.a : piece.b]!, kind = joint.row.kind
    if (k === on.length - 1 || (kind?.includes('level') !== true && kind?.includes('foot') !== true)) return []
    return [{ at: leg.start + leg.lengthM, kind: kind.includes('level') ? 'level' as const : 'foot' as const, barrier: joint.row.barrier }]
  })
  return { lengthM, runningS, legs: found.legs, speeds, tunnels: where(leg => leg.way.tunnel !== undefined), bridges: where(leg => leg.way.bridge !== undefined), crossings, stations, turns, warnings, shape }
}
/** Where the way bends more sharply than it should; not where the train turned round. */
const tight = (shape: TrainWay['shape'], turns: ReadonlyArray<number>): Stretch[] => {
  const long = shape.at(-1)![2], found: Stretch[] = []; let hint = 1
  const at = (m: number): readonly [number, number] => {
    while (hint < shape.length - 1 && shape[hint]![2] < m) hint++
    while (hint > 1 && shape[hint - 1]![2] > m) hint--
    const a = shape[hint - 1]!, b = shape[hint]!, share = (m - a[2]) / Math.max(0.01, b[2] - a[2]); return [(a[0] + (b[0] - a[0]) * share) * 1e7, (a[1] + (b[1] - a[1]) * share) * 1e7]
  }
  for (let m = OVER; m <= long - OVER; m += OVER / 2) {
    if (turns.some(turn => Math.abs(turn - m) < OVER)) continue
    const p = at(m - OVER), q = at(m), r = at(m + OVER), [ax, ay] = step(...p, ...q), [bx, by] = step(...q, ...r), turned = between(Math.atan2(ay, ax) * 180 / Math.PI, Math.atan2(by, bx) * 180 / Math.PI)
    if (OVER / (turned * Math.PI / 180) >= TIGHT) continue
    const last = found.at(-1); if (last !== undefined && m - last.to <= OVER) found[found.length - 1] = { from: last.from, to: m }; else found.push({ from: m, to: m })
  }
  return found
}
/** m of rails past the place where a train changes ends that are looked at for it to stand on. */
const BEYOND = 300
/** The rails straight on from where a leg ends, its own piece first. */
const onwards = (net: CountryNetwork, last: Leg): Leg[] => {
  const legs: Leg[] = [], seen = new Set<number>(); let { piece, back, to: from } = last, left: number = BEYOND
  for (;;) {
    const { a, b, lengthM } = net.pieces[piece]!, room = back ? from : lengthM - from, run = Math.min(room, left)
    legs.push({ piece, back, from, to: back ? from - run : from + run, turned: false }); seen.add(piece); left -= run
    if (left <= 0) return legs
    const out = [piece, back ? 0 : 1] as const, joint = back ? a : b
    const next = net.joints[joint]!.ends.filter(end => !seen.has(end[0]) && leads(net, joint, out, end) === 'yes').sort((x, y) => Number(isSiding(net, x[0])) - Number(isSiding(net, y[0])) || net.bend(out, x) - net.bend(out, y) || x[0] - y[0])[0]
    if (next === undefined) return legs
    piece = next[0]; back = next[1] === 1; from = back ? net.pieces[piece]!.lengthM : 0
  }
}
/**
 * A way cut where the train turns round, each part with the rails past that place too: the train comes in over them on the
 * one part and leaves over them on the next. `beyond`: m of them at the part's end, and at its beginning.
 */
export interface Part { readonly way: TrainWay; readonly beyond: { readonly begins: number; readonly ends: number } }
export const partsOf = (net: CountryNetwork, way: TrainWay): ReadonlyArray<Part> => {
  if (way.turns.length === 0) return [{ way, beyond: { begins: 0, ends: 0 } }]
  const parts: Leg[][] = [[]], beyond: number[] = [0]
  for (const leg of way.legs) {
    const on = parts.at(-1)!
    if (!leg.turned) { on.push(leg); continue }
    const last = on.pop()!, rest = onwards(net, last)
    on.push({ ...last, to: rest[0]!.to }, ...rest.slice(1))
    beyond.push(rest.reduce((sum, { from, to }) => sum + Math.abs(to - from), 0))
    parts.push([...rest.slice(1).reverse().map(l => ({ piece: l.piece, back: !l.back, from: l.to, to: l.from, turned: false })), { ...leg, from: rest[0]!.to, turned: false }])
  }
  return parts.map((legs, k) => ({ way: describe(net, { legs, cost: 0 }), beyond: { begins: beyond[k]!, ends: beyond[k + 1] ?? 0 } }))
}
const byPiece = new WeakMap<CountryNetwork, Map<number, { station: Station; spot: Spot }[]>>()
const stationsByPiece = (net: CountryNetwork): Map<number, { station: Station; spot: Spot }[]> => {
  const had = byPiece.get(net)
  if (had !== undefined) return had
  const all = new Map<number, { station: Station; spot: Spot }[]>()
  for (const station of net.stations) for (const spot of station.spots) all.set(spot.piece, [...all.get(spot.piece) ?? [], { station, spot }])
  byPiece.set(net, all); return all
}

/** Everything that can be reached over rails of the same kind, turning wherever one likes: no train goes from a narrow gauge on to the ordinary one. */
const joined = (net: CountryNetwork, from: ReadonlyArray<Spot>): Set<number> => {
  const seen = new Set(from.map(spot => spot.piece)), open = [...seen], kind = (piece: number): string => net.pieces[piece]!.way.kind
  for (let k = open.pop(); k !== undefined; k = open.pop()) for (const joint of [net.pieces[k]!.a, net.pieces[k]!.b]) for (const [next] of net.joints[joint]!.ends) if (!seen.has(next) && kind(next) === kind(k)) { seen.add(next); open.push(next) }
  return seen
}
const longOf = (net: CountryNetwork, on: ReadonlySet<number>, is: (piece: number) => boolean = () => true): number => [...on].reduce((sum, k) => sum + (is(k) ? net.pieces[k]!.lengthM : 0), 0)
/** The gauge most of it has, in mm, where the map gives one. */
const gaugeOf = (net: CountryNetwork, on: ReadonlySet<number>): number | undefined => {
  const by = new Map<number, number>()
  for (const k of on) { const { way, lengthM } = net.pieces[k]!; if (way.gauge !== undefined) by.set(way.gauge, (by.get(way.gauge) ?? 0) + lengthM) }
  return [...by].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0]
}
const whyNot = (net: CountryNetwork, from: Station, to: Station, a: ReadonlyArray<Spot>, b: ReadonlyArray<Spot>): string => {
  const one = joined(net, a)
  if (b.some(spot => one.has(spot.piece))) return `There are rails from ${from.name} to ${to.name}, but a train would have to turn round where there is no station.`
  const other = joined(net, b), loose = (on: Set<number>) => net.joints.filter(joint => joint.ends.length === 1 && on.has(joint.ends[0]![0]) && net.pieces[joint.ends[0]![0]]!.main), ends = loose(other); let gap = Infinity
  for (const p of loose(one)) for (const q of ends) gap = Math.min(gap, Math.hypot(...step(p.lon, p.lat, q.lon, q.lat)))
  // The shorter of the two is the one that stands apart, and is told of: where else it goes, and what sort of line it is.
  const [apart, at, rest] = longOf(net, one) < longOf(net, other) ? [one, from, other] as const : [other, to, one] as const, long = longOf(net, apart)
  const names = [...new Set(net.stations.filter(s => s.name !== undefined && s.name !== at.name && (s.kind === 'station' || s.kind === 'halt') && s.spots.some(spot => apart.has(spot.piece))).sort((x, y) => Number(x.kind === 'halt') - Number(y.kind === 'halt') || x.id - y.id).map(s => s.name!))]
  const gauge = gaugeOf(net, apart), usual = gaugeOf(net, rest), told = [
    ...(names.length === 0 ? [] : [`with ${list(names.length > 4 ? [...names.slice(0, 3), `${names.length - 3} more`] : names)}`]),
    ...(gauge === undefined || usual === undefined || gauge === usual ? [] : [`its rails ${gauge} mm apart and not ${usual}`]),
    ...(longOf(net, apart, k => net.pieces[k]!.way.use === 'tourism') > long / 2 ? ['kept for visitors'] : []),
  ]
  return `The rails at ${from.name} and those at ${to.name} do not join in the map${gap < 1_000 ? `; at the nearest there are ${far(gap)} between their ends` : ''}. ${at.name} is on a line of its own, ${far(long)} of track${told.length === 0 ? '' : `, ${told.join(', ')}`}.`
}
/** The tracks of a station a train can stand on: its main tracks, or if it has none, what there is. */
const tracksOf = (net: CountryNetwork, station: Station): ReadonlyArray<Spot> => { const main = station.spots.filter(spot => net.pieces[spot.piece]!.main); return main.length > 0 ? main : station.spots }

/**
 * The ways a train can take between two stations. First the one for passengers, if need be with a turn at a station; beside
 * it what else is worth offering, such as a shorter way over a link for freight trains, with what it leaves out.
 */
export const findWays = (net: CountryNetwork, from: Station, to: Station): WayAnswer => {
  if (from.id === to.id) return { is: 'none', why: `The way begins and ends at ${from.name}.` }
  const a = tracksOf(net, from), b = tracksOf(net, to)
  if (a.length === 0 || b.length === 0) return { is: 'none', why: `No track is known at ${(a.length === 0 ? from : to).name}.` }
  const asked = ([['only', false], ['only', true], ['rather', false], ['rather', true], ['any', false]] as const).flatMap(([passengers, turns]) => search(net, a, b, { passengers, turns }) ?? [])
  if (asked.length === 0) return { is: 'none', why: whyNot(net, from, to, a, b) }
  /** Whether it takes a link for freight trains. */
  const link = ({ legs }: Found): boolean => stretches(measure(net, legs).filter(leg => passengersOn(net, leg.piece) !== 'yes').map(leg => ({ from: leg.start, to: leg.start + leg.lengthM }))).some(s => s.to - s.from >= RULE.linkM)
  const runs = (leg: Leg): number => (leg.turned ? RULE.turnS : 0) + Math.abs(leg.to - leg.from) * 3.6 / (speedOn(net, leg.piece, leg.back) ?? RULE.unknownKmh)
  /** Seconds as the driver has them, and with sidings and wrong tracks counted by the rule. */
  const seconds = ({ legs }: Found): number => legs.reduce((sum, leg) => sum + runs(leg), 0)
  const price = ({ legs }: Found): number => legs.reduce((sum, leg) => {
    const run = leg.piece * 2 + (leg.back ? 1 : 0)
    return sum + (leg.turned ? RULE.turnS : 0) + Math.abs(leg.to - leg.from) * 3.6 / (speedOn(net, leg.piece, leg.back) ?? RULE.unknownKmh) * (isSiding(net, leg.piece) ? RULE.siding : 1) * (1 + (RULE.wrongSide - 1) * net.wrong[run]!)
  }, 0)
  const [own, linked] = [false, true].map(is => asked.filter(found => link(found) === is).sort((x, y) => price(x) - price(y))) as [Found[], Found[]]
  const ownFirst = own.length === 0 || linked.length === 0 || seconds(own[0]!) <= seconds(linked[0]!) + RULE.passengersFirstS
  const ways: { found: Found; way: TrainWay }[] = []
  for (const found of ownFirst ? [...own, ...linked] : [...linked, ...own]) {
    const pieces = new Map(found.legs.map(leg => [leg.piece, Math.abs(leg.to - leg.from)])), way = describe(net, found), first = ways[0]
    // One on which the train need not turn is another way, however much of a long one is the same.
    if (ways.some(({ found: had, way: known }) => (known.turns.length === 0 || way.turns.length > 0) && had.legs.reduce((sum, leg) => sum + (pieces.has(leg.piece) ? Math.abs(leg.to - leg.from) : 0), 0) >= SAME * Math.min(known.lengthM, way.lengthM))) continue
    if (first === undefined) { ways.push({ found, way }); continue }
    if (way.runningS > LONGER * first.way.runningS) continue
    const here = new Set(way.stations.map(s => s.name)), missed = first.way.stations.filter(s => s.kind === 'station' && !here.has(s.name)), told = [...new Set([...first.way.turns.map(turn => turn.station), ...missed.map(s => s.name)])].filter(name => !here.has(name))
    ways.push({ found, way: told.length === 0 ? way : { ...way, warnings: [{ kind: 'misses', text: `This way does not pass ${list(told.length > 4 ? [...told.slice(0, 3), `${told.length - 3} other stations`] : told)}.`, places: [] }, ...way.warnings] } })
  }
  return { is: 'found', ways: ways.map(({ way }) => way) }
}
