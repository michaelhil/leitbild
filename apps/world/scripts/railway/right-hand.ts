// Counts, for the same 44 pairs of neighbouring stations as on 24 December 2026, whether trains keep to the right where there are two tracks.
//   bun scripts/railway/right-hand.ts <the country's rails.json>
// The definition is that of the count before it, written down before counting, and does not change: each pair is run both ways, from any main track
// within 70 m of the one station's building to any within 70 m of the other's. Looked at every 10 m: another main track 3.3 to 8 m to one side only
// makes two tracks. Left out is what lies within 1,000 m of either building. A run counts with at least 500 m of two tracks, and is on the right with
// at most 200 m of them on the left; a pair passes if all its runs that count do. The goal is 90 % of the pairs that count.
// The way of a run is, as it was then, the quickest by the rule, without a turn; and a crossover, which the squares did not name, is a main track as it
// was then. This first count decides. The two after it are told beside it: crossovers no main tracks, as the finder has it, and the way the finder gives first.
import { z } from 'zod'
import { createCountryNetwork, farBetween, placeAt, type CountryNetwork, type Station } from '../../src/engines/rail/laws/country/network.ts'
import { countryRailsSchema, type CountryRails } from '../../src/engines/rail/laws/country/schema.ts'
import { search } from '../../src/engines/rail/laws/country/search.ts'
import { describe, findWays, type TrainWay } from '../../src/engines/rail/laws/country/way.ts'
import pairsFile from './right-hand-pairs.json'

const NEAR = 70, OUT = 1_000, COUNTS = 500, LEFT = 200, GOAL = 0.9
const place = z.object({ near: z.string(), at: z.tuple([z.number(), z.number()]) }).strict()
const { pairs } = z.object({ about: z.string(), pairs: z.array(z.object({ a: place, b: place }).strict()).length(44) }).strict().parse(pairsFile)
type Place = z.infer<typeof place>

export const stationAt = (net: CountryNetwork, { near, at }: Place, id: number): Station => {
  const lon = Math.round(at[0] * 1e7), lat = Math.round(at[1] * 1e7)
  return { id, kind: 'station', name: near, names: [], code: undefined, lon, lat, spots: net.spotsNear(lon, lat, NEAR, piece => piece.main) }
}
export interface Judged { readonly judgedM: number; readonly leftM: number; readonly outM: number; readonly outLeftM: number }
/** Metres on two tracks, and of them on the left, outside and inside the part left out. */
export const judge = (net: CountryNetwork, way: TrainWay, from: Station, to: Station): Judged => {
  const sum = { judgedM: 0, leftM: 0, outM: 0, outLeftM: 0 }
  for (const leg of way.legs) for (const look of net.sides(leg.piece * 2 + (leg.back ? 1 : 0))) {
    if (look.side === undefined || look.at < Math.min(leg.from, leg.to) || look.at > Math.max(leg.from, leg.to)) continue
    const [lon, lat] = placeAt(net.pieces[leg.piece]!, look.at), out = Math.min(farBetween(lon, lat, from.lon, from.lat), farBetween(lon, lat, to.lon, to.lat)) <= OUT
    if (out) { sum.outM += 10; if (look.side === 'left') sum.outLeftM += 10 } else { sum.judgedM += 10; if (look.side === 'left') sum.leftM += 10 }
  }
  return sum
}

/** The file as the first count saw the rails: without the word that a way is a crossover. */
export const asCountedFirst = (file: CountryRails): CountryRails => ({ ...file, ways: file.ways.map(({ service, ...way }) => service === undefined || service === 'crossover' ? way : { ...way, service }) })

const count = (net: CountryNetwork, title: string, ask: (from: Station, to: Station) => TrainWay | string): void => {
  const all = { judgedM: 0, leftM: 0, outM: 0, outLeftM: 0 }, failed: string[] = [], silent: string[] = [], none: string[] = [], turned: string[] = []
  let counted = 0, passed = 0, runs = 0
  pairs.forEach(({ a, b }, k) => {
    const one = stationAt(net, a, k * 2 + 1), other = stationAt(net, b, k * 2 + 2), missing: string[] = []; let counts = false, right = true
    for (const [from, to] of [[one, other], [other, one]] as const) {
      const way = ask(from, to), name = `${from.name} to ${to.name}`
      if (typeof way === 'string') { missing.push(`${name}: ${way}`); continue }
      const judged = judge(net, way, from, to)
      for (const key of ['judgedM', 'leftM', 'outM', 'outLeftM'] as const) all[key] += judged[key]
      if (way.turns.length > 0) turned.push(name)
      if (judged.judgedM < COUNTS) continue
      counts = true; runs++
      if (judged.leftM > LEFT) { right = false; failed.push(`${name}, ${judged.leftM} of ${judged.judgedM} m: ${way.warnings.find(warning => warning.kind === 'left')?.text ?? 'only where tracks part'}`) }
    }
    none.push(...missing)
    // a pair one cannot run between does not pass, and is not left out of the count either
    if (counts || missing.length > 0) { counted++; if (right && missing.length === 0) passed++ } else silent.push(`${a.near} and ${b.near}`)
  })
  console.log(`\n${title}\n${passed} of ${counted} pairs on the right: ${counted === 0 ? 'none counts' : `${(100 * passed / counted).toFixed(1)} % (goal ${100 * GOAL} %, ${passed >= GOAL * counted ? 'met' : 'missed'})`}; ${runs} runs count`)
  console.log(`of ${(all.judgedM / 1_000).toFixed(1)} km on two tracks ${(all.leftM / 1_000).toFixed(1)} on the left; left out ${(all.outM / 1_000).toFixed(1)} km, ${(all.outLeftM / 1_000).toFixed(1)} of them on the left`)
  for (const [head, lines] of [['On the left:', failed], ['No way:', none], ['With a turn:', turned], ['Too little on two tracks to count:', silent]] as const) if (lines.length > 0) console.log(`${head}\n  ${lines.join('\n  ')}`)
}

if (import.meta.main) {
  const path = process.argv[2]
  if (path === undefined) { console.error('bun scripts/railway/right-hand.ts <the country\'s rails.json>'); process.exit(1) }
  const file = countryRailsSchema.parse(await Bun.file(path).json()), net = createCountryNetwork(file)
  const quickest = (on: CountryNetwork) => (from: Station, to: Station): TrainWay | string => { const found = search(on, from.spots, to.spots, { passengers: 'any', turns: false }); return found === undefined ? 'no way without a turn' : describe(on, found) }
  console.log(`${net.source.name}, ${net.source.date}, made by ${net.builder}. On the packed squares it was 38 of 44, 86.4 %.`)
  const first = createCountryNetwork(asCountedFirst(file))
  count(first, 'THIS ONE DECIDES. The quickest way by the rule, as counted before:', quickest(first))
  count(net, 'The same, crossovers no main tracks:', quickest(net))
  count(net, 'The way the finder gives first:', (from, to) => { const answer = findWays(net, from, to); return answer.is === 'none' ? answer.why : answer.ways[0]! })
}
