import { expect, test } from 'bun:test'
import { norway } from '../../../engines/rail/laws/engine/country.ts'
import { createNetwork } from '../../../engines/rail/laws/engine/network.ts'
import { beginRailway, createRailway } from '../../../engines/rail/laws/engine/railway.ts'
import { practiceLine } from '../line/practice.ts'
import { lineView } from '../../../engines/rail/laws/run/views.ts'
import { layOut } from '../../../engines/rail/diagram/diagram.ts'

const net = createNetwork(practiceLine({ loops: [{ tracks: 3, lengthM: 700 }, { tracks: 2, lengthM: 780 }, { tracks: 3, lengthM: 900 }], between: [{ lengthM: 5_000, kmh: 130, crossings: [2_500] }, { lengthM: 4_000, kmh: 130, crossings: [] }] }))
const line = lineView(createRailway(net, norway, new Map(), beginRailway(net)))
const drawn = layOut(line)

test('every section is drawn, left to right, inside the picture', () => {
  expect(drawn.sections.map(s => s.id)).toEqual(line.sections.map(s => s.id))
  for (const s of drawn.sections) for (const { way: part } of s.lines) part.forEach(([x, y], n) => {
    expect(x).toBeWithin(0, drawn.width + 0.01); expect(y).toBeWithin(0, drawn.height)
    if (n > 0) expect(x).toBeGreaterThanOrEqual(part[n - 1]![0])
  })
})
test('tracks that join at points are drawn as joining there', () => {
  const ends = drawn.sections.flatMap(s => s.lines.flatMap(({ way }) => [way[0]!, way.at(-1)!]))
  for (const p of drawn.points) expect(ends.filter(([x, y]) => Math.hypot(x - p.at[0], y - p.at[1]) < 0.01).length, p.id).toBe(3)
})
test('tracks of one station lie in rows of their own', () => {
  const rows = drawn.sections.filter(s => ['st1-1', 'st1-2'].includes(s.id)).map(s => s.middle[1])
  expect(Math.abs(rows[0]! - rows[1]!)).toBeGreaterThan(30)
})
test('no two signals stand so near that one cannot be clicked without the other', () => {
  const places = drawn.signals.filter(s => s.kind !== 'end').map(s => [s.at[0], s.at[1] + (s.direction === 'down' ? 17 : -17)] as const)
  places.forEach(([x, y], n) => { for (const [ox, oy] of places.slice(n + 1)) expect(Math.hypot(x - ox, y - oy)).toBeGreaterThan(24) })
})
