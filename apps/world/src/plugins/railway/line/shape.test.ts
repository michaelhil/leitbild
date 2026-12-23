import { expect, test } from 'bun:test'
import { networkOf } from './lines.ts'
import { lonLatAt } from './places.ts'
import { shapeOf } from './shape.ts'

const net = networkOf('sarpsborg-halden'), shape = shapeOf('sarpsborg-halden'), { line } = net
const flat = (track: string) => { const all = shape.tracks[track]!, k = Math.cos(all[1]! * Math.PI / 180); return Array.from({ length: all.length / 3 }, (_, n) => [all[n * 3]! * 111_320 * k, all[n * 3 + 1]! * 111_200, all[n * 3 + 2]!] as const) }

test('every track has a shape, no farther than a metre from where the map has it', () => {
  expect(Object.keys(shape.tracks).sort()).toEqual(line.tracks.map(t => t.id).sort())
  let most = 0
  for (const t of line.tracks) {
    const places = flat(t.id), k = Math.cos(shape.tracks[t.id]![1]! * Math.PI / 180)
    places.forEach(([x, y], n) => { const [lon, lat] = lonLatAt(net, { track: t.id, at: n / (places.length - 1) * t.lengthM }); most = Math.max(most, Math.hypot(lon * 111_320 * k - x, lat * 111_200 - y)) })
  }
  expect(most).toBeLessThan(1)
})
test('a train finds no step and no kink on it: places lie evenly, the slope is a railway\'s and changes slowly', () => {
  for (const t of line.tracks) {
    const p = flat(t.id), step = t.lengthM / (p.length - 1)
    for (let n = 1; n < p.length; n++) {
      const [a, b] = [p[n - 1]!, p[n]!], long = Math.hypot(b[0] - a[0], b[1] - a[1]), slope = (b[2] - a[2]) / step
      expect(Math.abs(long / step - 1), `${t.id} ${n}`).toBeLessThan(0.05)
      expect(Math.abs(slope), `${t.id} ${n}`).toBeLessThan(0.025)
      if (n > 1) expect(Math.abs(slope - (a[2] - p[n - 2]![2]) / step), `${t.id} ${n}`).toBeLessThan(0.005)
    }
  }
})
test('tracks meet to the centimetre, and a train goes over the points without a corner', () => {
  const end = (track: string, last: boolean) => { const p = flat(track); return last ? { at: p.at(-1)!, in: p.at(-2)! } : { at: p[0]!, in: p[1]! } }
  for (const p of line.points) for (const leg of [p.main, p.side]) {
    const a = end(p.stem, p.opens === 'down'), b = end(leg, p.opens === 'up')
    expect(shape.tracks[p.stem]!.slice(p.opens === 'down' ? -3 : 0, p.opens === 'down' ? undefined : 3)).toEqual(shape.tracks[leg]!.slice(p.opens === 'up' ? -3 : 0, p.opens === 'up' ? undefined : 3))
    const turn = Math.atan2(a.at[1] - a.in[1], a.at[0] - a.in[0]) - Math.atan2(b.in[1] - b.at[1], b.in[0] - b.at[0])
    expect(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) * 180 / Math.PI, `${p.id} to ${leg}`).toBeLessThan(5)
  }
})
