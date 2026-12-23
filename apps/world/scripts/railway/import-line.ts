// Makes a line of the railway plugin from OpenStreetMap's rails and a recipe. The recipe names the switches a station's
// tracks run between; lengths, bends, speeds and level crossings are the map's; signals and sections come by the plugin's
// own rule (line/build.ts). Run it from apps/world with a file of the area's rails, as Overpass gives it:
//   bun scripts/railway/import-line.ts <map.json>
// The query: way[railway=rail]->.r; node(w.r)->.n; (.r;); out body; .n out body;
import { z } from 'zod'
import { buildLine, type LineDraft } from '../../src/plugins/railway/line/build.ts'
import { lineSchema, type Line, type Track } from '../../src/plugins/railway/line/schema.ts'
import { sarpsborgHalden } from './sarpsborg-halden.ts'

/** A piece of track between two nodes of the map, by the way it takes through a third where there are several. */
export interface Stretch { readonly from: number; readonly to: number; readonly through?: number }
export interface StationRecipe {
  readonly id: string; readonly label: string; readonly code: string
  /** Its kilometre, as the map's stopping place gives it. */
  readonly km: number
  readonly tracks: ReadonlyArray<Stretch & { readonly number: string }>
  /** Short pieces between two sets of points. */
  readonly joints?: ReadonlyArray<Stretch & { readonly id: string }>
  /** Each set of points with its three tracks: a number or joint of this station, or `line` for the open line. */
  readonly points: ReadonlyArray<{ readonly opens: 'down' | 'up'; readonly stem: string; readonly main: string; readonly side: string }>
}
export interface LineRecipe {
  readonly id: string; readonly label: string; readonly about: string
  /** The node whose kilometre is known; all others are measured from it. */
  readonly known: { readonly node: number; readonly km: number }
  readonly stations: ReadonlyArray<StationRecipe>
  readonly between: ReadonlyArray<Stretch>
  /** km/h where the map has no speed and none stands before it on the same track. */
  readonly kmhUnknown: number
}

const mapSchema = z.object({ osm3s: z.object({ timestamp_osm_base: z.string() }), elements: z.array(z.union([
  z.object({ type: z.literal('node'), id: z.number(), lat: z.number(), lon: z.number(), tags: z.record(z.string(), z.string()).optional() }),
  z.object({ type: z.literal('way'), id: z.number(), nodes: z.array(z.number()), tags: z.record(z.string(), z.string()).optional() }),
])) })
export type RailMap = z.infer<typeof mapSchema>
type Node = Extract<RailMap['elements'][number], { type: 'node' }>
interface Step { readonly to: number; readonly m: number; readonly kmh: number | undefined }

/** Metres between two near places on the earth's ellipsoid. */
const metres = (a: Node, b: Node): number => {
  const lat = (a.lat + b.lat) / 2 * Math.PI / 180
  const north = 111_132.92 - 559.82 * Math.cos(2 * lat) + 1.175 * Math.cos(4 * lat), east = 111_412.84 * Math.cos(lat) - 93.5 * Math.cos(3 * lat)
  return Math.hypot((b.lon - a.lon) * east, (b.lat - a.lat) * north)
}

const railsOf = (map: RailMap) => {
  const nodes = new Map<number, Node>(), steps = new Map<number, Step[]>()
  for (const e of map.elements) if (e.type === 'node') nodes.set(e.id, e)
  const node = (id: number): Node => nodes.get(id) ?? (() => { throw new Error(`the map has no node ${id}`) })()
  for (const way of map.elements) if (way.type === 'way' && way.tags?.railway === 'rail') way.nodes.slice(1).forEach((b, n) => {
    const a = way.nodes[n]!, m = metres(node(a), node(b)), said = Number(way.tags?.maxspeed), kmh = Number.isInteger(said) && said > 0 ? said : undefined
    for (const [x, to] of [[a, b], [b, a]] as const) steps.set(x, [...(steps.get(x) ?? []), { to, m, kmh }])
  })
  /** The shortest way along the rails, as its nodes. */
  const shortest = (from: number, to: number): number[] => {
    const best = new Map([[from, 0]]), back = new Map<number, number>(), open = new Set([from])
    while (open.size > 0) {
      const at = [...open].reduce((a, b) => best.get(a)! <= best.get(b)! ? a : b)
      if (at === to) break
      open.delete(at)
      for (const s of steps.get(at) ?? []) if (best.get(at)! + s.m < (best.get(s.to) ?? Infinity)) { best.set(s.to, best.get(at)! + s.m); back.set(s.to, at); open.add(s.to) }
    }
    const way = [to]
    while (way[0] !== from) { const before = back.get(way[0]!); if (before === undefined) throw new Error(`no rails lead from ${from} to ${to}`); way.unshift(before) }
    return way
  }
  const lay = ({ from, to, through }: Stretch, kmhUnknown: number): Pick<Track, 'lengthM' | 'shape' | 'speeds'> & { readonly nodes: ReadonlyMap<number, number> } => {
    const way = through === undefined ? shortest(from, to) : [...shortest(from, through), ...shortest(through, to).slice(1)]
    if (new Set(way).size !== way.length) throw new Error(`the way from ${from} to ${to} through ${through} runs back over itself`)
    const at = new Map([[from, 0]]), shape: Track['shape'] = [], speeds: Track['speeds'] = []
    let m = 0
    way.forEach((id, n) => {
      if (n > 0) {
        const step = steps.get(way[n - 1]!)!.find(s => s.to === id)!, kmh = step.kmh ?? speeds.at(-1)?.[1] ?? kmhUnknown
        if (speeds.at(-1)?.[1] !== kmh) speeds.push([tenth(m), kmh])
        m += step.m
      }
      at.set(id, tenth(m)); shape.push([sixth(node(id).lon), sixth(node(id).lat), tenth(m)])
    })
    return { lengthM: tenth(m), shape, speeds, nodes: at }
  }
  return { node, lay }
}
const tenth = (m: number): number => Math.round(m * 10) / 10
const sixth = (deg: number): number => Math.round(deg * 1e6) / 1e6

/** Crossings with lights or barriers; two within this many metres are one, such as a road and the path beside it. */
const ONE_CROSSING = 25
const guarded = (tags: Node['tags']): boolean => tags?.railway === 'level_crossing' && (['half', 'full', 'yes'].includes(tags['crossing:barrier'] ?? '') || tags['crossing:light'] === 'yes')

export const lineFrom = (map: RailMap, recipe: LineRecipe): Line => {
  const rails = railsOf(map), tracks: Track[] = [], points: LineDraft['points'] = [], crossings: LineDraft['crossings'] = []
  const kms = new Map([[recipe.known.node, recipe.known.km]])
  /** Lays a track, unless nothing it touches has its kilometre yet. */
  const add = (id: string, stretch: Stretch, more: Partial<Track>): boolean => {
    const { nodes, ...laid } = rails.lay(stretch, recipe.kmhUnknown)
    // Its kilometre follows from any node on it whose own is known already.
    const met = [...nodes].find(([node]) => kms.has(node))
    if (met === undefined) return false
    const km = kms.get(met[0])! - met[1] / 1_000
    for (const [node, at] of nodes) if (!kms.has(node)) kms.set(node, km + at / 1_000)
    tracks.push({ id, km: Math.round(km * 10_000) / 10_000, ...laid, ...more })
    for (const [node, at] of nodes) {
      const { tags } = rails.node(node), had = crossings.at(-1)
      if (!guarded(tags) || had?.track === id && at - had.at < ONE_CROSSING) continue
      crossings.push({ id: `crossing-${node}`, label: tags?.name ?? `the crossing at km ${(km + at / 1_000).toFixed(1)}`, track: id, at })
    }
    return true
  }
  recipe.stations.forEach((s, n) => {
    const named = (what: string, opens: 'down' | 'up'): string => what === 'line' ? `${recipe.stations[opens === 'down' ? n - 1 : n]!.id}-${recipe.stations[opens === 'down' ? n : n + 1]!.id}` : `${s.id}-${what}`
    let left = [...s.tracks.map(t => () => add(`${s.id}-${t.number}`, t, { station: s.id, number: t.number })), ...(s.joints ?? []).map(j => () => add(`${s.id}-${j.id}`, j, { station: s.id }))]
    while (left.length > 0) {
      const after = left.filter(lay => !lay())
      if (after.length === left.length) throw new Error(`a track at ${s.label} meets nothing whose kilometre is known`)
      left = after
    }
    const count = { down: 0, up: 0 }
    for (const p of s.points) {
      const side = p.opens === 'down' ? 'n' : 's', number = ++count[p.opens]
      points.push({ id: `${s.id}-p${number}${side}`, label: `points ${number}${side} at ${s.label}`, station: s.id, opens: p.opens, stem: named(p.stem, p.opens), main: named(p.main, p.opens), side: named(p.side, p.opens) })
    }
    const on = recipe.between[n]
    if (on !== undefined && !add(named('line', 'up'), on, {})) throw new Error(`the line on from ${s.label} does not begin there`)
  })
  return lineSchema.parse(buildLine({
    id: recipe.id, label: recipe.label, about: `${recipe.about} Map of ${map.osm3s.timestamp_osm_base.slice(0, 10)}.`,
    attribution: 'Tracks © OpenStreetMap contributors, ODbL.',
    stations: recipe.stations.map(({ id, label, code, km }) => ({ id, label, code, km })), tracks, points, crossings,
  }))
}

/** One track, signal or section to a line, so that a change can be read. */
export const written = (line: Line): string => `{\n${Object.entries(line).map(([key, value]) => `  ${JSON.stringify(key)}: ${Array.isArray(value) ? `[\n${value.map(one => `    ${JSON.stringify(one)}`).join(',\n')}\n  ]` : JSON.stringify(value)}`).join(',\n')}\n}\n`

if (import.meta.main) {
  const file = process.argv[2]
  if (file === undefined) throw new Error('Say which file holds the map: bun scripts/railway/import-line.ts <map.json>')
  const line = lineFrom(mapSchema.parse(await Bun.file(file).json()), sarpsborgHalden)
  await Bun.write(new URL('../../src/plugins/railway/line/sarpsborg-halden.json', import.meta.url), written(line))
  for (const t of line.tracks) console.log(`${t.id.padEnd(20)} km ${t.km.toFixed(3)}  ${t.lengthM} m  ${t.speeds.map(([at, kmh]) => `${kmh}@${Math.round(at)}`).join(' ')}`)
  for (const c of line.crossings) console.log(`${c.label}: ${c.track} ${c.at} m`)
  for (const s of line.signals) console.log(`${s.label} ${s.kind} ${s.direction} ${s.track} ${Math.round(s.at)}`)
}
