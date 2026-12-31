// Asks for the way between every two neighbouring stations of a country's railway file, both ways, and tells where the way offered first looks wrong.
//   bun scripts/railway/neighbours.ts <the country's rails.json>
// Neighbours: of a station's eight nearest, those the quickest way without a turn leads to past no other station. A way looks wrong if it turns or takes
// more than half as long again though that quickest one is no freight link, or if it runs more than 200 m against the direction the map gives a track,
// or where the map gives none, on the left one of two tracks, further than 1,000 m from both stations.
import { createCountryNetwork, farBetween, placeAt } from '../../src/engines/rail/laws/country/network.ts'
import { countryRailsSchema } from '../../src/engines/rail/laws/country/schema.ts'
import { passengersOn, search } from '../../src/engines/rail/laws/country/search.ts'
import { describe, findWays, type TrainWay } from '../../src/engines/rail/laws/country/way.ts'

const NEAREST = 8, LINK = 1_000, LEFT = 200, OUT = 1_000, LONGER = 1.5
const path = process.argv[2]
if (path === undefined) { console.error('bun scripts/railway/neighbours.ts <the country\'s rails.json>'); process.exit(1) }
const net = createCountryNetwork(countryRailsSchema.parse(await Bun.file(path).json()))
const all = net.stations.filter(s => (s.kind === 'station' || s.kind === 'halt') && s.name !== undefined && s.spots.some(spot => net.pieces[spot.piece]!.main))
const stations = all.filter((s, k) => !all.slice(0, k).some(o => o.name === s.name && farBetween(o.lon, o.lat, s.lon, s.lat) < 1_000))
const freightM = (way: TrainWay): number => way.legs.reduce((sum, leg) => sum + (passengersOn(net, leg.piece) === 'freight' ? Math.abs(leg.to - leg.from) : 0), 0)
const lines = { turn: [] as string[], long: [] as string[], against: [] as string[], left: [] as string[], none: [] as string[] }; let runs = 0, km = 0, againstM = 0, leftM = 0
for (const from of stations) {
  const near = stations.filter(s => s !== from).map(s => ({ s, far: farBetween(from.lon, from.lat, s.lon, s.lat) })).sort((a, b) => a.far - b.far).slice(0, NEAREST)
  for (const { s: to } of near) {
    const main = (s: typeof to) => s.spots.filter(spot => net.pieces[spot.piece]!.main), found = search(net, main(from), main(to), { passengers: 'any', turns: false })
    if (found === undefined) continue
    const quick = describe(net, found)
    if (quick.stations.some(s => (s.kind === 'station' || s.kind === 'halt') && s.name !== from.name && s.name !== to.name)) continue
    const answer = findWays(net, from, to), name = `${from.name} to ${to.name}`; runs++
    if (answer.is === 'none') { lines.none.push(`${name}: ${answer.why}`); continue }
    const way = answer.ways[0]!; km += way.lengthM / 1_000
    if (freightM(quick) < LINK) {
      if (way.turns.length > 0) lines.turn.push(`${name}: ${(way.lengthM / 1_000).toFixed(1)} km with a turn at ${way.turns.map(t => t.station).join(', ')}, against ${(quick.lengthM / 1_000).toFixed(1)} km`)
      else if (way.runningS > LONGER * quick.runningS) lines.long.push(`${name}: ${(way.lengthM / 1_000).toFixed(1)} km, ${(way.runningS / 60).toFixed(0)} min, against ${(quick.lengthM / 1_000).toFixed(1)} km, ${(quick.runningS / 60).toFixed(0)} min`)
    }
    let against = 0, left = 0
    for (const leg of way.legs) {
      const { prefers } = net.pieces[leg.piece]!.way
      for (const look of net.sides(leg.piece * 2 + (leg.back ? 1 : 0))) {
        if (look.at < Math.min(leg.from, leg.to) || look.at > Math.max(leg.from, leg.to)) continue
        const [lon, lat] = placeAt(net.pieces[leg.piece]!, look.at)
        if (Math.min(farBetween(lon, lat, from.lon, from.lat), farBetween(lon, lat, to.lon, to.lat)) <= OUT) continue
        if (prefers === 'forward' || prefers === 'backward') { if ((prefers === 'forward') === leg.back) against += 10 } else if (look.side === 'left') left += 10
      }
    }
    againstM += against; leftM += left
    if (against > LEFT) lines.against.push(`${name}: ${against} m`)
    if (left > LEFT) lines.left.push(`${name}: ${left} m`)
  }
}
console.log(`${stations.length} stations, ${runs} runs between neighbours, ${km.toFixed(0)} km; ${(againstM / 1_000).toFixed(1)} km against the map's direction, ${(leftM / 1_000).toFixed(1)} km on the left where it gives none`)
for (const [head, list] of [['With a turn that is not needed', lines.turn], ['Much longer than needed', lines.long], ['Against the map\'s direction', lines.against], ['On the left', lines.left], ['No way', lines.none]] as const) console.log(`\n${head}: ${list.length}\n  ${list.join('\n  ')}`)
