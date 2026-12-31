import { step } from '../../../engines/rail/laws/country/network.ts'
import { countryRailsSchema, type CountryRails, type JointRow, type WayRow } from '../../../engines/rail/laws/country/schema.ts'

/** For tests: a small railway drawn in metres east and north, as the country's file would hold it. */
export interface Drawing {
  readonly points: Readonly<Record<string, readonly [east: number, north: number, row?: JointRow]>>
  /** Each rail through its points; the inner ones that other rails or things use become joints. */
  readonly rails: ReadonlyArray<Partial<WayRow> & { readonly through: string }>
  readonly stations: Readonly<Record<string, readonly [east: number, north: number, kind?: string]>>
  readonly platforms?: ReadonlyArray<{ readonly rail: number; readonly side: 'left' | 'right'; readonly from: number; readonly to: number; readonly ref?: string; readonly kind?: 'area' | 'line' | 'edge'; readonly drawn?: ReadonlyArray<readonly [east: number, north: number]> }>
}
const LON = 100_000_000, LAT = 600_000_000, east = 1 / step(LON, LAT, LON + 1, LAT)[0], north = 1 / step(LON, LAT, LON, LAT + 1)[1]
const placed = (e: number, n: number): [number, number] => [LON + Math.round(e * east), LAT + Math.round(n * north)]

export const drawn = ({ points, rails, stations, platforms = [] }: Drawing): CountryRails => {
  const paths = rails.map(rail => rail.through.split(' ')), uses = new Map<string, number>()
  for (const path of paths) path.forEach((name, k) => uses.set(name, (uses.get(name) ?? 0) + (k > 0 && k < path.length - 1 ? 1 : 2)))
  const names = Object.keys(points).filter(name => (uses.get(name) ?? 0) > 1 || points[name]![2] !== undefined), pieces: number[][] = [], starts: number[] = []
  paths.forEach((path, way) => {
    let a = 0, run = 0, began = 0
    const far = (k: number): number => Math.hypot(points[path[k]!]![0] - points[path[k - 1]!]![0], points[path[k]!]![1] - points[path[k - 1]!]![1])
    for (let k = 1; k < path.length; k++) {
      run += far(k)
      if (!names.includes(path[k]!)) continue
      const row = [way, names.indexOf(path[a]!), names.indexOf(path[k]!)]; let was = placed(points[path[a]!]![0], points[path[a]!]![1])
      for (const name of path.slice(a + 1, k)) { const here = placed(points[name]![0], points[name]![1]); row.push(here[0] - was[0], here[1] - was[1]); was = here }
      pieces.push(row); starts.push(began); began = run; a = k
    }
  })
  /** The piece of a rail on which a platform lies, and from where to where on it. */
  const along = ({ rail, side, from, to }: { rail: number; side: string; from: number; to: number }) => { const piece = pieces.flatMap((row, k) => row[0] === rail && starts[k]! <= from ? [k] : []).at(-1)!; return [piece, side, from - starts[piece]!, to - starts[piece]!] }
  return countryRailsSchema.parse({
    form: 1, about: 'Drawn for a test.', source: { name: 'a drawing', date: '2026-10-08', licence: 'none', credit: 'none' }, builder: 'a test', says: { main: {}, leftOut: {}, notRead: [] },
    ways: rails.map(({ through: _, ...row }, k) => ({ id: k + 1, kind: 'rail', ...row })),
    joints: names.map((name, k) => { const [e, n, row] = points[name]!; return row === undefined ? [k + 1, ...placed(e, n)] : [k + 1, ...placed(e, n), row] }), pieces,
    stations: Object.entries(stations).map(([name, [e, n, kind]], k) => ({ id: k + 1, kind: kind ?? 'station', name, at: placed(e, n) })),
    platforms: platforms.map((p, k) => ({ id: k + 1, kind: p.kind ?? 'line', long: p.to - p.from, shape: (p.drawn ?? []).flatMap(([e, n]) => placed(e, n)), ...(p.ref === undefined ? {} : { ref: p.ref }), tracks: [along(p)] })),
  })
}
