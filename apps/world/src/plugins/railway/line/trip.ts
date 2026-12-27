import type { CountryNetwork } from '../country/network.ts'
import { STANDS_BEFORE } from '../engine/network.ts'
import { RULE } from '../country/search.ts'
import { partsOf, type Part, type StationOnWay, type TrainWay } from '../country/way.ts'
import { buildLine, closeSignals, entrySignals, RULES } from './build.ts'
import { COURSE, courseOf, heightsOf } from './course.ts'
import type { Line, Same, Track } from './schema.ts'
import type { Shape } from './shape.ts'
import { stationWordOf, wordOf } from './word.ts'

/**
 * A line cut out of a country's railway for one trip: the tracks a train takes from one station to another, as a single
 * chain without points. Where the train must change ends the chain breaks: it comes in on one track and goes on from another,
 * the same rails the other way round, so that metres rise with the trip all the same. What the map says is taken as it is; signals and sections stand by our rule (build.ts). Metres rise
 * the way the trip runs, and kilometres are counted from where it begins.
 */
export const TRIP = {
  /** m a trip may be long: more than the longest way there is, Stavanger to Bodø, which is 1,860 km and laid in two seconds. */
  most: 2_000_000,
  /** m of track before a platform and past it that belong to the station; the exit signal stands a little past the platform's end. */
  before: 60, past: RULES.exitBefore + 10,
  /** m a station's track has at least. */
  track: 400,
  /** The same at the two ends of a trip that lie too close to each other for that. */
  shortTrack: 250,
  /** m of platform a halt has at least. */
  halt: 20,
  /** m within which places where a road crosses the rails are one level crossing. */
  crossing: 30,
} as const

/** Heights of the ground along the pieces of the country file, m: evenly from a piece's one end to its other. */
export type GroundOf = (piece: number) => ArrayLike<number> | undefined
export interface Trip { readonly line: Line; readonly shape: Shape }

/** All its places are metres from the beginning of the trip, over every part of it. */
interface Stop { readonly id: string; readonly label: string; readonly kind: string; readonly at: number; readonly number: string; readonly from: number; readonly to: number; readonly platform: readonly [number, number] | undefined }

/** A part of the trip that a train runs without changing ends: `start`: m of the trip before it; its stops with room for signals, and all of them. */
interface Chain { readonly part: Part; readonly start: number; readonly stops: ReadonlyArray<Stop>; readonly kept: ReadonlyArray<Stop>; readonly tracks: ReadonlyArray<Track>; readonly from: ReadonlyArray<number> }

/** What of a row of values, each good from its place on, lies between two places, counted from the first. */
const cut = <T>(row: ReadonlyArray<readonly [number, T]>, from: number, to: number): [number, T][] =>
  row.filter(([at], k) => at < to && (row[k + 1]?.[0] ?? Infinity) > from).map(([at, value]) => [Math.max(0, at - from), value])

export const cutTrip = (net: CountryNetwork, way: TrainWay, ground: GroundOf): Trip => {
  const ends = [way.stations.find(s => s.at <= 1), way.stations.filter(s => s.at >= way.lengthM - 1).at(-1)], title = `${ends[0]?.name ?? 'the start'} to ${ends[1]?.name ?? 'the end'}`
  if (way.lengthM > TRIP.most) throw new Error(`${title}: ${Math.round(way.lengthM / 1_000)} km; a trip is at most ${TRIP.most / 1_000} km long`)
  const round = (m: number): number => Math.round(m * 100) / 100, parts = partsOf(net, way), words = new Map<string, number>(), chains: Chain[] = [], roads: number[] = []
  for (const [k, part] of parts.entries()) {
    const start = parts.slice(0, k).reduce((sum, p) => sum + p.way.lengthM, 0), { lengthM } = part.way, before = chains.at(-1)
    // Where it changes ends the two parts meet: at that station the one ends and the next begins.
    const placed = (name: string | undefined, at: number): StationOnWay => part.way.stations.filter(s => s.name === name).sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))[0] ?? (() => { throw new Error(`${title}: the train must turn round ${name ?? 'on the way'}, and there is no station`) })()
    const first = k === 0 ? part.way.stations.find(s => s.at <= 1) : placed(way.turns[k - 1]!.station, part.beyond.begins), last = k === parts.length - 1 ? part.way.stations.filter(s => s.at >= lengthM - 1).at(-1) : placed(way.turns[k]!.station, lengthM - part.beyond.ends)
    if (first === undefined || last === undefined) throw new Error(`${title}: it does not begin and end at a station`)
    const came = before?.kept.at(-1), back = (at: number): number => start - at
    const chain = chainOf(title, part, start, first, last, words, came === undefined ? undefined : { to: back(came.from) + TRIP.past - TRIP.before, platform: came.platform === undefined ? undefined : [back(came.platform[1]), back(came.platform[0])] })
    // Level crossings with barriers, those of one road together.
    let road = -Infinity
    for (const { at, barrier } of part.way.crossings) if (barrier !== undefined && barrier !== 'no' && at - road > TRIP.crossing) { road = at; roads.push(start + at) }
    chains.push(chain)
  }

  const tracks = chains.flatMap(chain => chain.tracks), kept = chains.flatMap(chain => chain.kept), starts = chains.flatMap(chain => chain.from), first = kept[0]!, last = kept.at(-1)!
  /** The track a place of the trip lies on, and m along it. */
  const on = (at: number): { readonly track: string; readonly at: number; readonly lengthM: number } => { const n = Math.max(0, starts.filter(from => from <= at).length - 1), { id, lengthM } = tracks[n]!; return { track: id, at: round(Math.min(lengthM, at - starts[n]!)), lengthM } }
  const crossings = roads.map((at, k) => {
    const after = kept.filter(s => s.at <= at).at(-1) ?? first, { track, at: m } = on(at)
    return { id: `crossing-${k + 1}`, label: `Crossing ${((at - after.at) / 1_000).toFixed(1)} km past ${after.label}`, track, at: m }
  })
  // Where there is no room for signals trains stop all the same, at the platform beside the track it lies along.
  const halts = chains.flatMap(chain => chain.stops).flatMap(({ id, label, at, platform }) => {
    if (platform === undefined || kept.some(s => s.id === id)) return []
    const { track, at: middle, lengthM } = on((platform[0] + platform[1]) / 2), half = (platform[1] - platform[0]) / 2, from = round(Math.max(0, middle - half)), to = round(Math.min(lengthM, middle + half))
    return to - from < TRIP.halt ? [] : [{ id, label, km: at / 1_000, track, platform: [from, to] as [number, number] }]
  })
  const joints = chains.flatMap(chain => chain.tracks.slice(1).map((track, k) => ({ from: chain.tracks[k]!.id, to: track.id })))
  const turns = chains.slice(1).map((chain, k) => ({ from: chains[k]!.tracks.at(-1)!.id, to: chain.tracks[0]!.id })), same = turns.length === 0 ? [] : sameRails(chains, tracks, starts)
  // The map has the last station where the way ends, behind the signal at the end of the line, and no train comes there: it counts where one stands, before that signal and no farther than its platform reaches.
  const reached = Math.min(last.at, last.to - RULES.endBefore - STANDS_BEFORE, last.platform?.[1] ?? Infinity)
  const twice = chains.slice(1).map((chain, k) => ` ${chain.kept[0]!.label} stands in the line twice: ${chains[k]!.kept.at(-1)!.id} is where the train comes in and changes ends, ${chain.kept[0]!.id} the same track where it goes on.`)
  const line = buildLine({
    id: `${first.id}-${last.id}`.slice(0, 61), label: `${first.label} to ${last.label}`,
    about: `The tracks a train takes from ${first.label} to ${last.label}, ${(way.lengthM / 1_000).toFixed(0)} km, cut from the map of ${net.source.date}. Only these tracks: no points, no trains that pass on another. Signals and sections are placed by our rule, not as in reality${way.tunnels.length === 0 ? '' : ', and so is how deep the tunnels lie'}.${way.warnings.map(warning => ` ${warning.text}`).join('')}${twice.join('')}`,
    attribution: `${net.source.credit}, ${net.source.licence}.`, stations: kept.map((s, k) => ({ id: s.id, label: s.label, km: (k === kept.length - 1 ? reached : s.at) / 1_000 })), ...(halts.length === 0 ? {} : { halts }), tracks, points: [], joints, ...(turns.length === 0 ? {} : { turns, same }), crossings,
  })
  return { line, shape: shapeOf(net, way, chains, line, ground) }
}

/** The stations, halts and tracks of one part. `came`: the platform where the train has changed ends, and how far the track it stands on must reach, m of this part. */
const chainOf = (title: string, part: Part, start: number, begins: StationOnWay, ends: StationOnWay, words: Map<string, number>, came: { readonly to: number; readonly platform: readonly [number, number] | undefined } | undefined): Chain => {
  const { way } = part, round = (m: number): number => Math.round(m * 100) / 100
  // Stations are the places with a platform on the way; the first and the last are stations whatever they have.
  const stops: Stop[] = way.stations.filter(s => s === begins || s === ends || (s.kind === 'station' || s.kind === 'halt') && s.platform !== undefined && s.at > begins.at && s.at < ends.at).map(s => {
    const word = stationWordOf(s.name), many = (words.get(word) ?? 0) + 1; words.set(word, many)
    const known = s === begins && came !== undefined ? came.platform : s.platform && [s.platform.from, s.platform.to] as const
    const half = TRIP.track / 2, middle = known === undefined ? s.at : (known[0] + known[1]) / 2
    let from = Math.min(middle - half, (known?.[0] ?? s.at) - TRIP.before), to = Math.max(middle + half, (known?.[1] ?? s.at) + TRIP.past)
    if (s === begins) { from = 0; to = Math.max(to, TRIP.track, came?.to ?? 0) }
    if (s === ends) { to = way.lengthM; from = Math.min(from, way.lengthM - TRIP.track) }
    return { id: many === 1 ? word : `${word}-${many}`, label: s.name, kind: s.kind, at: start + Math.max(from, Math.min(to, s.at)), number: s.track ?? '1', from: start + Math.max(0, from), to: start + Math.min(way.lengthM, to), platform: known === undefined ? undefined : [start + known[0], start + known[1]] }
  })
  const first = stops[0], last = stops.at(-1)
  if (first === undefined || last === undefined || first === last) throw new Error(`${title}: it does not begin and end at a station`)

  const speeds = way.speeds.map(([at, kmh]) => [start + at, Math.max(5, Math.min(250, Math.round(kmh ?? RULE.unknownKmh)))] as const), roads = way.crossings.filter(({ barrier }) => barrier !== undefined && barrier !== 'no').map(({ at }) => start + at)
  const trackOf = (id: string, from: number, to: number, more: Partial<Track> = {}): Track => {
    const between = way.shape.filter(([, , at]) => start + at > from + 0.5 && start + at < to - 0.5)
    return { id, km: from / 1_000, lengthM: round(to - from), shape: [placeOn(way.shape, from - start, 0), ...between.map(([lon, lat, at]) => [lon, lat, round(start + at - from)] as [number, number, number]), placeOn(way.shape, to - start, round(to - from))], speeds: cut(speeds, from, to).map(([at, kmh]) => [round(at), kmh]), ...more }
  }
  const openLine = (a: Stop, b: Stop): Track => trackOf(`${a.id}-${b.id}`.slice(0, 61), a.to, b.from), long = (s: Stop): number => s.to - s.from
  const fits = (a: Stop, b: Stop): boolean => b.from - a.to > 0 && entrySignals(openLine(a, b), roads.filter(at => at > a.to && at < b.from).map(at => at - a.to), long(a), long(b)).fits
  // Not every place where trains stop has room for signals of its own; one without becomes a halt. What the map calls a halt gives way to a station, and all to the end.
  const kept: Stop[] = [first]
  for (const stop of stops.slice(1)) {
    const gives = (s: Stop): boolean => kept.length > 1 && (stop === last || stop.kind === 'station' && s.kind === 'halt')
    if (!fits(kept.at(-1)!, stop) && kept.some(gives)) while (!fits(kept.at(-1)!, stop) && gives(kept.at(-1)!)) kept.pop()
    if (fits(kept.at(-1)!, stop)) kept.push(stop)
  }
  // Where even the two ends have no room between them, their signals stand close; and if need be their tracks are as short as their platforms let them be.
  if (kept.at(-1) !== last && kept.length === 1) {
    const short: readonly [Stop, Stop] = [
      { ...first, to: Math.min(first.to, Math.max(first.from + TRIP.shortTrack, (first.platform?.[1] ?? first.at) + TRIP.past, start + (came?.to ?? 0))) },
      { ...last, from: Math.max(last.from, Math.min(last.to - TRIP.shortTrack, (last.platform?.[0] ?? last.at) - TRIP.before)) },
    ]
    const room = ([a, b]: readonly [Stop, Stop]): boolean => b.from - a.to > 1 && closeSignals(openLine(a, b), roads.filter(at => at > a.to && at < b.from).map(at => at - a.to), long(a), long(b)) !== undefined
    const ends = [[first, last] as const, short].find(room); if (ends !== undefined) kept.splice(0, 1, ...ends)
  }
  if (kept.at(-1)!.id !== last.id) throw new Error(`${title}: ${first.label} and ${last.label} are too close together for signals between them, ${Math.round((last.at - first.at) / 10) * 10} m apart`)

  const tracks: Track[] = [], from: number[] = []
  const lay = (track: Track, at: number): void => { tracks.push(track); from.push(at) }
  kept.forEach((stop, k) => {
    if (k > 0) lay(openLine(kept[k - 1]!, stop), kept[k - 1]!.to)
    lay(trackOf(`${stop.id}-${wordOf(stop.number)}`, stop.from, stop.to, { station: stop.id, number: stop.number.slice(0, 8), ...(stop.platform === undefined ? {} : { platform: [round(Math.max(0, stop.platform[0] - stop.from)), round(Math.min(stop.to, stop.platform[1]) - stop.from)] }) }), stop.from)
  })
  return { part, start, stops, kept, tracks, from }
}

/** Where the trip runs over rails it has run over before, back from a place where it changed ends: each stretch of a track with the one before it. */
const sameRails = (chains: ReadonlyArray<Chain>, tracks: ReadonlyArray<Track>, starts: ReadonlyArray<number>): Same[] => {
  // Over a piece from `lo` to `hi`: m of the trip where its smaller end lies, and which way the trip runs over it.
  const runs: { readonly piece: number; readonly lo: number; readonly hi: number; readonly at: number; readonly sign: 1 | -1 }[] = []
  for (const { part, start } of chains) { let at = start; for (const { piece, from, to, back } of part.way.legs) { const far = Math.abs(to - from); runs.push({ piece, lo: Math.min(from, to), hi: Math.max(from, to), at: back ? at + far : at, sign: back ? -1 : 1 }); at += far } }
  const on = new Map<number, typeof runs>(), found: { from: number; to: number; begins: number; ends: number }[] = []
  for (const run of runs) {
    for (const had of on.get(run.piece) ?? []) {
      const lo = Math.max(run.lo, had.lo), hi = Math.min(run.hi, had.hi), place = (r: typeof run, m: number): number => r.at + r.sign * (m - r.lo), ends = [[place(had, lo), place(run, lo)], [place(had, hi), place(run, hi)]] as const
      if (hi <= lo) continue
      const [[from, begins], [to, stops]] = had.sign > 0 ? ends : [ends[1], ends[0]]; found.push({ from, to, begins, ends: stops })
    }
    on.set(run.piece, [...on.get(run.piece) ?? [], run])
  }
  const joined: typeof found = []
  for (const s of found.sort((a, b) => a.from - b.from || a.begins - b.begins)) {
    const last = joined.find(j => Math.abs(j.to - s.from) < 0.01 && Math.abs(j.ends - s.begins) < 0.01 && Math.sign(j.ends - j.begins) === Math.sign(s.ends - s.begins))
    if (last === undefined) joined.push({ ...s }); else { last.to = s.to; last.ends = s.ends }
  }
  // Each stretch lies on one track there and on one here.
  const trackAt = (m: number): number => starts.filter(from => from <= m).length - 1, inside = (n: number, m: number): number => Math.round(Math.max(0, Math.min(tracks[n]!.lengthM, m - starts[n]!)) * 100) / 100
  return joined.flatMap(({ from, to, begins, ends }) => {
    const sign = Math.sign(ends - begins), cuts = [from, ...starts.flatMap(at => [at, from + (at - begins) * sign]).filter(at => at > from && at < to).sort((a, b) => a - b), to]
    return cuts.slice(1).flatMap((end, k): Same[] => {
      const start = cuts[k]!, middle = (start + end) / 2, n = trackAt(middle), m = trackAt(begins + (middle - from) * sign), there = (at: number): number => inside(m, begins + (at - from) * sign), row = { track: tracks[n]!.id, from: inside(n, start), to: inside(n, end), other: tracks[m]!.id, begins: there(start), ends: there(end) }
      return row.to - row.from < 0.05 || Math.abs(row.ends - row.begins) < 0.05 ? [] : [row]
    })
  })
}

const placeOn = (shape: TrainWay['shape'], at: number, as: number): [number, number, number] => {
  let lo = 1, hi = shape.length - 1
  while (lo < hi) { const k = (lo + hi) >> 1; if (shape[k]![2] < at) lo = k + 1; else hi = k }
  const a = shape[lo - 1]!, b = shape[lo]!, share = Math.max(0, Math.min(1, (at - a[2]) / Math.max(1e-6, b[2] - a[2])))
  return [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, as]
}

/** m on each side of a platform that the map draws as a line along its middle, and across one drawn as its edge; degrees of longitude and latitude in which a platform is near the way, a hundred metres or two. */
const HALF = 1.75, NEAR = [0.002, 0.001] as const

/** The platforms near the way as areas, degrees. One that the map draws as an area counts before its edge or its middle at the same track. */
const platformsOf = (net: CountryNetwork, way: TrainWay): NonNullable<Shape['platforms']> => {
  const cell = (lon: number, lat: number): string => `${Math.floor(lon / NEAR[0])}/${Math.floor(lat / NEAR[1])}`, cells = new Set<string>(), areas = new Map<number, (readonly [number, number])[]>()
  for (let at = 0; at <= way.lengthM; at += 40) { const [lon, lat] = placeOn(way.shape, at, at); for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) cells.add(cell(lon + i * NEAR[0], lat + j * NEAR[1])) }
  const near = net.platforms.filter(({ shape }) => { for (let k = 0; k < shape.length; k += 2) if (cells.has(cell(shape[k]! / 1e7, shape[k + 1]! / 1e7))) return true; return false })
  for (const { kind, tracks } of near) if (kind === 'area') for (const [piece, , from, to] of tracks) areas.set(piece, [...areas.get(piece) ?? [], [from, to]])
  return near.flatMap(({ id, kind, shape, tracks }) => {
    const at = shape.map(v => v / 1e7)
    if (kind === 'area') return at.length < 6 ? [] : [{ id: `platform-${id}`, at }]
    if (at.length < 4 || tracks.some(([piece, , from, to]) => areas.get(piece)?.some(([a, b]) => a < to && b > from) === true)) return []
    // To the right of the line as it is drawn, and back on its left; an edge has the platform on the side away from its track.
    const flat = Math.cos(at[1]! * Math.PI / 180) * 111_320, count = at.length / 2, [piece] = tracks[0] ?? []
    const aside = (by: number): number[][] => Array.from({ length: count }, (_, k) => {
      const a = Math.max(0, k - 1) * 2, b = Math.min(count - 1, k + 1) * 2, x = (at[b]! - at[a]!) * flat, y = (at[b + 1]! - at[a + 1]!) * 111_200, l = Math.hypot(x, y) || 1
      return [at[k * 2]! + y / l * by / flat, at[k * 2 + 1]! - x / l * by / 111_200]
    })
    let right = HALF, left = HALF
    if (kind === 'edge' && piece !== undefined) {
      const far = (by: number): number => { const [lon, lat] = aside(by)[count >> 1]!; return net.spotsNear(lon! * 1e7, lat! * 1e7, 20, p => p === net.pieces[piece])[0]?.far ?? Infinity }
      if (far(1) > far(-1)) { right = 2 * HALF; left = 0 } else { right = 0; left = 2 * HALF }
    }
    return [{ id: `platform-${id}`, at: [...aside(right), ...aside(-left).reverse()].flat().map(v => Math.round(v * 1e7) / 1e7) }]
  })
}

/** m past rails that are run over a second time in which the way there and the way back come apart. */
const APART = 200

/** How the trip's tracks lie in the country, smooth and with heights. */
const shapeOf = (net: CountryNetwork, way: TrainWay, chains: ReadonlyArray<Chain>, line: Line, ground: GroundOf): Shape => {
  const flat = Math.cos(way.shape[0]![1] * Math.PI / 180) * 111_320, laid = chains.map(chain => layOut(net, chain, flat, ground)), round = (v: number, by: number): number => Math.round(v * by) / by
  // The same rails lie where they lay the first time; past their end the way back leaves them gently.
  const runs = new Map(laid.flatMap(({ runs, east, north, h }) => runs.map(run => [run.id, { ...run, east, north, h }] as const)))
  type Lies = readonly [number, number, number]
  const lies = (track: string, m: number): Lies => { const { from, n, step, east, north, h } = runs.get(track)!, u = Math.max(0, Math.min(n, m / step)), k = Math.min(n - 1, Math.floor(u)), f = u - k; return [east, north, h].map(row => row[from + k]! + (row[from + k + 1]! - row[from + k]!) * f) as unknown as Lies }
  for (const [c, { runs: own, at, east, north, h, starts }] of laid.entries()) {
    const places = (line.same ?? []).flatMap(s => { const run = own.findIndex(r => r.id === s.other); return run < 0 ? [] : [{ ...s, a: starts[run]! + Math.min(s.begins, s.ends), b: starts[run]! + Math.max(s.begins, s.ends), run }] }).sort((a, b) => a.a - b.a)
    if (c === 0 || places.length === 0) continue
    const off = (m: number, s: typeof places[number]): Lies => { const q = Math.max(s.a, Math.min(s.b, m)), local = q - starts[s.run]!, there = lies(s.track, s.from + (local - s.begins) / (s.ends - s.begins) * (s.to - s.from)), here = lies(s.other, local); return [0, 1, 2].map(k => there[k]! - here[k]!) as unknown as Lies }
    const moved = Array.from(at, (m): Lies => {
      const near = places.reduce((best, s) => { const far = Math.max(s.a - m, m - s.b, 0); return far < best.far ? { far, s } : best }, { far: Infinity, s: places[0]! }), t = 1 - near.far / APART
      if (t <= 0) return [0, 0, 0]
      const w = t * t * (3 - 2 * t); return off(m, near.s).map(v => v * w) as unknown as Lies
    })
    moved.forEach(([e, n, up], k) => { east[k]! += e; north[k]! += n; h[k]! += up })
  }
  return {
    step: COURSE.step, spans: (['bridge', 'tunnel'] as const).flatMap(kind => laid.flatMap(({ spans }) => spans.filter(span => span[3] === kind))), platforms: platformsOf(net, way), meets: laid.flatMap(({ meets }) => meets),
    tracks: Object.fromEntries(laid.flatMap(({ runs, east, north, h }) => runs.map(({ id, from, n }) => [id, Array.from({ length: n + 1 }, (_, i) => [round(east[from + i]! / flat, 1e7), round(north[from + i]! / 111_200, 1e7), round(h[from + i]!, 1e3)]).flat()]))),
  }
}

/** One part of it, m east and north and up, and m along that part to each place. */
const layOut = (net: CountryNetwork, { part: { way }, tracks }: Chain, flat: number, ground: GroundOf) => {
  // Every track has places at even steps, and its last one is the next one's first.
  const at: number[] = [0], runs: { readonly id: string; readonly from: number; readonly n: number; readonly step: number }[] = []; let run = 0
  for (const { id, lengthM } of tracks) {
    const n = Math.max(4, Math.round(lengthM / COURSE.step)), from = at.length - 1
    for (let k = 1; k <= n; k++) at.push(run + lengthM * k / n)
    runs.push({ id, from, n, step: lengthM / n }); run += lengthM
  }
  const places = at.map(m => placeOn(way.shape, m, m))
  const { east, north } = courseOf(Float64Array.from(places, p => p[0] * flat), Float64Array.from(places, p => p[1] * 111_200))
  const heights = new Float64Array(at.length); let k = 0, start = 0
  for (const leg of way.legs) {
    const long = Math.abs(leg.to - leg.from), end = start + long, row = ground(leg.piece), piece = net.pieces[leg.piece]!
    if (row === undefined || row.length < 2) throw new Error(`the ground's height is not known ${(start / 1_000).toFixed(1)} km from the start of this way`)
    for (; k < at.length && (at[k]! <= end || leg === way.legs.at(-1)); k++) {
      const x = Math.max(0, Math.min(1, (leg.from + Math.sign(leg.to - leg.from) * (at[k]! - start)) / piece.lengthM)) * (row.length - 1), n = Math.min(row.length - 2, Math.floor(x))
      heights[k] = row[n]! + (row[n + 1]! - row[n]!) * (x - n)
    }
    start = end
  }
  const nearest = (m: number): number => { let lo = 0, hi = at.length - 1; while (lo < hi) { const i = (lo + hi) >> 1; if (at[i]! < m) lo = i + 1; else hi = i } return lo }
  const carried = [way.bridges, way.tunnels].flatMap((all, under) => all.map(({ from, to }) => ({ from: nearest(from), to: Math.max(nearest(from), nearest(to)), under: under === 1 }))), h = heightsOf(heights, carried, COURSE.step)
  const spans: [string, number, number, 'bridge' | 'tunnel'][] = []
  for (const [kind, all] of [['bridge', way.bridges], ['tunnel', way.tunnels]] as const) for (const { from, to } of all) for (const { id, from: begins, n, step } of runs) {
    const a = Math.max(0, from - at[begins]!), b = Math.min(n * step, to - at[begins]!)
    if (b - a > 0.5) spans.push([id, Math.round(a * 10) / 10, Math.round(b * 10) / 10, kind])
  }
  const meets: [string, number][] = []; let passed = 0
  for (const leg of way.legs.slice(0, -1)) {
    passed += Math.abs(leg.to - leg.from)
    const piece = net.pieces[leg.piece]!, joint = leg.to === 0 ? piece.a : leg.to === piece.lengthM ? piece.b : undefined, run = runs.find(({ from, n }) => passed < at[from + n]!)
    if (joint !== undefined && run !== undefined && net.joints[joint]!.ends.length > 2) meets.push([run.id, Math.round((passed - at[run.from]!) * 10) / 10])
  }
  return { at, runs, east, north, h, spans, meets, starts: runs.map(({ from }) => at[from]!) }
}
