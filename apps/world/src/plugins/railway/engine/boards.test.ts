import { expect, test } from 'bun:test'
import { networkOf } from '../../../engines/rail/laws/line/lines.ts'
import { practiceLine } from '../line/practice.ts'
import { speedBoards } from '../../../engines/rail/laws/engine/boards.ts'
import { norway } from '../../../engines/rail/laws/engine/country.ts'
import { createNetwork } from '../../../engines/rail/laws/engine/network.ts'

/** A line of one track between two stations with these speeds, km/h from m. */
const open = (speeds: ReadonlyArray<readonly [number, number]>) => {
  const line = practiceLine({ loops: [{ tracks: 2, lengthM: 700 }, { tracks: 2, lengthM: 700 }], between: [{ lengthM: 9_000, kmh: 100, crossings: [] }] }), long = [...line.tracks].sort((a, b) => b.lengthM - a.lengthM)[0]!
  const net = createNetwork({ ...line, tracks: line.tracks.map(t => t.id === long.id ? { ...t, speeds: speeds.map(([at, kmh]) => [at, kmh] as [number, number]) } : { ...t, speeds: [[0, 100]] }) })
  return speedBoards(net, norway).filter(b => b.track === long.id && b.direction === 'down').sort((a, b) => a.at - b.at).map(b => [b.kind, b.kmh, Math.round(b.at)])
}
test('a lower speed is warned of so far ahead that a train comes down to it, and holds from its marker; a higher one stands where it begins', () => {
  // from 100 to 60 at the braking of a distant signal: 1300 m x (100² - 60²) / 130²
  expect(open([[0, 100], [4_000, 60], [6_000, 100]])).toEqual([['lower', 60, 3_508], ['begins', 60, 4_000], ['higher', 100, 6_000]])
})
test('two lower speeds close to each other are read in the order they begin in', () => {
  expect(open([[0, 100], [4_000, 80], [4_050, 60], [8_000, 60]])).toEqual([['lower', 80, 3_518], ['lower', 60, 3_558], ['begins', 80, 4_000], ['begins', 60, 4_050]])
})
test('a higher speed that does not last is followed by its warning, not preceded by it', () => {
  expect(open([[0, 100], [1_000, 60], [4_000, 100], [4_200, 60]]).slice(2)).toEqual([['higher', 100, 4_000], ['lower', 60, 4_040], ['begins', 60, 4_200]])
})
test('where the speed does not change there is no board; on a real line every change has its boards, both ways', () => {
  expect(open([[0, 100]])).toEqual([])
  const net = networkOf('sarpsborg-halden'), all = speedBoards(net, norway)
  for (const way of ['down', 'up'] as const) { const boards = all.filter(b => b.direction === way); expect(boards.length).toBeGreaterThan(5); expect(boards.filter(b => b.kind === 'lower').length).toBe(boards.filter(b => b.kind === 'begins').length) }
  for (const b of all) expect(b.at).toBeWithin(0, net.track(b.track).lengthM + 0.01)
})
