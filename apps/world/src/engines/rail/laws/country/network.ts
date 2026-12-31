import type { CountryRails, JointRow, WayRow } from './schema.ts'

/**
 * The country's rails as something a train can be led over. A piece runs from joint `a` to joint `b`; to run it the one way
 * or the other is a `run`: twice its number, and one more for backwards. Metres are measured on the ground.
 */
export interface Piece {
  readonly way: WayRow
  readonly a: number; readonly b: number
  /** Longitude and latitude in ten-millionths of a degree, in turn, and the metres to each place. */
  readonly line: ReadonlyArray<number>; readonly at: ReadonlyArray<number>
  readonly lengthM: number
  /** Not a siding, a yard, a spur or a crossover. */
  readonly main: boolean
}
export interface Joint { readonly id: number; readonly lon: number; readonly lat: number; readonly row: JointRow; readonly ends: ReadonlyArray<PieceEnd> }
/** A piece and which end of it: 0 its `a`, 1 its `b`. */
export type PieceEnd = readonly [piece: number, end: 0 | 1]
/** A place on a piece, metres from its `a` end, and how far that is from what it was looked up for. */
export interface Spot { readonly piece: number; readonly at: number; readonly far: number }
export interface Station { readonly id: number; readonly kind: string; readonly name: string | undefined; readonly names: ReadonlyArray<string>; readonly code: string | undefined; readonly lon: number; readonly lat: number; readonly spots: ReadonlyArray<Spot> }
export interface PlatformAt { readonly id: number; readonly ref: string | undefined; readonly lengthM: number; readonly side: 'left' | 'right'; readonly from: number; readonly to: number }

export const LIMITS = {
  /** Degrees a train can bend at a joint, and the metres its heading there is taken over. */
  bend: 30, headingM: 12,
  /** m between the middles of two tracks that make a double track. */
  besideM: [3.3, 8] as const,
  /** Degrees two such tracks may differ in direction. */
  besideDegrees: 12,
  /** m from one look at the neighbours to the next. */
  lookM: 10,
  /** m from a station's own place to a track that belongs to it, and to a stopping place of its name. */
  stationM: 100, stopM: 2_000,
} as const

const RAD = Math.PI / 180, FLAT = 0.0066943799901414
/** Metres east and north from a to b, on the WGS 84 ellipsoid, flat about the middle of the two. */
export const step = (aLon: number, aLat: number, bLon: number, bLat: number): readonly [number, number] => {
  const s = Math.sin((aLat + bLat) / 2 * RAD / 1e7), w = 1 - FLAT * s * s, n = 6_378_137 / Math.sqrt(w)
  return [(bLon - aLon) * RAD / 1e7 * n * Math.sqrt(1 - s * s), (bLat - aLat) * RAD / 1e7 * n * (1 - FLAT) / w]
}
export const farBetween = (aLon: number, aLat: number, bLon: number, bLat: number): number => Math.hypot(...step(aLon, aLat, bLon, bLat))
const degrees = (east: number, north: number): number => Math.atan2(north, east) / RAD
/** Degrees between two directions, 0 to 180. */
export const between = (a: number, b: number): number => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d }

/** Finds what lies near a place, of things put in by their place. */
const grid = <T>() => {
  const LON = 3_000, LAT = 1_500, cells = new Map<number, T[]>(), key = (i: number, j: number): number => j * 2_000_000 + i
  return {
    put: (lon: number, lat: number, thing: T): void => { const k = key(Math.floor(lon / LON), Math.floor(lat / LAT)), cell = cells.get(k); if (cell === undefined) cells.set(k, [thing]); else cell.push(thing) },
    /** All within so many metres, and some beyond. */
    near: function* (lon: number, lat: number, metres: number): Generator<T> {
      const [east, north] = step(lon, lat, lon + LON, lat + LAT), di = Math.ceil(metres / east), dj = Math.ceil(metres / north), i = Math.floor(lon / LON), j = Math.floor(lat / LAT)
      for (let a = -di; a <= di; a++) for (let b = -dj; b <= dj; b++) yield* cells.get(key(i + a, j + b)) ?? []
    },
  }
}
interface Look { readonly lon: number; readonly lat: number; readonly heading: number; readonly piece: number; readonly at: number }

const pieceOf = (file: CountryRails, row: ReadonlyArray<number>): Piece => {
  const way = file.ways[row[0]!]!, a = row[1]!, b = row[2]!, line: number[] = [file.joints[a]![1], file.joints[a]![2]]
  for (let k = 3; k < row.length; k += 2) line.push(line[k - 3]! + row[k]!, line[k - 2]! + row[k + 1]!)
  line.push(file.joints[b]![1], file.joints[b]![2])
  const at = [0]
  for (let k = 2; k < line.length; k += 2) at.push(at[k / 2 - 1]! + farBetween(line[k - 2]!, line[k - 1]!, line[k]!, line[k + 1]!))
  return { way, a, b, line, at, lengthM: at.at(-1)!, main: way.service === undefined }
}
/** The place of a piece so many metres from its `a` end. */
export const placeAt = (piece: Piece, at: number): readonly [lon: number, lat: number] => {
  let lo = 0, hi = piece.at.length - 1
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (piece.at[mid]! <= at) lo = mid; else hi = mid }
  const long = piece.at[hi]! - piece.at[lo]!, share = long > 0 ? Math.max(0, Math.min(1, (at - piece.at[lo]!) / long)) : 0
  return [piece.line[lo * 2]! + (piece.line[hi * 2]! - piece.line[lo * 2]!) * share, piece.line[lo * 2 + 1]! + (piece.line[hi * 2 + 1]! - piece.line[lo * 2 + 1]!) * share]
}

export type CountryNetwork = ReturnType<typeof createCountryNetwork>
export const createCountryNetwork = (file: CountryRails) => {
  const pieces = file.pieces.map(row => pieceOf(file, row)), ends: PieceEnd[][] = file.joints.map(() => [])
  pieces.forEach((piece, k) => { ends[piece.a]!.push([k, 0]); ends[piece.b]!.push([k, 1]) })
  const joints: Joint[] = file.joints.map((row, k) => ({ id: row[0], lon: row[1], lat: row[2], row: row[3] ?? {}, ends: ends[k]! }))

  /** The direction in which a piece leaves its joint; none where it has no length. */
  const leaves = pieces.map((piece): readonly [number | undefined, number | undefined] => {
    if (piece.lengthM < 0.01) return [undefined, undefined]
    const m = Math.min(LIMITS.headingM, piece.lengthM), n = piece.line.length, a = placeAt(piece, m), b = placeAt(piece, piece.lengthM - m)
    return [degrees(...step(piece.line[0]!, piece.line[1]!, ...a)), degrees(...step(piece.line[n - 2]!, piece.line[n - 1]!, ...b))]
  })
  /** Degrees a train bends that comes out of one end and goes on into another; 0 is straight on. */
  const bend = (from: PieceEnd, to: PieceEnd): number => {
    const a = leaves[from[0]]![from[1]], b = leaves[to[0]]![to[1]]
    return a === undefined || b === undefined ? 0 : 180 - between(a, b)
  }

  // What lies beside each main track, looked at every ten metres: 1 another to its right, 2 to its left, 3 on both sides.
  const looks: Look[] = [], first: number[] = [], near = grid<Look>()
  pieces.forEach((piece, k) => {
    first.push(looks.length)
    let q = 1
    for (let at = LIMITS.lookM / 2; at <= piece.lengthM; at += LIMITS.lookM) {
      while (q < piece.at.length - 1 && piece.at[q]! < at) q++
      const [lon, lat] = placeAt(piece, at), look = { lon, lat, piece: k, at, heading: degrees(...step(piece.line[q * 2 - 2]!, piece.line[q * 2 - 1]!, piece.line[q * 2]!, piece.line[q * 2 + 1]!)) }
      looks.push(look); near.put(lon, lat, look)
    }
  })
  first.push(looks.length)
  /** Of each piece, at how many looks a main track lies beside it that passenger trains are known on. */
  const known = new Uint32Array(pieces.length)
  const besides = Uint8Array.from(looks, look => {
    if (!pieces[look.piece]!.main) return 0
    const sin = Math.sin(look.heading * RAD), cos = Math.cos(look.heading * RAD); let is = 0, passengers = false
    for (const other of near.near(look.lon, look.lat, LIMITS.besideM[1] + LIMITS.lookM / 2)) {
      if (other.piece === look.piece || !pieces[other.piece]!.main) continue
      const turned = between(look.heading, other.heading)
      if (turned > LIMITS.besideDegrees && turned < 180 - LIMITS.besideDegrees) continue
      const [east, north] = step(look.lon, look.lat, other.lon, other.lat), right = east * sin - north * cos, along = Math.abs(east * cos + north * sin)
      if (along > LIMITS.lookM / 2 + 0.1 || Math.abs(right) < LIMITS.besideM[0] || Math.abs(right) > LIMITS.besideM[1]) continue
      is |= right > 0 ? 1 : 2
      if (pieces[other.piece]!.way.passenger === true) passengers = true
    }
    if (passengers) known[look.piece]!++
    return is
  })
  /** What a train on this run sees every ten metres: metres from the piece's `a` end, and whether it is on the left or the right one of two tracks. */
  const sides = (run: number): ReadonlyArray<{ readonly at: number; readonly side: 'left' | 'right' | undefined }> => {
    const k = run >> 1, back = (run & 1) === 1, all = []
    for (let q = first[k]!; q < first[k + 1]!; q++) { const is = besides[q]!; all.push({ at: looks[q]!.at, side: is !== 1 && is !== 2 ? undefined : (is === 1) !== back ? 'left' as const : 'right' as const }) }
    return back ? all.reverse() : all
  }
  /** Whether passenger trains are known on a piece, or on the main track beside most of it: the map's lists of passenger lines often name only one of two tracks. */
  const passengers = (k: number): boolean => pieces[k]!.way.passenger === true || known[k]! * 2 > first[k + 1]! - first[k]!
  /** The share of a run that lies on the wrong track of two: by what the map says trains keep to, or else by the sides. */
  const wrong = Float64Array.from({ length: pieces.length * 2 }, (_, run) => {
    const piece = pieces[run >> 1]!, back = (run & 1) === 1
    if (piece.way.prefers === 'forward') return back ? 1 : 0
    if (piece.way.prefers === 'backward') return back ? 0 : 1
    const all = sides(run)
    return all.length === 0 ? 0 : all.filter(look => look.side === 'left').length / all.length
  })

  /** The nearest place of every piece within so many metres. */
  const spotsNear = (lon: number, lat: number, metres: number, only: (piece: Piece) => boolean = () => true): Spot[] => {
    const best = new Map<number, Spot>(), seen = new Set<number>()
    for (const look of near.near(lon, lat, metres + LIMITS.lookM)) seen.add(look.piece)
    for (const k of seen) {
      const piece = pieces[k]!
      if (!only(piece)) continue
      for (let q = 1; q < piece.at.length; q++) {
        const [dx, dy] = step(piece.line[q * 2 - 2]!, piece.line[q * 2 - 1]!, piece.line[q * 2]!, piece.line[q * 2 + 1]!), [x, y] = step(piece.line[q * 2 - 2]!, piece.line[q * 2 - 1]!, lon, lat)
        const u = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy || 1))), far = Math.hypot(x - dx * u, y - dy * u)
        if (far <= metres && far < (best.get(k)?.far ?? Infinity)) best.set(k, { piece: k, at: piece.at[q - 1]! + (piece.at[q]! - piece.at[q - 1]!) * u, far })
      }
    }
    return [...best.values()].sort((a, b) => a.piece - b.piece)
  }
  const stops = new Map<string, number[]>()
  joints.forEach((joint, k) => { if (joint.row.kind?.includes('stop') === true && joint.row.name !== undefined) stops.set(joint.row.name, [...stops.get(joint.row.name) ?? [], k]) })
  const stations: Station[] = file.stations.map(row => {
    const [lon, lat] = row.at, spots = new Map(spotsNear(lon, lat, LIMITS.stationM).map(spot => [spot.piece, spot]))
    for (const k of row.name === undefined ? [] : stops.get(row.name) ?? []) {
      const joint = joints[k]!, far = farBetween(lon, lat, joint.lon, joint.lat)
      if (far <= LIMITS.stopM) for (const [piece, end] of joint.ends) if (!spots.has(piece)) spots.set(piece, { piece, at: end === 0 ? 0 : pieces[piece]!.lengthM, far })
    }
    return { id: row.id, kind: row.kind, name: row.name, names: row.names ?? [], code: row.code, lon, lat, spots: [...spots.values()].sort((a, b) => a.piece - b.piece) }
  })
  const platforms = new Map<number, PlatformAt[]>()
  for (const row of file.platforms) for (const [piece, side, from, to] of row.tracks) platforms.set(piece, [...platforms.get(piece) ?? [], { id: row.id, ref: row.ref, lengthM: row.long, side, from, to }])
  return {
    source: file.source, builder: file.builder, pieces, joints, stations, bend, sides, wrong, passengers, spotsNear,
    /** The platforms as the map draws them: some as areas, some as a line along them or their edge. */
    platforms: file.platforms,
    /** Whether the map tells of any passenger train where it runs; if not, nothing can be said of a track that none is known on. */
    knowsPassengers: file.ways.some(way => way.passenger === true),
    platformsAt: (piece: number): ReadonlyArray<PlatformAt> => platforms.get(piece) ?? [],
  }
}
