// Shows the ways a train can take between two stations of a country's railway file, station by station, with the track used.
//   bun scripts/railway/way.ts <the country's rails.json> <from> <to> [--pieces <file>]
// The file gets the numbers of the pieces of all the ways shown, for the tool that looks up the heights along them (Synergon's bake/rail-heights.ts).
import { type CountryNetwork } from '../../src/engines/rail/laws/country/network.ts'
import { readCountry } from '../../src/plugins/railway/country/read.ts'
import { findStation } from '../../src/engines/rail/laws/country/stations.ts'
import { findWays, type TrainWay } from '../../src/engines/rail/laws/country/way.ts'

/** m to either side of a station that are looked at by hand. */
const ROUND = 1_000
const [path, fromName, toName] = process.argv.slice(2)
if (path === undefined || fromName === undefined || toName === undefined) { console.error('bun scripts/railway/way.ts <the country\'s rails.json> <from> <to>'); process.exit(1) }

const station = (net: CountryNetwork, name: string) => {
  const found = findStation(net, name)
  if (found.is === 'one') return found.station
  console.error(found.is === 'several' ? `${name} fits several: ${found.stations.map(s => `${s.name} (${s.kind}, ${s.lat / 1e7}, ${s.lon / 1e7})`).join('; ')}` : `No station ${name} at a track.${found.like.length > 0 ? ` Did you mean ${found.like.join(', ')}?` : ''}`); process.exit(1)
}
const show = (net: CountryNetwork, way: TrainWay, title: string): void => {
  console.log(`\n${title}: ${(way.lengthM / 1_000).toFixed(1)} km, ${(way.runningS / 60).toFixed(0)} min running; fastest ${Math.max(0, ...way.speeds.map(([, kmh]) => kmh ?? 0))} km/h; tunnels ${(way.tunnels.reduce((s, t) => s + t.to - t.from, 0) / 1_000).toFixed(1)} km; ${way.crossings.filter(c => c.kind === 'level').length} road crossings`)
  for (const warning of way.warnings) console.log(`  ! ${warning.text}`)
  // every ten metres of the way: which side, and on which way of the map
  const looks: { at: number; side: string | undefined; id: number }[] = []; let run = 0
  for (const leg of way.legs) {
    for (const look of net.sides(leg.piece * 2 + (leg.back ? 1 : 0))) if (look.at >= Math.min(leg.from, leg.to) && look.at <= Math.max(leg.from, leg.to)) looks.push({ at: run + Math.abs(look.at - leg.from), side: look.side, id: net.pieces[leg.piece]!.way.id })
    run += Math.abs(leg.to - leg.from)
  }
  console.log('      km  station                     track  platform            1 km round it: left / right of two tracks, map way')
  for (const s of way.stations) {
    const round = looks.filter(look => Math.abs(look.at - s.at) <= ROUND), here = looks.reduce<typeof looks[number] | undefined>((b, look) => b === undefined || Math.abs(look.at - s.at) < Math.abs(b.at - s.at) ? look : b, undefined)
    console.log(`  ${(s.at / 1_000).toFixed(1).padStart(6)}  ${s.name.slice(0, 26).padEnd(26)}  ${(s.track ?? '?').padEnd(5)}  ${(s.platform === undefined ? 'none drawn' : `${s.platform.side}, ${s.platform.lengthM.toFixed(0)} m`).padEnd(18)}  ${round.filter(l => l.side === 'left').length * 10} / ${round.filter(l => l.side === 'right').length * 10} m, ${here?.id ?? '?'}`)
  }
  const at = (m: number): string => { const p = way.shape.find(([, , q]) => q >= m) ?? way.shape.at(-1)!; return `${p[1].toFixed(5)}, ${p[0].toFixed(5)}` }
  for (const warning of way.warnings) if (warning.kind === 'left' || warning.kind === 'unsure') for (const p of warning.places) console.log(`  ${warning.kind} at km ${(p.from / 1_000).toFixed(2)} to ${(p.to / 1_000).toFixed(2)}: ${at((p.from + p.to) / 2)}`)
}

const t0 = performance.now(), net = await readCountry(path), t1 = performance.now(), from = station(net, fromName), to = station(net, toName), answer = findWays(net, from, to)
console.log(`${net.source.name}, ${net.source.date}. Read in ${(t1 - t0).toFixed(0)} ms, asked in ${(performance.now() - t1).toFixed(0)} ms.`)
if (answer.is === 'none') { console.log(answer.why); process.exit(2) }
const file = process.argv.indexOf('--pieces')
if (file > 0) await Bun.write(process.argv[file + 1]!, JSON.stringify([...new Set(answer.ways.flatMap(way => way.legs.map(leg => leg.piece)))].sort((a, b) => a - b)))
answer.ways.forEach((way, k) => show(net, way, k === 0 ? `${from.name} to ${to.name}` : `Another way`))
