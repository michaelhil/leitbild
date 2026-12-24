import type { CountryNetwork } from '../country/network.ts'
import { RAILWAY_REACH } from '../country/source.ts'
import { RULE } from '../country/search.ts'
import type { TrainWay } from '../country/way.ts'
import { buildLine, entrySignals, RULES } from './build.ts'
import { COURSE, courseOf, heightsOf } from './course.ts'
import type { Line, Track } from './schema.ts'
import type { Shape } from './shape.ts'
import { wordOf } from './word.ts'

/**
 * A line cut out of a country's railway for one trip: the tracks a train takes from one station to another, as a single
 * chain without points. What the map says is taken as it is; signals and sections stand by our rule (build.ts). Metres rise
 * the way the trip runs, and kilometres are counted from where it begins.
 */
export const TRIP = {
  /** m a trip may be long: more than the longest way there is, Stavanger to Bodø, which is 1,860 km and laid in two seconds. */
  most: 2_000_000,
  /** m of track before a platform and past it that belong to the station; the exit signal stands a little past the platform's end. */
  before: 60, past: RULES.exitBefore + 10,
  /** m a station's track has at least. */
  track: 400,
  /** m of platform a halt has at least. */
  halt: 20,
  /** m within which places where a road crosses the rails are one level crossing. */
  crossing: 30,
} as const

/** Heights of the ground along the pieces of the country file, m: evenly from a piece's one end to its other. */
export type GroundOf = (piece: number) => ArrayLike<number> | undefined
export interface Trip { readonly line: Line; readonly shape: Shape }

interface Stop { readonly id: string; readonly label: string; readonly kind: string; readonly at: number; readonly number: string; readonly from: number; readonly to: number; readonly platform: readonly [number, number] | undefined }

/** What of a row of values, each good from its place on, lies between two places, counted from the first. */
const cut = <T>(row: ReadonlyArray<readonly [number, T]>, from: number, to: number): [number, T][] =>
  row.filter(([at], k) => at < to && (row[k + 1]?.[0] ?? Infinity) > from).map(([at, value]) => [Math.max(0, at - from), value])

export const cutTrip = (net: CountryNetwork, way: TrainWay, ground: GroundOf): Trip => {
  const ends = [way.stations.find(s => s.at <= 1), way.stations.filter(s => s.at >= way.lengthM - 1).at(-1)], title = `${ends[0]?.name ?? 'the start'} to ${ends[1]?.name ?? 'the end'}`
  if (way.turns.length > 0) throw new Error(`${title}: the train must turn round at ${way.turns.map(turn => turn.station).join(' and ')}, and a trip cannot do that yet`)
  if (way.lengthM > TRIP.most) throw new Error(`${title}: ${Math.round(way.lengthM / 1_000)} km; a trip is at most ${TRIP.most / 1_000} km long`)

  // Stations are the places with a platform on the way; the first and the last are stations whatever they have.
  const words = new Map<string, number>()
  const stops: Stop[] = way.stations.filter(s => (s.kind === 'station' || s.kind === 'halt') && (s.platform !== undefined || ends.includes(s))).map(s => {
    const word = wordOf(s.name), many = (words.get(word) ?? 0) + 1; words.set(word, many)
    const half = TRIP.track / 2, middle = s.platform === undefined ? s.at : (s.platform.from + s.platform.to) / 2
    let from = Math.min(middle - half, (s.platform?.from ?? s.at) - TRIP.before), to = Math.max(middle + half, (s.platform?.to ?? s.at) + TRIP.past)
    if (s === ends[0]) { from = 0; to = Math.max(to, TRIP.track) }
    if (s === ends[1]) { to = way.lengthM; from = Math.min(from, way.lengthM - TRIP.track) }
    return { id: many === 1 ? word : `${word}-${many}`, label: s.name, kind: s.kind, at: Math.max(from, Math.min(to, s.at)), number: s.track ?? '1', from: Math.max(0, from), to: Math.min(way.lengthM, to), platform: s.platform === undefined ? undefined : [s.platform.from, s.platform.to] }
  })
  const first = stops[0], last = stops.at(-1)
  if (first === undefined || last === undefined || first === last) throw new Error(`${title}: it does not begin and end at a station`)

  const speeds = way.speeds.map(([at, kmh]) => [at, Math.max(5, Math.min(250, Math.round(kmh ?? RULE.unknownKmh)))] as const)
  /** Level crossings with barriers, those of one road together. */
  const roads: number[] = []
  for (const { at, barrier } of way.crossings) if (barrier !== undefined && barrier !== 'no' && (roads.length === 0 || at - roads.at(-1)! > TRIP.crossing)) roads.push(at)

  const round = (m: number): number => Math.round(m * 100) / 100
  const trackOf = (id: string, from: number, to: number, more: Partial<Track> = {}): Track => {
    const between = way.shape.filter(([, , at]) => at > from + 0.5 && at < to - 0.5)
    return { id, km: from / 1_000, lengthM: round(to - from), shape: [placeOn(way.shape, from, 0), ...between.map(([lon, lat, at]) => [lon, lat, round(at - from)] as [number, number, number]), placeOn(way.shape, to, round(to - from))], speeds: cut(speeds, from, to).map(([at, kmh]) => [round(at), kmh]), ...more }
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
  if (kept.at(-1) !== last) throw new Error(`${title}: the two are too close together for signals between them`)

  const tracks: Track[] = [], joints: { from: string; to: string }[] = []
  kept.forEach((stop, k) => {
    if (k > 0) tracks.push(openLine(kept[k - 1]!, stop))
    tracks.push(trackOf(`${stop.id}-${wordOf(stop.number)}`, stop.from, stop.to, { station: stop.id, number: stop.number.slice(0, 8), ...(stop.platform === undefined ? {} : { platform: [round(Math.max(0, stop.platform[0] - stop.from)), round(Math.min(stop.to, stop.platform[1]) - stop.from)] }) }))
  })
  tracks.forEach((track, k) => { if (k > 0) joints.push({ from: tracks[k - 1]!.id, to: track.id }) })
  const starts: number[] = []; for (const track of tracks) starts.push((starts.at(-1) ?? 0) + (starts.length === 0 ? 0 : tracks[starts.length - 1]!.lengthM))
  const crossings = roads.map((at, k) => {
    const n = starts.filter(start => start <= at).length - 1, after = kept.filter(s => s.at <= at).at(-1) ?? first
    return { id: `crossing-${k + 1}`, label: `Crossing ${((at - after.at) / 1_000).toFixed(1)} km past ${after.label}`, track: tracks[n]!.id, at: round(Math.min(tracks[n]!.lengthM, at - starts[n]!)) }
  })
  // Where there is no room for signals trains stop all the same, at the platform beside the track it lies along.
  const halts = stops.flatMap(({ id, label, at, platform }) => {
    if (platform === undefined || kept.some(s => s.id === id)) return []
    const n = starts.filter(start => start <= (platform[0] + platform[1]) / 2).length - 1, { id: track, lengthM } = tracks[n]!, from = round(Math.max(0, platform[0] - starts[n]!)), to = round(Math.min(lengthM, platform[1] - starts[n]!))
    return to - from < TRIP.halt ? [] : [{ id, label, km: at / 1_000, track, platform: [from, to] as [number, number] }]
  })
  const line = buildLine({
    id: `${first.id}-${last.id}`.slice(0, 61), label: `${first.label} to ${last.label}`,
    about: `The tracks a train takes from ${first.label} to ${last.label}, ${(way.lengthM / 1_000).toFixed(0)} km, cut from the map of ${net.source.date}. Only these tracks: no points, no trains that pass on another. Signals and sections are placed by our rule, not as in reality.${way.warnings.map(warning => ` ${warning.text}`).join('')}`,
    attribution: `${net.source.credit}, ${net.source.licence}.`, stations: kept.map(({ id, label, at }) => ({ id, label, km: at / 1_000 })), ...(halts.length === 0 ? {} : { halts }), tracks, points: [], joints, crossings,
  })
  return { line, shape: shapeOf(net, way, tracks, ground) }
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

/** How the trip's tracks lie in the country, smooth and with heights. */
const shapeOf = (net: CountryNetwork, way: TrainWay, tracks: ReadonlyArray<Track>, ground: GroundOf): Shape => {
  // Every track has places at even steps, and its last one is the next one's first.
  const at: number[] = [0], runs: { readonly id: string; readonly from: number; readonly n: number; readonly step: number }[] = []; let run = 0
  for (const { id, lengthM } of tracks) {
    const n = Math.max(4, Math.round(lengthM / COURSE.step)), from = at.length - 1
    for (let k = 1; k <= n; k++) at.push(run + lengthM * k / n)
    runs.push({ id, from, n, step: lengthM / n }); run += lengthM
  }
  const flat = Math.cos(way.shape[0]![1] * Math.PI / 180) * 111_320, places = at.map(m => placeOn(way.shape, m, m))
  const { east, north } = courseOf(Float64Array.from(places, p => p[0] * flat), Float64Array.from(places, p => p[1] * 111_200))
  const heights = new Float64Array(at.length); let k = 0, start = 0
  for (const leg of way.legs) {
    const long = Math.abs(leg.to - leg.from), end = start + long, row = ground(leg.piece), piece = net.pieces[leg.piece]!
    if (row === undefined || row.length < 2) throw new Error(`the ground's heights are known only between ${RAILWAY_REACH}; this way has none ${(start / 1_000).toFixed(1)} km from its start`)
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
  const round = (v: number, by: number): number => Math.round(v * by) / by
  return {
    step: COURSE.step, spans, platforms: platformsOf(net, way),
    tracks: Object.fromEntries(runs.map(({ id, from, n }) => [id, Array.from({ length: n + 1 }, (_, i) => [round(east[from + i]! / flat, 1e7), round(north[from + i]! / 111_200, 1e7), round(h[from + i]!, 1e3)]).flat()])),
  }
}
