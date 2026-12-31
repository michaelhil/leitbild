import { expect, test } from 'bun:test'
import { railwayOf } from '../../../engines/rail/laws/country/source.ts'
import { drawn, type Drawing } from '../country/test-drawing.ts'
import { norway } from '../../../engines/rail/laws/engine/country.ts'
import { createRailwaySceneSupport } from '../scene.ts'
import { BEGIN, driveASecond, driverOf, openSession, type Session } from '../test-session.ts'
import type { OperationalObject } from '../../../core/model/index.ts'
import type { SightView, TrackView } from '../../../engines/rail/laws/run/sight.ts'
import { trackView } from '../../../engines/rail/laws/run/sight.ts'
import { createLines, type LineInUse, type Lines } from '../../../engines/rail/laws/line/lines.ts'

// From Vest twelve kilometres east to Øst, a branch that leaves the line before Øst, and back over it to Nord: a train to Nord must change ends at Øst. A road crosses the rails it uses twice.
const country: Drawing = {
  points: {
    a: [0, 0], r: [11_700, 0, { kind: ['level'], barrier: 'full' }], q: [11_500, 0, { kind: ['switch'] }], z: [12_600, 0], n1: [11_400, -4], n2: [11_000, -60], n3: [10_000, -400], n4: [4_000, -3_000], n: [600, -3_300],
  },
  rails: [{ through: 'a q', speed: 130 }, { through: 'q r z', speed: 80, track: '2' }, { through: 'q n1 n2 n3 n4 n', speed: 90 }],
  stations: { Vest: [200, 10], Øst: [12_300, 10], Nord: [900, -3_290] },
  platforms: [{ rail: 0, side: 'right', from: 100, to: 300 }, { rail: 1, side: 'right', from: 700, to: 900 }],
}
const rails = JSON.stringify(drawn(country)), sha256 = new Bun.CryptoHasher('sha256').update(rails).digest('hex')
const heights = JSON.stringify({ form: 1, about: 'Made up.', of: { date: '2026-10-08', sha256 }, credit: 'Heights: none', every: 10, pieces: (JSON.parse(rails) as { pieces: number[][] }).pieces.map((_, k) => [k, ...Array.from({ length: 30 }, () => 1_000)]) })
const linesOf = (): Lines => createLines('one', () => railwayOf(async name => name === 'rails.json' ? rails : heights, 'one'))
const NUMBERS = { length: 105.5, mass: 230, 'turning-parts': 1.05, power: 4_500, pull: 240, 'top-speed': 200, 'standing-drag': 1.5, 'rolling-drag': 0.013, 'air-drag': 0.00039, 'service-brake': 0.9, 'emergency-brake': 1.25, 'brake-build-up': 3, 'emergency-build-up': 1.5 }
const TRIP = { from: 'Vest', to: 'Nord' }
const open = (lines: Lines): Promise<LineInUse> => lines.open({ trip: { ...TRIP, map: 'one' } })
const scene = async (lines: Lines, ...trains: object[]): Promise<OperationalObject[]> => {
  const support = createRailwaySceneSupport(lines), objects: OperationalObject[] = []
  for (const thing of [{ id: 'line', as: 'railway-line', inForce: { trip: TRIP } }, ...trains.map((train, k) => ({ id: `train-${k + 1}`, as: 'train', inForce: { ...NUMBERS, direction: 'down', ...train } }))]) objects.push(...(await support.make!({ ...thing, is: thing.as, set: {} } as never, { at: BEGIN, objects } as never)).objects)
  support.validateInitialObjects!(objects, {} as never, BEGIN as never, []); return objects
}
interface Shown { readonly trains: Record<string, { readonly motion: { readonly speed: number; readonly head: { readonly track: string; readonly at: number } } }>; readonly incidents: unknown[] }
const shown = async (r: Session): Promise<Shown> => { await r.runtime.checkpoint!(); return (r.state() as { railway: Shown }).railway }
const recordOf = async (r: Session, kinds: ReadonlyArray<string>): Promise<string[]> => (await r.read<{ entries: Array<{ what: string; text: string }> }>('record')).entries.filter(({ what }) => kinds.includes(what)).map(({ text }) => text)

test('where a trip turns round its line ends on one track and goes on from the same rails the other way', async () => {
  const { net } = await open(linesOf()), { line } = net
  expect(line.tracks.map(t => t.id)).toEqual(['vest-1', 'vest-ost', 'ost-2', 'ost-2-2', 'ost-2-nord', 'nord-1']); expect(line.turns).toEqual([{ from: 'ost-2', to: 'ost-2-2' }]); expect(line.stations.map(s => s.label)).toEqual(['Vest', 'Øst', 'Øst', 'Nord'])
  expect(line.about).toContain('The train must turn round at Øst'); expect(line.about).toContain('Øst stands in the line twice: ost is where the train comes in and changes ends, ost-2 the same track where it goes on.')
  // From the branch to the end of the rails is eleven hundred metres, and they are the same both ways.
  const shared = line.same!; expect(shared.reduce((sum, s) => sum + s.to - s.from, 0)).toBeWithin(1_050, 1_150); for (const s of shared) expect(s.ends).toBeLessThan(s.begins)
  // The road is one road.
  expect(line.crossings.length).toBe(2); expect(net.sameCrossing(line.crossings[0]!.id)).toEqual([line.crossings[1]!.id])
})
test('an automatic train stops there, changes ends in its time and goes on; others wait for the rails it uses twice', async () => {
  const lines = linesOf(), { net } = await open(lines), things = await scene(lines, { 'on-the-way': { past: 'vest' }, timetable: [{ station: 'ost', stands: 60 }, { station: 'nord', stands: 60 }] }, { from: 'vest-1', comes: 90 })
  const r = await openSession({ net, lines, things }); let longest = 0, together = false
  for (let s = 0; s < 1_800; s += 5) {
    await r.advance(5); const { trains, incidents } = await shown(r), there = Object.values(trains).filter(x => net.same([{ track: x.motion.head.track, from: x.motion.head.at - 1, to: x.motion.head.at }]).length > 0)
    expect(incidents).toEqual([]); if (there.length > 1) together = true
    longest = Math.max(longest, (await driverOf(r, 'train-1')).turn?.leftS ?? 0)
  }
  expect(together).toBe(false); expect(longest).toBeWithin(170, 180); expect((await driverOf(r, 'train-1'))).toMatchObject({ speedKmh: 0, next: { station: 'nord' }, turn: null })
  expect(await recordOf(r, ['turned'])).toEqual(['train-1 has changed ends at Øst and goes on the other way', 'train-2 has changed ends at Øst and goes on the other way'])
  expect((await recordOf(r, ['stopped', 'left'])).filter(text => text.startsWith('train-1'))).toEqual(['train-1 has stopped at Øst', 'train-1 has left Øst', 'train-1 has stopped at Nord'])
})
test('by hand the driver changes ends with an order of its own, only where and when it can be done, and a server that begins again goes on with it', async () => {
  const lines = linesOf(), { net } = await open(lines), things = await scene(lines, { 'on-the-way': { past: 'vest' }, timetable: [{ station: 'ost', stands: 60 }, { station: 'nord', stands: 60 }] }), holder = 'mark-of-a-page'
  let r = await openSession({ net, lines, things }); const turn = (origin: 'person' | 'ai' = 'person') => r.tell('train.turn', { train: 'train-1', holder }, origin)
  await r.tell('seat.take', { seat: 'train-1', name: 'Kari', holder }); expect(await turn()).toBe('Trains change ends only at Øst'); expect(await turn('ai')).toContain('Only a person')
  for (let s = 0; s < 900 && !((await driverOf(r, 'train-1')).speedKmh === 0 && s > 60); s++) await driveASecond(r, 'train-1', holder)
  const v = await driverOf(r, 'train-1', holder); expect(v.turn).toEqual({ leftS: null }); expect(v.next).toMatchObject({ station: 'ost' })
  const picture = trackView(net, (await open(lines)).shape, norway), spotOf = (view: TrackView, [track, , at]: readonly [string, number, number]): readonly number[] => { const t = view.tracks[track]!, k = Math.round(at / t.long * (t.at.length / 3 - 1)) * 3; return t.at.slice(k, k + 3) }
  const ends = async (): Promise<readonly [readonly number[], readonly number[]]> => { const [b] = (await r.read<SightView>('sight', { train: 'train-1' })).bodies; let left = b!.front; const head = b!.way.find(([, from, to]) => { left -= Math.abs(to - from); return left <= 0.01 })!, at = head[1] + Math.sign(head[2] - head[1]) * (left + Math.abs(head[2] - head[1])); return [spotOf(picture, [head[0], 0, at]), spotOf(picture, [head[0], 0, at - Math.sign(head[2] - head[1]) * b!.long])] }
  const [head, tail] = await ends()
  expect(await turn()).toBeUndefined(); expect(await turn()).toContain('on the way to the other end'); expect(await r.tell('handle.set', { train: 'train-1', notch: 3, holder })).toContain('on the way to the other end')
  await r.advance(60); await r.runtime.checkpoint!(); r = await openSession({ net, lines, things }, r.state(), r.clock.read().currentTime, true); expect((await driverOf(r, 'train-1')).turn!.leftS).toBeWithin(110, 120)
  await r.advance(130); expect(await driverOf(r, 'train-1')).toMatchObject({ turn: null, speedKmh: 0, next: { station: 'nord' } })
  // The train has not moved: its two ends have changed places.
  const [now, behind] = await ends(), near = (a: readonly number[], b: readonly number[]): void => { expect(Math.abs(a[0]! - b[0]!) * 55_000).toBeLessThan(8); expect(Math.abs(a[1]! - b[1]!) * 111_000).toBeLessThan(2) }
  near(now, tail); near(behind, head)
  for (let s = 0; s < 1_500 && (await driverOf(r, 'train-1')).km! < 24; s++) await driveASecond(r, 'train-1', holder)
  expect((await driverOf(r, 'train-1')).km!).toBeGreaterThan(20); expect((await shown(r)).incidents).toEqual([])
})
test('the picture has the rails that are used twice once, with one barrier, and no lamps that nobody reads', async () => {
  const { net, shape } = await open(linesOf()), view = trackView(net, shape, norway), long = Object.values(view.tracks).reduce((sum, t) => sum + t.long, 0), all = net.line.tracks.reduce((sum, t) => sum + t.lengthM, 0)
  expect(all - long).toBeCloseTo(net.line.same!.reduce((sum, s) => sum + s.to - s.from, 0), 0); expect(view.gates.length).toBe(1); expect(view.floors.length).toBe(0)
  for (const m of view.masts) { expect(view.tracks[m.track]).toBeDefined(); expect(m.m).toBeWithin(-0.01, view.tracks[m.track]!.long + 0.01) }
  expect(view.masts.find(m => m.id === 'ost-2-s2')).toMatchObject({ faces: -1 }); expect(view.masts.some(m => m.id === 'ost-n2')).toBe(false)
  // Where the way back leaves them its own track begins at the rails.
  const own = view.tracks['ost-2-nord']!, there = net.line.same!.find(s => s.other === 'ost-2-nord')!, on = view.tracks[there.track]!, k = Math.round(there.from / on.long * (on.at.length / 3 - 1)) * 3
  expect(Math.abs(own.at[0]! - on.at[k]!) * 55_000).toBeLessThan(5); expect(Math.abs(own.at[1]! - on.at[k + 1]!) * 111_000).toBeLessThan(0.5)
})
test('a scene says in words what cannot be on such a line', async () => {
  const lines = linesOf(); await open(lines)
  await expect(scene(lines, { 'on-the-way': { past: 'vest' }, length: 400 })).rejects.toThrow('too long to change ends at Øst')
  await expect(scene(lines, { 'on-the-way': { past: 'vest' }, timetable: [{ station: 'ost-2', stands: 60 }] })).rejects.toThrow('its stop there is called ost')
  await expect(scene(lines, { 'on-the-way': { past: 'vest' } }, { 'on-the-way': { past: 'ost' } })).rejects.toThrow('the same rails')
})
