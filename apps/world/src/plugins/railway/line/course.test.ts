import { expect, test } from 'bun:test'
import { COURSE, courseOf, heightsOf, smooth } from './course.ts'

const list = (n: number, of: (i: number) => number): Float64Array => Float64Array.from({ length: n }, (_, i) => of(i))
/** The largest change from one step to the next of how a row rises. */
const jolt = (h: ArrayLike<number>): number => { let most = 0; for (let i = 2; i < h.length; i++) most = Math.max(most, Math.abs(h[i]! - 2 * h[i - 1]! + h[i - 2]!)); return most }

test('what is smooth stays as it is, on a line of 500 km too', () => {
  const n = 100_000, want = list(n, i => i * 0.3 + 5), got = smooth(want, new Float64Array(n).fill(1), 400, 300)
  expect(Math.max(...[0, 1, 777, 50_000, n - 1].map(i => Math.abs(got[i]! - want[i]!)))).toBeLessThan(1e-3)
})
test('a line drawn with corners gets bends, and none leaves the map by more than is allowed', () => {
  // Chords of 60 m to a bend of 400 m radius, as a map draws it.
  const at = (m: number): readonly [number, number] => { const k = Math.floor(m / 60), s = m / 60 - k, p = (q: number) => [400 * Math.sin(q * 0.15), 400 * (1 - Math.cos(q * 0.15))] as const, a = p(k), b = p(k + 1); return [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s] }
  const E = list(121, i => at(i * 5)[0]), N = list(121, i => at(i * 5)[1]), { east, north } = courseOf(E, N)
  let off = 0, was = 0, is = 0
  for (let i = 0; i < E.length; i++) off = Math.max(off, Math.hypot(east[i]! - E[i]!, north[i]! - N[i]!))
  const turn = (e: Float64Array, n: Float64Array, i: number) => Math.abs(Math.atan2(n[i + 1]! - n[i]!, e[i + 1]! - e[i]!) - Math.atan2(n[i]! - n[i - 1]!, e[i]! - e[i - 1]!))
  for (let i = 5; i < E.length - 5; i++) { was = Math.max(was, turn(E, N, i)); is = Math.max(is, turn(east, north, i)) }
  expect(off).toBeLessThanOrEqual(COURSE.off); expect(was).toBeGreaterThan(0.12); expect(is).toBeLessThan(0.03)
})
test('a long tunnel goes evenly from mouth to mouth, whatever hill is over it; a short bridge is gone straight over', () => {
  // 2 km rising 10 per thousand, 6 km under a hill to a place 80 m higher, 2 km level; a valley of 100 m with a bridge
  const ground = list(2_001, i => i < 400 ? i * 0.05 : i <= 1_600 ? 20 + 200 * Math.sin((i - 400) / 1_200 * Math.PI) : 100), rough = ground.map((v, i) => v + (i % 7 === 0 ? 0.4 : 0) - (i > 100 && i < 121 ? 15 : 0))
  const h = heightsOf(rough, [{ from: 100, to: 121 }, { from: 400, to: 1_600 }], 5)
  expect(Math.abs(h[110]! - 5.5)).toBeLessThan(0.5); expect(Math.abs(h[1_000]! - 60)).toBeLessThan(1)
  for (let i = 401; i <= 1_600; i++) { const inside = i > 500 && i < 1_450; expect((h[i]! - h[i - 1]!) / 5).toBeWithin(inside ? 0.0128 : 0, inside ? 0.0139 : 0.016) }
  expect(jolt(h) / 5).toBeLessThan(0.002)
})
