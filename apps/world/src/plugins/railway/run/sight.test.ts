import { expect, test } from 'bun:test'
import { norway } from '../../../engines/rail/laws/engine/country.ts'
import { kinds, regional } from '../engine/random-run.ts'
import { beginRailway, createRailway } from '../../../engines/rail/laws/engine/railway.ts'
import { networkOf } from '../../../engines/rail/laws/line/lines.ts'
import { shapeOf } from '../../../engines/rail/laws/line/shape.ts'
import { sightView, trackView } from '../../../engines/rail/laws/run/sight.ts'

const net = networkOf('sarpsborg-halden'), shape = shapeOf('sarpsborg-halden')
const begin = () => {
  const r = createRailway(net, norway, kinds, beginRailway(net)), out = net.signal('skjeberg-s1')
  r.add({ id: 'S', kind: regional.id, direction: 'down', comesAt: 0, comes: { track: out.track, at: out.at - 20 }, driver: 'hand' })
  const far = net.signal('halden-n1')
  r.add({ id: 'far', kind: regional.id, direction: 'up', comesAt: 0, comes: { track: far.track, at: far.at + 20 }, driver: 'hand' })
  return r
}
const long = (way: ReadonlyArray<readonly [string, number, number]>): number => way.reduce((sum, [, a, b]) => sum + Math.abs(b - a), 0)

test('a page is told every mast with its lamps, and every barrier', () => {
  const t = trackView(net, shape, norway)
  expect(t.masts.filter(m => !m.id.endsWith('-distant'))).toHaveLength(net.line.signals.length)
  expect(t.masts.find(m => m.id === 'ingedal-a')!.boards).toEqual([['green', 'red', 'green'], ['yellow', 'green']])
  expect(t.masts.find(m => m.id === 'ingedal-a-distant')!.boards).toEqual([['yellow', 'green']])
  expect(t.gates).toHaveLength(net.line.crossings.length)
  for (const m of t.masts) expect(m.m, m.id).toBeWithin(0, t.tracks[m.track]!.long)
})
test('a page is told where wheels run over a gap: at every one of the points', () => {
  const { gaps, tracks } = trackView(net, shape, norway); expect(gaps).toHaveLength(net.line.points.length)
  for (const p of net.line.points) expect(gaps).toContainEqual([p.stem, p.opens === 'down' ? tracks[p.stem]!.long : 0])
})
test('a page is told the speed boards by their form and figures: tens, and a small five', () => {
  const { signs } = trackView(net, shape, norway)
  expect(signs.some(s => s.points === 'up' && s.says === '12' && s.small === '5')).toBe(true)
  expect(signs.some(s => s.points === 'down' && s.says !== undefined)).toBe(true)
  for (const s of signs) if (s.says === undefined) expect(s).toEqual({ track: s.track, m: s.m, faces: s.faces, points: 'down' })
})
test('the dispatcher\'s order is what the cab sees: the lamps change with the signal and the barriers go down', () => {
  const r = begin()
  expect(sightView(r, shape, 'S', false).lit['skjeberg-s1']).toBe('dld')
  expect(r.ask('skjeberg-s1>ingedal-a', 'a')).toBeUndefined()
  for (let k = 0; k < 600; k++) r.step()
  const seen = sightView(r, shape, 'S', false)
  expect(seen.lit['skjeberg-s1']).toBe('ldl')
  expect(seen.rate).toBe(1)
  expect(sightView(r, shape, 'S', true).rate).toBe(0)
})
test('a train\'s way holds its whole length and what lies before it, over the points too, and its place in it moves as it runs', () => {
  const r = begin()
  r.ask('skjeberg-s1>ingedal-a', 'a')
  r.setNotch('S', 0)
  for (let k = 0; k < 600; k++) r.step()
  r.setNotch('S', 5)
  let was = sightView(r, shape, 'S', false).bodies[0]!, over = 0
  for (let k = 0; k < 600; k++) {
    r.step()
    const { bodies } = sightView(r, shape, 'S', false), b = bodies.find(x => x.id === 'S')!
    expect(bodies).toHaveLength(1)
    expect(b.front, `step ${k}`).toBeGreaterThanOrEqual(Math.min(b.long, b.front))
    expect(long(b.way), `step ${k}`).toBeGreaterThanOrEqual(b.front)
    // The head is where the engine has it.
    let left = b.front
    const at = b.way.find(([, from, to]) => { const l = Math.abs(to - from); if (left <= l + 1e-6) return true; left -= l; return false })!
    const { head } = r.state.trains['S']!.motion
    expect(at[0]).toBe(head.track); expect(at[1] + Math.sign(at[2] - at[1]) * left).toBeCloseTo(head.at, 3)
    // Pieces that follow each other meet at the ends of their tracks.
    for (let n = 1; n < b.way.length; n++) { over++; expect([0, net.track(b.way[n]![0]).lengthM]).toContain(b.way[n]![1]) }
    expect(b.run - was.run).toBeCloseTo(b.speed * 0.1, 0)
    r.pressAwake('S'); was = b
  }
  expect(over).toBeGreaterThan(20)
})
test('a page is told what draws a train, and what pulls or brakes it, also when no hand asked for it', () => {
  const net = networkOf('sarpsborg-halden'), out = net.signal('skjeberg-s1'), kinds = new Map([[regional.id, { ...regional, shows: 'some-train' }]])
  const r = createRailway(net, norway, kinds, beginRailway(net))
  r.add({ id: 'S', kind: regional.id, direction: 'down', comesAt: 0, comes: { track: out.track, at: out.at - 20 }, driver: 'hand' })
  r.ask('skjeberg-s1>ingedal-a', 'a'); r.setNotch('S', 0)
  for (let k = 0; k < 600; k++) r.step()
  r.setNotch('S', 5); r.step()
  const seen = () => sightView(r, shape, 'S', false).bodies[0]!
  expect(seen().model).toBe('some-train'); expect(seen().pull).toBe(1)
  // Nobody touches a control again: the train brakes by itself, and the handle still stands at full power.
  for (let k = 0; k < 900 && r.state.trains['S']!.awake.state !== 'brakes'; k++) r.step()
  r.step()
  expect(r.state.trains['S']!.notch).toBe(5); expect(seen().pull).toBe(-1)
})
