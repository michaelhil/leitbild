// A small made-up country for the tests of a trip, as the two files of the line's definition would hold it. Eighteen kilometres of
// double track from Vest by Ås and the halt Haug to Øst, with a tunnel, a bridge and a road; the branch to Nord leaves the wrong way.
import { drawn, type Drawing } from '../../../plugins/railway/country/test-drawing.ts'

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
  platforms: [{ rail: 0, side: 'right', from: 100, to: 300, ref: '3A' }, { rail: 3, side: 'left', from: 3_100, to: 3_300, kind: 'area', drawn: [[8_100, 2], [8_300, 2], [8_300, 5], [8_100, 5]] }, { rail: 4, side: 'right', from: 1_150, to: 1_250 }, { rail: 8, side: 'right', from: 700, to: 900 }],
}
const bytes = (text: string): Uint8Array => new TextEncoder().encode(text)
const rails = JSON.stringify(drawn(country)), sha256 = new Bun.CryptoHasher('sha256').update(rails).digest('hex')
/** The ground lies 10 m above the sea, with a hill of 150 m over the tunnel. */
const heights = (of: string): string => {
  const { pieces } = JSON.parse(rails) as { pieces: number[][] }, hill = [1_000, ...Array.from({ length: 28 }, () => 15_000), 1_000]
  return JSON.stringify({ form: 1, about: 'Made up.', of: { date: '2026-10-08', sha256: of }, credit: 'Heights: none', every: 10, pieces: pieces.map((row, k) => [k, ...(row[0] === 2 ? hill : Array.from({ length: 30 }, () => 1_000))]) })
}
/** The two files, by the names the definition of a line has for them. */
export const RAILS = 'rail/norway-railway-20261008-whole/rails.json', HEIGHTS = 'rail/norway-railway-20261008-whole/rail-heights.json'
export const files = { [RAILS]: bytes(rails), [HEIGHTS]: bytes(heights(sha256)) }
/** The same country with a second place called Nord, 300 m east of Vest. */
const twice = ((): string => {
  const all = JSON.parse(rails) as { stations: { id: number; kind: string; name: string; at: [number, number] }[] }, vest = all.stations.find(({ name }) => name === 'Vest')!
  return JSON.stringify({ ...all, stations: [...all.stations, { id: 99, kind: 'station', name: 'Nord', at: [vest.at[0] + 54_000, vest.at[1]] }] })
})()
export const twoOfAName = { [RAILS]: bytes(twice), [HEIGHTS]: bytes(heights(new Bun.CryptoHasher('sha256').update(twice).digest('hex'))) }
/** Heights that say they belong to another file of rails. */
export const otherHeights = { ...files, [HEIGHTS]: bytes(heights('0'.repeat(64))) }
