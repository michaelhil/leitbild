import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { asCountedFirst, judge, stationAt } from '../../../../scripts/railway/right-hand.ts'
import { createCountryNetwork, type Station } from '../../../engines/rail/laws/country/network.ts'
import { readCountry } from './read.ts'
import { countryRailsSchema, type JointRow } from '../../../engines/rail/laws/country/schema.ts'
import { findStation } from '../../../engines/rail/laws/country/stations.ts'
import { drawn, type Drawing } from './test-drawing.ts'
import { findWays, type TrainWay } from '../../../engines/rail/laws/country/way.ts'

const network = (drawing: Drawing) => createCountryNetwork(drawn(drawing))
const station = (net: ReturnType<typeof network>, name: string): Station => { const found = findStation(net, name); if (found.is !== 'one') throw new Error(`${name}: ${found.is}`); return found.station }
const ways = (drawing: Drawing, from: string, to: string): ReadonlyArray<TrainWay> => { const net = network(drawing), answer = findWays(net, station(net, from), station(net, to)); if (answer.is === 'none') throw new Error(answer.why); return answer.ways }
const refused = (drawing: Drawing, from: string, to: string): string => { const net = network(drawing), answer = findWays(net, station(net, from), station(net, to)); if (answer.is === 'found') throw new Error('there is a way'); return answer.why }
const rails = (drawing: Drawing, way: TrainWay): number[] => { const net = network(drawing); return [...new Set(way.legs.map(leg => net.pieces[leg.piece]!.way.id))] }
const kinds = (way: TrainWay) => way.warnings.map(warning => warning.kind)

// A line from West to East, and a branch that leaves it at points and runs on to North.
const branch: Drawing = {
  points: { w: [0, 0], p: [2_000, 0, { kind: ['switch'] }], e: [5_000, 0], b: [2_100, 4], c: [2_400, 50], d: [3_000, 250], n: [4_000, 800] },
  rails: [{ through: 'w p e', speed: 100 }, { through: 'p b c d n', speed: 80 }],
  stations: { West: [100, 10], East: [4_900, 10], North: [3_950, 780] },
}
test('points lead on both ways, but not from one leg back into the other', () => {
  const [way] = ways(branch, 'West', 'North')
  expect(rails(branch, way!)).toEqual([1, 2]); expect(way!.lengthM).toBeGreaterThan(3_900); expect(way!.lengthM).toBeLessThan(4_100)
  expect(way!.speeds.map(([at, kmh]) => [Math.round(at / 100), kmh])).toEqual([[0, 100], [19, 80]]); expect(kinds(way!)).toEqual([])
  expect(way!.shape[0]![2]).toBe(0); expect(way!.shape.at(-1)![2]).toBeCloseTo(way!.lengthM, 3)
  expect(refused({ ...branch, stations: { ...branch.stations, West: [100, 10, 'halt'] } }, 'East', 'North')).toBe('There are rails from East to North, but a train would have to turn round where there is no station.')
})

test('a train may have to turn round at a station, and it is said where', () => {
  const drawing: Drawing = { ...branch, stations: { ...branch.stations, Middle: [1_000, 10] } }, all = ways(drawing, 'East', 'North')
  expect(all.length).toBe(1); expect(all[0]!.turns.map(turn => [turn.station, Math.round(turn.at / 100)])).toEqual([['Middle', 39]])
  expect(all[0]!.warnings).toMatchObject([{ kind: 'turn', text: 'The train must turn round at Middle: it goes on the other way from there.' }])
  expect(all[0]!.legs.filter(leg => leg.turned).length).toBe(1); expect(all[0]!.stations.map(s => s.name)).toEqual(['East', 'Middle', 'North'])
})

// Two lines that cross at a small angle.
const cross = (row: JointRow = {}): Drawing => ({
  points: { a: [0, 0], x: [1_000, 0, row], b: [2_000, 0], c: [0, -270], d: [2_000, 270] }, rails: [{ through: 'a x b', speed: 100 }, { through: 'c x d', speed: 100 }],
  stations: { A: [0, 5], B: [2_000, -5], C: [0, -275], D: [2_000, 275] },
})
test('where tracks only cross, no train changes from one to the other', () => {
  expect(rails(cross({ kind: ['crossing'] }), ways(cross({ kind: ['crossing'] }), 'C', 'D')[0]!)).toEqual([2]); expect(refused(cross({ kind: ['crossing'] }), 'A', 'D')).toContain('turn round where there is no station')
  const slip = cross({ kind: ['crossing'], points: 'double_slip' }); expect(kinds(ways(slip, 'A', 'D')[0]!)).toEqual([])
})
test('where the map does not say whether they are joined, the way is given with a warning', () => {
  expect(kinds(ways(cross(), 'A', 'D')[0]!)).toEqual(['unsure']); expect(kinds(ways(cross(), 'A', 'B')[0]!)).toEqual([]); expect(kinds(ways(cross({ kind: ['crossing'], points: 'single_slip' }), 'A', 'D')[0]!)).toEqual(['unsure'])
})

// Two tracks five metres apart, joined to one track at either end.
const double = (more: { south?: object; north?: object } = {}): Drawing => ({
  points: { a: [0, 0], p: [1_000, 0, { kind: ['switch'] }], n1: [1_100, 5], n2: [5_900, 5], q: [6_000, 0, { kind: ['switch'] }], b: [7_000, 0] },
  rails: [{ through: 'a p', speed: 100 }, { through: 'p q', speed: 100, ...more.south }, { through: 'p n1 n2 q', speed: 100, ...more.north }, { through: 'q b', speed: 100 }], stations: { West: [100, 10], East: [6_900, 10] },
})
test('on double track a train keeps to the right, both ways', () => {
  expect(rails(double(), ways(double(), 'West', 'East')[0]!)).toEqual([1, 2, 4]); expect(rails(double(), ways(double(), 'East', 'West')[0]!)).toEqual([4, 3, 1]); expect(kinds(ways(double(), 'East', 'West')[0]!)).toEqual([])
})
test('what the map says trains keep to comes before the sides, and a stretch on the left is told in metres', () => {
  const left = double({ south: { prefers: 'backward' }, north: { prefers: 'forward' } }); expect(rails(left, ways(left, 'West', 'East')[0]!)).toEqual([1, 3, 4])
  const only: Drawing = { ...double(), rails: double().rails.map((rail, k) => k === 1 ? { ...rail, through: 'p s', speed: 100 } : rail), points: { ...double().points, s: [5_950, 0] } }, [way] = ways(only, 'West', 'East')
  expect(rails(only, way!)).toEqual([1, 3, 4]); expect(kinds(way!)).toEqual(['left']); expect(way!.warnings[0]!.metres).toBeGreaterThan(4_700); expect(way!.warnings[0]!.text).toStartWith('4.9 km of the way run on the left one of two tracks'); expect(way!.warnings[0]!.text).toEndWith('The map does not say there which track is for which direction.')
  const said: Drawing = { ...only, rails: only.rails.map((rail, k) => k === 2 ? { ...rail, prefers: 'backward' } : rail) }; expect(kinds(ways(said, 'West', 'East')[0]!)).toEqual(['against']); expect(kinds(ways(said, 'East', 'West')[0]!)).toEqual([])
})
test('speeds may differ by direction', () => {
  const drawing: Drawing = { ...branch, rails: [{ through: 'w p e', speed: 100, speedBackward: 70 }, branch.rails[1]!] }
  expect(ways(drawing, 'West', 'East')[0]!.speeds).toEqual([[0, 100]]); expect(ways(drawing, 'East', 'West')[0]!.speeds).toEqual([[0, 70]])
})

test('a siding is left aside even where it is shorter, and told of where there is nothing else', () => {
  const points = { a: [0, 0], p: [1_000, 0], m: [1_500, 80], q: [2_000, 0], b: [3_000, 0] } as const, stations = { West: [100, 10], East: [2_900, 10] } as const
  const loop: Drawing = { points, rails: [{ through: 'a p', speed: 100 }, { through: 'p m q', speed: 100 }, { through: 'p q', speed: 100, service: 'siding' }, { through: 'q b', speed: 100 }], stations }
  expect(rails(loop, ways(loop, 'West', 'East')[0]!)).toEqual([1, 2, 4])
  const only: Drawing = { ...loop, rails: loop.rails.filter((_, k) => k !== 1) }; expect(kinds(ways(only, 'West', 'East')[0]!)).toEqual(['siding'])
})

test('a gap in the map is not run over: it is said how far the ends are apart', () => {
  const gap: Drawing = { points: { a: [0, 0], b: [1_000, 0], c: [1_012, 0], d: [2_000, 0] }, rails: [{ through: 'a b' }, { through: 'c d' }], stations: { West: [100, 10], East: [1_900, 10] } }
  expect(refused(gap, 'West', 'East')).toBe('The rails at West and those at East do not join in the map; at the nearest there are 10 m between their ends. East is on a line of its own, 1.0 km of track.')
})
test('a line that stands apart is named: where else it goes, its narrower rails, and that it is kept for visitors', () => {
  const apart: Drawing = { points: { a: [0, 0], b: [9_000, 0], c: [9_000, 60], d: [14_000, 3_000] }, rails: [{ through: 'a b', gauge: 1435 }, { through: 'b c d', kind: 'narrow_gauge', gauge: 1067, use: 'tourism' }], stations: { West: [100, 10], Middle: [8_900, 10], Mill: [9_010, 60], Lake: [11_000, 1_190], Farm: [12_000, 1_770, 'halt'], Top: [13_900, 2_950] } }
  // The rails touch at the station, and no train goes from the one on to the other.
  for (const why of [refused(apart, 'West', 'Top'), refused(apart, 'Top', 'West')]) expect(why).toEndWith('do not join in the map. Top is on a line of its own, 5.9 km of track, with Middle, Mill, Lake and Farm, its rails 1067 mm apart and not 1435, kept for visitors.')
})
test('a gap between two stretches of one speed is filled at the end of a way too', () => {
  const [way] = ways({ points: { a: [0, 0], b: [3_000, 0], c: [6_000, 0], d: [7_000, 0], e: [10_000, 0] }, rails: [{ through: 'a b', speed: 80 }, { through: 'b c', speed: 130 }, { through: 'c d' }, { through: 'd e', speed: 130 }], stations: { West: [100, 10], East: [9_900, 10] } }, 'West', 'East')
  expect(way!.speeds.map(([at, kmh]) => [Math.round(at / 100), kmh])).toEqual([[0, 80], [29, 130]]); expect(way!.warnings.map(w => w.kind)).toEqual(['assumed'])
})
test('a stretch without a speed is named', () => {
  const drawing: Drawing = { points: { a: [0, 0], b: [2_000, 0], c: [3_200, 0], d: [6_000, 0] }, rails: [{ through: 'a b', speed: 100 }, { through: 'b c' }, { through: 'c d', speed: 80 }], stations: { West: [100, 10], East: [5_900, 10] } }, [way] = ways(drawing, 'West', 'East')
  expect(way!.speeds.map(([, kmh]) => kmh)).toEqual([100, undefined, 80]); expect(way!.warnings).toMatchObject([{ kind: 'speed', text: 'No speed is known for 1.2 km of the way, where trains keep to 50 km/h; the longest stretches are 2.5 km after West (1.2 km).' }])
})

// North and South both reach the terminus from the east; a loop of track for freight trains joins them without going there.
test('the way for passengers comes first, with its turn; the freight link stands beside it and says what it does not pass', () => {
  const drawing: Drawing = { points: { t: [0, 0], p: [1_000, 0], a: [2_000, 100], n: [8_000, 900], b: [2_000, -100], s: [8_000, -900], l1: [2_030, 0] , k1: [3_000, 230], k2: [1_990, 60] },
    rails: [{ through: 't p', speed: 60, passenger: true }, { through: 'p a n', speed: 60, passenger: true }, { through: 'p b s', speed: 60, passenger: true }], stations: { Terminus: [100, 10], North: [7_900, 890], South: [7_900, -890] } }
  // a loop west of the terminus' points, on which a train comes round without turning
  const points: Drawing['points'] = { ...drawing.points, ...Object.fromEntries(Array.from({ length: 17 }, (_, k) => { const turn = (90 + k * 11.25) * Math.PI / 180; return [`o${k}`, [1_600 + Math.cos(turn) * 400, Math.sin(turn) * 400] as const] })), u1: [2_000, 380], u2: [2_600, 270], v1: [2_000, -380], v2: [2_600, -270], a2: [3_200, 260], b2: [3_200, -260] }
  const looped: Drawing = { ...drawing, points, rails: [drawing.rails[0]!, { through: 'p a a2 n', speed: 60, passenger: true }, { through: 'p b b2 s', speed: 60, passenger: true }, { through: `a2 u2 u1 ${Array.from({ length: 17 }, (_, k) => `o${k}`).join(' ')} v1 v2 b2`, speed: 60, use: 'freight' }] }, all = ways(looped, 'North', 'South')
  expect(all.map(way => rails(looped, way))).toEqual([[2, 1, 3], [2, 4, 3]]); expect(kinds(all[0]!)).toEqual(['turn'])
  // Real minutes decide between the two, not what a siding or a wrong track counts for in the choice of a way.
  const slow = ways({ ...looped, rails: looped.rails.map((rail, k) => k === 0 ? { ...rail, speed: 7, prefers: 'backward' } : rail) }, 'North', 'South'); expect(slow.map(way => rails(looped, way))).toEqual([[2, 1, 3], [2, 4, 3]])
  // On a long trip the two are nearly the same, and the one without a turn is offered all the same.
  const far = { ...looped, points: { ...looped.points, n: [90_000, 900], s: [90_000, -900] } as Drawing['points'], stations: { ...looped.stations, North: [89_900, 899] as const, South: [89_900, -899] as const } }; expect(ways(far, 'North', 'South').map(way => way.turns.length)).toEqual([1, 0])
  expect(all[1]!.warnings[0]).toMatchObject({ kind: 'misses', text: 'This way does not pass Terminus.' }); expect(kinds(all[1]!)).toContain('freight'); expect(all[1]!.warnings.find(w => w.kind === 'freight')!.text).toContain('are for freight trains, by the map')
})

test('where the map knows passenger trains on one of two tracks, they run on the other too', () => {
  const one = double({ north: { passenger: true } }), known: Drawing = { ...one, rails: one.rails.map((rail, k) => k === 0 || k === 3 ? { ...rail, passenger: true } : rail) }
  const [east] = ways(known, 'West', 'East'), [west] = ways(known, 'East', 'West')
  expect(rails(known, east!)).toEqual([1, 2, 4]); expect(kinds(east!)).toEqual([]); expect(rails(known, west!)).toEqual([4, 3, 1]); expect(kinds(west!)).toEqual([])
})
test('a few hundred metres without a known passenger train are a gap in the map, not a link for freight trains', () => {
  // straight on with a stretch no passenger train is known on, or round by a slow line for passengers
  const gap = (to: number): Drawing => ({ points: { a: [0, 0], p: [1_000, 0], x: [3_000, 0], y: [to, 0], q: [8_000, 0], b: [9_000, 0], l1: [3_000, 500], l2: [6_000, 500] },
    rails: [{ through: 'a p', speed: 100, passenger: true }, { through: 'p x', speed: 100, passenger: true }, { through: 'x y', speed: 100 }, { through: 'y q', speed: 100, passenger: true }, { through: 'p l1 l2 q', speed: 40, passenger: true }, { through: 'q b', speed: 100, passenger: true }], stations: { West: [100, 10], East: [8_900, 10] } })
  const short = ways(gap(3_400), 'West', 'East'), long = ways(gap(5_000), 'West', 'East')
  expect(rails(gap(3_400), short[0]!)).toEqual([1, 2, 3, 4, 6]); expect(short[0]!.warnings).toMatchObject([{ kind: 'freight', text: 'On 400 m of the way the map knows of no passenger train: 3.1 km after West (400 m).' }])
  expect(rails(gap(5_000), long[0]!)).toEqual([1, 5, 6]); expect(kinds(long[0]!)).toEqual([])
})

test('platforms, crossings, tunnels and stops along the way are told as the train runs', () => {
  const drawing: Drawing = { points: { a: [0, 0], x: [1_000, 0, { kind: ['level'], barrier: 'half' }], s: [2_000, 0, { kind: ['stop'], name: 'Middle' }], t: [3_000, 0], u: [4_000, 0], b: [5_000, 0] }, rails: [{ through: 'a x', speed: 100 }, { through: 'x s t', speed: 100, track: '2' }, { through: 't u', speed: 100, tunnel: 'yes' }, { through: 'u b', speed: 100 }],
    stations: { West: [100, 10], Middle: [2_000, 300, 'halt'], East: [4_900, 10] }, platforms: [{ rail: 1, side: 'left', from: 850, to: 990, ref: '2' }] }
  const [out] = ways(drawing, 'West', 'East'), [back] = ways(drawing, 'East', 'West')
  expect(out!.stations.map(s => [s.name, Math.round(s.at / 100)])).toEqual([['West', 0], ['Middle', 19], ['East', 48]]); expect(out!.stations[1]).toMatchObject({ track: '2', platform: { ref: '2', side: 'left', lengthM: 140 } }); expect(back!.stations[1]).toMatchObject({ platform: { side: 'right' } })
  expect(out!.crossings).toMatchObject([{ kind: 'level', barrier: 'half' }]); expect(out!.crossings[0]!.at).toBeCloseTo(900, 0); expect(back!.crossings[0]!.at).toBeCloseTo(3_900, 0); expect(out!.tunnels.map(t => [Math.round(t.from / 100), Math.round(t.to / 100)])).toEqual([[29, 39]])
})

test('a station is found by name, by another name and by code; a name that fits several is answered with all', () => {
  const file = drawn({ points: { a: [0, 0], b: [9_000, 0] }, rails: [{ through: 'a b' }], stations: { 'Øvre Dal': [100, 10], Nes: [3_000, 10], Vik: [6_000, 10], Far: [6_000, 900] } })
  const net = createCountryNetwork({ ...file, stations: file.stations.flatMap(row => row.name === 'Nes' ? [row, { ...row, id: 90, at: [row.at[0] + 200_000, row.at[1]] as [number, number] }] : row.name === 'Vik' ? [{ ...row, names: ['Vika'], code: 'VIK' }] : [row]) })
  expect(findStation(net, 'øvre-dal')).toMatchObject({ is: 'one', station: { name: 'Øvre Dal' } }); expect(findStation(net, 'Vika')).toMatchObject({ is: 'one' }); expect(findStation(net, 'Nes')).toMatchObject({ is: 'several', stations: [{ id: 2 }, { id: 90 }] })
  expect(findStation(net, 'Nes Stasjon')).toMatchObject({ is: 'several' }); expect(findStation(net, 'Øvre Dal stasjon')).toMatchObject({ is: 'one', station: { name: 'Øvre Dal' } })
  expect(findStation(net, 'Dal')).toEqual({ is: 'none', like: ['Øvre Dal'] }); expect(findStation(net, 'Far')).toEqual({ is: 'none', like: [] })   // no rail near it
})
test('the same question has the same answer', () => { expect(ways(double(), 'East', 'West')).toEqual(ways(double(), 'East', 'West')) })
test('a file that says something else is refused', () => {
  const file = drawn(double())
  expect(() => countryRailsSchema.parse({ ...file, form: 2 })).toThrow(); expect(() => countryRailsSchema.parse({ ...file, ways: [{ ...file.ways[0]!, colour: 'red' }] })).toThrow(); expect(() => countryRailsSchema.parse({ ...file, pieces: [[0, 0, 99]] })).toThrow('piece 0 names a way or a joint that is not there')
})

test('the file Synergon makes is read: its own example, by its mark', async () => {
  // Made by apps/synergon/worlds/norway/bake/rails.ts from the tiny extract of its test, which holds the same mark.
  const text = await Bun.file(new URL('./example.rails.json', import.meta.url)).text()
  expect(new Bun.CryptoHasher('sha256').update(text).digest('hex')).toBe('9a71cd04ddc1b3b1272e57ba4ec7b2c016363387c3a3d3fadda51813588cb1ed')
  const net = await readCountry(join(import.meta.dir, 'example.rails.json')), found = findStation(net, 'badji')
  expect(net.source.date).toBe('2026-10-08'); expect(net.knowsPassengers).toBe(true); expect(found).toMatchObject({ is: 'one', station: { name: 'Øvre', code: 'OVR' } })
  expect(net.platformsAt(1)).toMatchObject([{ side: 'left', ref: '1;2' }])
})
test('two tracks are judged as they were counted before: in metres on the left, outside the thousand metres round either station', () => {
  const net = network(double()), one = { near: 'West', at: [10.0018, 60] as [number, number] }, other = { near: 'East', at: [10.1235, 60] as [number, number] }, a = stationAt(net, one, 1), b = stationAt(net, other, 2)
  const answer = findWays(net, a, b); if (answer.is === 'none') throw new Error(answer.why)
  const right = judge(net, answer.ways[0]!, a, b); expect(right.leftM).toBe(0); expect(right.judgedM).toBeGreaterThan(4_500); expect(right.outM).toBeGreaterThan(0)
  // the same way run on the other of the two tracks
  const wrong = net.pieces.map((piece, k) => ({ piece, k })).filter(({ piece }) => [1, 3, 4].includes(piece.way.id)).map(({ piece, k }) => ({ piece: k, back: false, from: 0, to: piece.lengthM, turned: false })), left = judge(net, { ...answer.ways[0]!, legs: wrong }, a, b); expect(left.judgedM).toBeGreaterThan(4_500); expect(left.leftM).toBe(left.judgedM)
})
test('the count that decides sees a crossover as a main track, as the first one did, and nothing else changed', () => {
  const file = drawn(double()), given = { ...file, ways: file.ways.map((way, k) => k === 0 ? { ...way, service: 'crossover' } : k === 1 ? { ...way, service: 'siding' } : way) }, seen = asCountedFirst(given)
  expect(seen.ways[0]!.service).toBeUndefined(); expect(seen.ways.slice(1)).toEqual(given.ways.slice(1)); expect(seen.pieces).toEqual(given.pieces)
})
