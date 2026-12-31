import { expect, test } from 'bun:test'
import type { IsoTimestamp, OperationalObject } from '../../../core/model/index.ts'
import { railwayOf } from '../../../engines/rail/laws/country/source.ts'
import { drawn, type Drawing } from '../country/test-drawing.ts'
import { createRailwayRuntimeAdapter } from '../runtime.ts'
import { createRailwaySceneSupport } from '../scene.ts'
import { BEGIN, dispatcherOf, driveASecond, driverOf, openSession, type Session } from '../test-session.ts'
import { norway } from '../../../engines/rail/laws/engine/country.ts'
import { markOfLine } from '../run/run.ts'
import { trackView, type SightView } from '../../../engines/rail/laws/run/sight.ts'
import { createLines, type LineInUse, type Lines } from '../../../engines/rail/laws/line/lines.ts'
import { stationWordOf, wordOf } from '../../../engines/rail/laws/line/word.ts'

// Eighteen kilometres of double track from Vest by Ås and a halt to Øst, with a tunnel, a bridge and a road; the lower track is the right one towards Øst. The branch to Nord leaves the wrong way.
const country: Drawing = {
  points: {
    a: [0, 0], p: [1_000, 0, { kind: ['switch'] }], u: [1_100, 5], t1: [2_000, 0], t2: [5_000, 0], x: [8_000, 0], h: [8_400, 0], r: [9_000, 0, { kind: ['level'], barrier: 'full' }], r2: [9_010, 0, { kind: ['foot'], barrier: 'full' }],
    b1: [11_000, 0], b2: [11_120, 0], v: [15_900, 5], q: [16_000, 0, { kind: ['switch'] }], w: [17_000, 0, { kind: ['switch'] }], z: [18_000, 0], n1: [16_900, 4], n2: [16_500, 60], n: [15_000, 330],
  },
  rails: [
    { through: 'a p', speed: 80, track: '3A' }, { through: 'p t1', speed: 130 }, { through: 't1 t2', speed: 200, tunnel: 'yes' }, { through: 't2 x h', speed: 200, track: '2' }, { through: 'h r r2 b1', speed: 130 }, { through: 'b1 b2', speed: 130, bridge: 'yes' },
    { through: 'b2 q', speed: 130 }, { through: 'p u v q', speed: 100 }, { through: 'q w z', track: '1' }, { through: 'w n1 n2 n', speed: 40 },
  ],
  stations: { Vest: [200, 10], Ås: [8_200, 10], Haug: [9_600, 10, 'halt'], Øst: [17_800, 10], Nord: [15_050, 330] },
  platforms: [{ rail: 0, side: 'right', from: 100, to: 300, ref: '3A' }, { rail: 3, side: 'left', from: 3_100, to: 3_300 }, { rail: 4, side: 'right', from: 1_150, to: 1_250 }, { rail: 8, side: 'right', from: 700, to: 900 }],
}
const rails = JSON.stringify(drawn(country)), sha256 = new Bun.CryptoHasher('sha256').update(rails).digest('hex')
/** The ground rises from 10 m to 100 m and carries a hill of 150 m over the tunnel. */
const heights = (more: object = {}): string => {
  const { pieces } = JSON.parse(rails) as { pieces: number[][] }, hill = [1_000, ...Array.from({ length: 28 }, () => 15_000), 1_000]
  return JSON.stringify({ form: 1, about: 'Made up.', of: { date: '2026-10-08', sha256 }, credit: 'Heights: none', every: 10, pieces: pieces.map((row, k) => [k, ...(row[0] === 2 ? hill : Array.from({ length: 30 }, () => 1_000))]), ...more })
}
const linesOf = (edition = 'one', files: Readonly<Record<string, string>> = { 'rails.json': rails, 'rail-heights.json': heights() }): Lines => createLines(edition, () => railwayOf(async name => files[name]!, edition))
const trip = (from: string, to: string, lines = linesOf()): Promise<LineInUse> => lines.open({ trip: { from, to, map: lines.edition } })

interface Shown { readonly trains: Record<string, { readonly motion: { readonly speed: number; readonly head: { readonly track: string; readonly at: number } } }>; readonly incidents: unknown[] }
const stateOf = (r: Session): Shown => (r.state() as { railway: Shown }).railway
const trainOf = async (r: Session): Promise<Shown['trains'][string]> => { await r.runtime.checkpoint!(); return stateOf(r).trains['train-1']! }
const NUMBERS = { length: 105.5, mass: 230, 'turning-parts': 1.05, power: 4_500, pull: 240, 'top-speed': 200, 'standing-drag': 1.5, 'rolling-drag': 0.013, 'air-drag': 0.00039, 'service-brake': 0.9, 'emergency-brake': 1.25, 'brake-build-up': 3, 'emergency-build-up': 1.5 }
const scene = async (lines: Lines, set: object, train: object): Promise<OperationalObject[]> => {
  const support = createRailwaySceneSupport(lines), objects: OperationalObject[] = []
  for (const thing of [{ id: 'line', as: 'railway-line', inForce: set }, { id: 'train-1', as: 'train', inForce: { ...NUMBERS, direction: 'down', ...train } }]) objects.push(...(await support.make!({ ...thing, is: thing.as, set: {} } as never, { at: BEGIN as IsoTimestamp, objects } as never)).objects ?? [])
  support.validateInitialObjects!(objects, {} as never, BEGIN as never, []); return objects
}

test('a trip has the stations on its way, the tracks\' own numbers, speeds and crossings', async () => {
  const { line } = (await trip('Vest', 'Øst')).net
  expect(line.label).toBe('Vest to Øst'); expect(line.points).toEqual([]); expect(line.signals[0]).toMatchObject({ id: 'vest-s3a', label: 'Vest S3A' }); expect(line.stations.map(s => s.id)).toEqual(['vest', 'as', 'ost'])
  expect(line.tracks.map(t => t.id)).toEqual(['vest-3a', 'vest-as', 'as-2', 'as-ost', 'ost-1']); expect(line.tracks.reduce((sum, t) => sum + t.lengthM, 0)).toBeCloseTo(17_600, 0)
  // One road with a path beside it is one crossing; where the map has no speed, it is the rule's.
  expect(line.crossings.length).toBe(1); expect(line.crossings[0]!.label).toBe('Crossing 0.8 km past Ås'); expect(line.tracks.at(-1)!.speeds).toEqual([[0, 50]])
  expect(line.about).toContain('No speed is known for 1.8 km'); expect(line.attribution).toContain('Heights: none.')
})
test('its shape is a railway\'s: even in the tunnel, whatever hill is over it, and its tracks meet', async () => {
  const { net: { line }, shape } = await trip('Vest', 'Øst')
  expect(shape.spans.map(([track, from, to, kind]) => [track, Math.round(to - from), kind])).toEqual([['as-ost', 120, 'bridge'], ['vest-as', 3_000, 'tunnel']])
  for (const [k, t] of line.tracks.entries()) {
    const at = shape.tracks[t.id]!, up = Array.from({ length: at.length / 3 }, (_, n) => at[n * 3 + 2]!)
    for (const h of up) expect(h).toBeWithin(9.9, 10.1)
    if (k > 0) expect(at.slice(0, 3)).toEqual(shape.tracks[line.tracks[k - 1]!.id]!.slice(-3))
  }
})
test('the page is told where other rails of the map meet those of the trip, and not where the map only draws on', async () => {
  const files = { 'rails.json': JSON.stringify(drawn({ points: { a: [0, 0], m: [2_000, 0], p: [5_000, 0], z: [9_000, 0], s: [5_400, 60] }, rails: [{ through: 'a m', speed: 130 }, { through: 'm p', speed: 130 }, { through: 'p z', speed: 130 }, { through: 'p s', speed: 40 }], stations: { Vest: [200, 10], Øst: [8_800, 10] } })) }
  const { net, shape } = await trip('Vest', 'Øst', linesOf('one', { ...files, 'rail-heights.json': heights({ of: { date: '2026-10-08', sha256: new Bun.CryptoHasher('sha256').update(files['rails.json']).digest('hex') } }) })), { gaps, tracks } = trackView(net, shape, norway)
  expect(gaps).toHaveLength(1); const [track, m] = gaps[0]!, on = net.line.tracks.findIndex(t => t.id === track), run = net.line.tracks.slice(0, on).reduce((sum, t) => sum + t.lengthM, m), all = net.line.tracks.reduce((sum, t) => sum + t.lengthM, 0)
  expect(m).toBeLessThan(tracks[track]!.long); expect(run / all).toBeWithin(0.4, 0.7)
})
test('the platforms near the way are told as areas: as they are drawn, a line made as wide as one, and an edge away from its track', async () => {
  const at = (rail: number, more: object) => ({ rail, side: 'right' as const, from: 100, to: 300, ...more })
  const files = { 'rails.json': JSON.stringify(drawn({ ...country, platforms: [
    at(0, { kind: 'area', drawn: [[100, -2], [300, -2], [300, -8], [100, -8]] }), at(0, { kind: 'edge', drawn: [[120, -2], [280, -2]] }), at(8, { from: 700, to: 900, kind: 'edge', drawn: [[16_700, -2], [16_900, -2]] }),
    at(4, { from: 1_150, to: 1_250, drawn: [[10_150, -4], [10_250, -4]] }), at(9, { kind: 'area', drawn: [[15_100, 330], [15_200, 330], [15_200, 336]] }),
  ] })) }, of = { date: '2026-10-08', sha256: new Bun.CryptoHasher('sha256').update(files['rails.json']).digest('hex') }
  const { shape, net } = await trip('Vest', 'Øst', linesOf('one', { ...files, 'rail-heights.json': heights({ of }) })), flat = shape.tracks['vest-3a']![1]!
  const across = (shape.platforms ?? []).map(({ id, at }) => { const north = at.filter((_, k) => k % 2 === 1).map(v => (v - flat) * 111_400); return [id, Math.round(Math.max(...north)), Math.round(Math.min(...north))] })
  expect(across).toEqual([['platform-1', -2, -8], ['platform-3', -2, -6], ['platform-4', -2, -6]]); expect(trackView(net, shape, norway).floors[0]).toMatchObject({ id: 'platform-1', up: 0.76, aside: 1.7 })
})
test('a short stretch without a speed takes the one that is the same on both sides, and the map\'s silence is told; a long one and one between two speeds stay careful', async () => {
  const points = { a: [0, 0], b: [3_000, 0], c: [4_000, 0], d: [7_000, 0], e: [10_000, 0], f: [12_000, 0], g: [13_000, 0], z: [16_000, 0] } as const
  const files = { 'rails.json': JSON.stringify(drawn({ points, rails: [{ through: 'a b', speed: 130 }, { through: 'b c' }, { through: 'c d', speed: 130 }, { through: 'd e' }, { through: 'e f', speed: 130 }, { through: 'f g' }, { through: 'g z', speed: 100 }], stations: { Vest: [200, 10], Øst: [15_800, 10] } })) }
  const of = { date: '2026-10-08', sha256: new Bun.CryptoHasher('sha256').update(files['rails.json']).digest('hex') }, { line } = (await trip('Vest', 'Øst', linesOf('one', { ...files, 'rail-heights.json': heights({ of }) }))).net
  const at = (m: number): number => { let q = m; for (const t of line.tracks) { if (q < t.lengthM) return t.speeds.filter(([from]) => from <= q).at(-1)![1]; q -= t.lengthM } return NaN }
  expect([2_000, 3_300, 5_000, 8_000, 11_000, 12_300, 14_000].map(at)).toEqual([130, 130, 130, 50, 130, 50, 100]); expect(line.about).toContain('No speed is known for 1.0 km of the way, and the one before and after'); expect(line.about).toContain('No speed is known for 4.0 km')
})
test('a train put on its way runs to the end, sees its signals and is braked by nobody but its driver', async () => {
  const lines = linesOf(), { net } = await trip('Vest', 'Øst', lines), things = await scene(lines, { trip: { from: 'Vest', to: 'Øst' } }, { 'on-the-way': { past: 'vest' } }), r = await openSession({ net, lines, things })
  await r.advance(60); expect((await driverOf(r, 'train-1')).speedKmh).toBeGreaterThan(100)
  await r.advance(900); const end = await driverOf(r, 'train-1')
  expect(end.speedKmh).toBe(0); await r.runtime.checkpoint!(); expect((r.state() as { railway: { trains: Record<string, { motion: { head: { track: string } } }>; incidents: unknown[] } }).railway).toMatchObject({ incidents: [], trains: { 'train-1': { motion: { head: { track: 'ost-1' } } } } })
  // The same words cut the same line in another server, and the saved run goes on there.
  const other = linesOf(), again = await openSession({ net, lines: other, things }, r.state(), undefined, true)
  expect(JSON.stringify((await trip('Vest', 'Øst', other)).net.line)).toBe(JSON.stringify(net.line)); expect((await driverOf(again, 'train-1')).speedKmh).toBe(0)
  await expect(openSession({ net, lines: linesOf('two'), things }, r.state(), undefined, true)).rejects.toThrow('another edition')
  // World asks this before it opens a saved run, and begins the scene again, saying so, where it is refused.
  await expect(Promise.resolve(createRailwayRuntimeAdapter(linesOf('two')).refuseRestore!({ objects: things, runtimeState: r.state() }))).rejects.toThrow('another edition')
})
test('a train stops where its timetable says: its middle at the platform\'s middle, for as long as it says, and at the last one for good', async () => {
  const lines = linesOf(), { net } = await trip('Vest', 'Øst', lines), [from, to] = net.track('as-2').platform!, middle = async (r: Session): Promise<number> => { const { motion: { head } } = await trainOf(r); expect(head.track).toBe('as-2'); return head.at - 105.5 / 2 }
  expect(to - from).toBeCloseTo(200, 0)
  const things = await scene(lines, { trip: { from: 'Vest', to: 'Øst' } }, { from: 'vest-3a', timetable: [{ station: 'as', stands: 60 }, { station: 'ost', at: 900, stands: 60 }] }), r = await openSession({ net, lines, things })
  expect((await driverOf(r, 'train-1')).timetable).toEqual([{ station: 'as', at: null, stops: true }, { station: 'ost', at: 900, stops: true }])
  let stood = 0, second = 0
  while ((await driverOf(r, 'train-1')).speedKmh > 0 || second < 60) { await r.advance(1); if (++second > 900) throw new Error('it never stops') }
  expect(Math.abs(await middle(r) - (from + to) / 2)).toBeLessThan(3)
  // A server that begins again in the middle of a stop stands there no longer than the rest of it.
  await r.advance(20); await r.runtime.checkpoint!(); const again = await openSession({ net, lines: linesOf(), things }, r.state(), r.clock.read().currentTime, true)
  while ((await driverOf(again, 'train-1')).speedKmh === 0) { await again.advance(1); if (++stood > 120) throw new Error('it never leaves') }
  expect(stood + 20).toBeWithin(60, 72)
  await again.advance(900); expect(await trainOf(again)).toMatchObject({ motion: { speed: 0, head: { track: 'ost-1' } }, calls: [{ station: 'ost', standsMs: null }] }); expect(stateOf(again).incidents).toEqual([])
  // The record names every stop once, over the server's pause too.
  const { entries } = await again.read<{ entries: Array<{ what: string; text: string }> }>('record'); expect(entries.filter(({ what }) => what === 'stopped' || what === 'left').map(({ text }) => text.replace(/^.* has /, ''))).toEqual(['left Vest', 'stopped at Ås', 'left Ås', 'stopped at Øst'])
})
test('a train\'s doors are open while it stands along a platform to call, are shut some seconds before it goes, and stay open where its run ends', async () => {
  const lines = linesOf(), { net } = await trip('Vest', 'Øst', lines), r = await openSession({ net, lines, things: await scene(lines, { trip: { from: 'Vest', to: 'Øst' } }, { from: 'vest-3a', timetable: [{ station: 'as', stands: 40 }, { station: 'haug', stands: 60 }] }) })
  const seen = async () => (await r.read<SightView>('sight', { train: 'train-1' })).bodies[0]!; let opened = 0, open = 0, shut = Infinity, ends = 0
  for (let second = 0; ends < 90; second++) {
    if (second > 1_500) throw new Error('it never ends'); await r.advance(1); const b = await seen()
    if (b.open) { if (open === 0) opened++; open++; shut = 0 } else { if (opened === 1 && open > 0) expect(open).toBeWithin(30, 36); open = 0; shut++ }
    if (b.speed > 0) { expect(b.open).toBeUndefined(); expect(shut).toBeGreaterThanOrEqual(4) }
    ends = opened === 2 ? open : 0
  }
  expect(opened).toBe(2)
})
test('at the end of a trip the train stands at the point that counts as the last station: its driver has arrived, and the dispatcher expects it nowhere', async () => {
  const lines = linesOf(), { net } = await trip('Vest', 'Øst', lines), last = net.line.stations.at(-1)!, track = net.line.tracks.at(-1)!
  // The map has the station where the way ends, behind the signal at the end of the line; it counts where a train stands before that signal.
  expect((net.km({ track: track.id, at: net.standsAt(last.id, track.id, 'down', 105.5)! }) - last.km) * 1_000).toBeWithin(-60, 1)
  for (const timetable of [[], [{ station: last.id, stands: 60 }]]) {
    const r = await openSession({ net, lines, things: await scene(lines, { trip: { from: 'Vest', to: 'Øst' } }, { from: 'vest-3a', timetable }) }); let stood = 0
    for (let second = 0; stood < 20; second++) { if (second > 1_500) throw new Error('it never ends'); await r.advance(1); const v = await driverOf(r, 'train-1'); stood = v.speedKmh === 0 && second > 60 ? stood + 1 : 0 }
    const v = await driverOf(r, 'train-1'), d = await dispatcherOf(r); expect(Math.abs((net.stop(last.id).km - v.km!) * 1_000)).toBeLessThan(60)
    if (timetable.length > 0) { expect(v.next?.station).toBe(last.id); expect(Math.abs(v.next!.km)).toBeLessThan(0.06) }
    expect(d.trains.find(t => t.id === 'train-1')!.forecast).toEqual([])
  }
})
test('a train whose timetable ends on the way is expected no farther than there, and nowhere once it stands there', async () => {
  const lines = linesOf(), { net } = await trip('Vest', 'Øst', lines), expected = async (r: Session): Promise<string[]> => (await dispatcherOf(r)).trains.find(t => t.id === 'train-1')!.forecast.map(f => f.station)
  for (const [timetable, first, atLast] of [[[], ['as', 'ost'], []], [[{ station: 'as', stands: 60 }], ['as'], []], [[{ station: 'haug', stands: 60 }], ['as'], []]] as const) {
    const r = await openSession({ net, lines, things: await scene(lines, { trip: { from: 'Vest', to: 'Øst' } }, { from: 'vest-3a', timetable: [...timetable] }) }); let stood = 0
    expect(await expected(r)).toEqual([...first])
    for (let second = 0; stood < 90; second++) { if (second > 1_500) throw new Error('it never ends'); await r.advance(1); const v = await driverOf(r, 'train-1'); stood = v.speedKmh === 0 && second > 60 ? stood + 1 : 0 }
    expect(await expected(r)).toEqual([...atLast])
  }
})
test('where there is no room for signals of its own a stop is a halt, and trains stop at its platform too', async () => {
  const lines = linesOf(), { net } = await trip('Vest', 'Øst', lines), [halt] = net.halts, [from, to] = halt!.platform
  expect(net.halts.length).toBe(1); expect(halt).toMatchObject({ id: 'haug', label: 'Haug', track: 'as-ost' }); expect(to - from).toBeCloseTo(100, 0)
  const things = await scene(lines, { trip: { from: 'Vest', to: 'Øst' } }, { from: 'vest-3a', timetable: [{ station: 'haug', stands: 60 }, { station: 'ost', stands: 60 }] }), r = await openSession({ net, lines, things })
  expect((await r.read<{ halts: unknown[] }>('line')).halts).toEqual([{ id: 'haug', label: 'Haug', km: halt!.km }]); expect((await driverOf(r, 'train-1'))).toMatchObject({ next: { station: 'haug', stops: true } })
  for (let second = 0; (await driverOf(r, 'train-1')).speedKmh > 0 || second < 60; second++) { await r.advance(1); if (second > 900) throw new Error('it never stops') }
  // The platform is a little shorter than the train, which covers all of it.
  const { motion: { head } } = await trainOf(r); expect(head.track).toBe('as-ost'); expect(Math.abs(head.at - to)).toBeLessThan(4)
  await r.advance(900); expect(await trainOf(r)).toMatchObject({ motion: { speed: 0, head: { track: 'ost-1' } } }); expect(stateOf(r).incidents).toEqual([])
  const { entries } = await r.read<{ entries: Array<{ what: string; text: string }> }>('record'); expect(entries.filter(({ what }) => what === 'stopped' || what === 'left').map(({ text }) => text.replace(/^.* has /, ''))).toEqual(['left Vest', 'stopped at Haug', 'left Haug', 'stopped at Øst'])
  // A run saved before the line knew its halts goes on.
  const { halts: _, ...without } = net.line; expect(markOfLine({ line: without })).toBe(markOfLine(net))
  // A run may end at one.
  const last = await openSession({ net, lines, things: await scene(lines, { trip: { from: 'Vest', to: 'Øst' } }, { 'on-the-way': { past: 'vest' }, timetable: [{ station: 'haug', stands: 60 }] }) })
  await last.advance(1_500); expect(await trainOf(last)).toMatchObject({ motion: { speed: 0, head: { track: 'as-ost' } } }); expect(stateOf(last).incidents).toEqual([])
})
test('a long stop leaves the way out to others until shortly before it ends', async () => {
  const lines = linesOf(), { net } = await trip('Vest', 'Øst', lines), r = await openSession({ net, lines, things: await scene(lines, { trip: { from: 'Vest', to: 'Øst' } }, { 'on-the-way': { past: 'vest' }, timetable: [{ station: 'as', stands: 400 }, { station: 'ost', stands: 60 }] }) })
  const out = async (): Promise<boolean> => { await r.runtime.checkpoint!(); return Object.keys((stateOf(r) as unknown as { interlocking: { routes: object } }).interlocking.routes).some(id => id.startsWith('as-s2')) }
  await r.advance(400); expect((await driverOf(r, 'train-1')).speedKmh).toBe(0); expect(await out()).toBe(false)
  await r.advance(350); expect((await driverOf(r, 'train-1')).speedKmh).toBeGreaterThan(20); expect(stateOf(r).incidents).toEqual([])
})
/** Two stops so far apart, on a line for so many km/h. */
const twoStops = (metres: number, speed: number): Lines => {
  const files = { 'rails.json': JSON.stringify(drawn({ points: { a: [0, 0], z: [metres + 400, 0] }, rails: [{ through: 'a z', speed }], stations: { Vest: [200, 10], Øst: [metres + 200, 10] }, platforms: [{ rail: 0, side: 'right', from: 150, to: 250 }, { rail: 0, side: 'right', from: metres + 150, to: metres + 250 }] })) }
  return linesOf('one', { ...files, 'rail-heights.json': heights({ of: { date: '2026-10-08', sha256: new Bun.CryptoHasher('sha256').update(files['rails.json']).digest('hex') } }) })
}
test('between two stops close to each other the mast at the first one tells of the signal at the second, and a train and a person come there without the train stop', async () => {
  for (const [metres, speed] of [[1_100, 130], [1_500, 130], [2_000, 200], [1_000, 40]] as const) for (const holder of [undefined, 'somebody-1']) {
    const lines = twoStops(metres, speed), { net } = await trip('Vest', 'Øst', lines), entry = net.line.signals.find(s => s.id === 'ost-a')!
    expect(net.line.tracks.map(t => t.id)).toEqual(['vest-1', 'vest-ost', 'ost-1']); expect(entry.distant).toEqual({ mast: 'vest-s1' }); expect(net.warnsAt('ost-a')).toBeUndefined()
    const r = await openSession({ net, lines, things: await scene(lines, { trip: { from: 'Vest', to: 'Øst' } }, { from: 'vest-1', timetable: [{ station: 'ost', stands: 60 }] }) })
    if (holder !== undefined) expect(await r.tell('seat.take', { seat: 'train-1', name: 'Kari', holder })).toBeUndefined()
    let told = false
    for (let second = 0; second < 60 || (await driverOf(r, 'train-1')).speedKmh > 0; second++) { if (second > 400) throw new Error('it never stops'); if (holder === undefined) await r.advance(1); else await driveASecond(r, 'train-1', holder); told ||= (await driverOf(r, 'train-1')).lamps.distant?.label === entry.label }
    expect(told).toBe(true); expect(await trainOf(r)).toMatchObject({ motion: { head: { track: 'ost-1' } } }); expect(stateOf(r).incidents).toEqual([])
  }
  // So it is where a train changes ends shortly before it arrives, too.
  const { line } = (await trip('Vest', 'Nord')).net; expect(line.turns).toEqual([{ from: 'ost-1', to: 'ost-2-1' }]); expect(line.signals.find(s => s.id === 'nord-a')!.distant).toEqual({ mast: 'ost-2-s1' })
  // With room for a distant signal of its own, it has one.
  expect((await trip('Vest', 'Øst', twoStops(3_500, 130))).net.line.signals.find(s => s.id === 'ost-a')!.distant).toMatchObject({ track: 'vest-ost' })
  await expect(trip('Vest', 'Øst', twoStops(600, 130))).rejects.toThrow('Vest and Øst are too close together for signals between them, 600 m apart')
})
test('what cannot be cut is refused in words', async () => {
  await expect(trip('Vest', 'Østby')).rejects.toThrow('the railway has no station Østby; perhaps Øst'); await expect(trip('Vest', 'Vest')).rejects.toThrow('begins and ends at Vest')
  await expect(scene(linesOf(), { trip: { from: 'Vest', to: 'Øst' } }, { direction: 'up', from: 'ost-1' })).rejects.toThrow('turn the trip round')
  await expect(scene(linesOf(), { trip: { from: 'Vest', to: 'Øst' }, line: 'sarpsborg-halden' }, {})).rejects.toThrow('either line')
  const other = { 'rails.json': rails, 'rail-heights.json': heights({ of: { date: '2026-10-08', sha256: '0'.repeat(64) } }) }, few = { ...other, 'rail-heights.json': heights({ pieces: [[0, 1, 1]] }) }
  await expect(trip('Vest', 'Øst', linesOf('one', other))).rejects.toThrow('another file'); await expect(trip('Vest', 'Øst', linesOf('one', few))).rejects.toThrow('height is not known 0.8 km from the start')
})
test('names become words a scene can call stations by', () => {
  expect(['Oslo S', 'Ås', 'Råde', 'Trondheim lufthavn (Værnes)', 'Kjosfossen haldeplass', 'Bådåddjo'].map(wordOf)).toEqual(['oslo-s', 'as', 'rade', 'trondheim-lufthavn-vaernes', 'kjosfossen-haldeplass', 'badaddjo'])
  expect(['Bodø - Bådåddjo', 'Fauske / Fuossko', 'Lønsdal / Luonosvágge (Lønsdalen)', 'Nodeland-Øst', 'Oslo S'].map(stationWordOf)).toEqual(['bodo', 'fauske', 'lonsdal', 'nodeland-ost', 'oslo-s'])
})
