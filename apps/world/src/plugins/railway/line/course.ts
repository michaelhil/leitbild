/**
 * One smooth course for a line that is a single chain of tracks: near the map's own bends, with a railway's slopes. The
 * map draws a railway with a corner every few dozen metres and the ground beside it has banks and ditches; a train on
 * either would jolt. Pure: numbers in, numbers out.
 */
export const COURSE = {
  /** m between two places. */
  step: 5,
  /** m a place may lie from the map's line. */
  off: 0.9,
  /** m of a bridge or tunnel from which on its slope is even from end to end; a shorter one is just gone over. */
  even: 300,
} as const

/** The values nearest to `want`, each as much as its weight, whose bends change least: `third` counts how the bend changes, `second` the bend itself. */
export const smooth = (want: Float64Array, weight: Float64Array, third: number, second = 0): Float64Array => {
  const n = want.length, B = 3, a = new Float64Array(n * (B + 1)), out = new Float64Array(n)
  // The matrix has three places to each side of its middle and is the same both ways: only the middle and the left are kept.
  const add = (by: ReadonlyArray<number>, w: number): void => {
    if (w > 0) for (let k = 0; k + by.length <= n; k++) for (let p = 0; p < by.length; p++) for (let q = 0; q <= p; q++) a[(k + p) * (B + 1) + p - q]! += w * by[p]! * by[q]!
  }
  for (let i = 0; i < n; i++) { a[i * (B + 1)] = weight[i]!; out[i] = weight[i]! * want[i]! }
  add([-1, 3, -3, 1], third); add([1, -2, 1], second)
  for (let i = 0; i < n; i++) {
    for (let j = Math.max(0, i - B); j <= i; j++) {
      let sum = a[i * (B + 1) + i - j]!
      for (let k = Math.max(0, i - B); k < j; k++) sum -= a[i * (B + 1) + i - k]! * a[j * (B + 1) + j - k]!
      a[i * (B + 1) + i - j] = i === j ? Math.sqrt(sum) : sum / a[j * (B + 1)]!
    }
    let sum = out[i]!
    for (let k = Math.max(0, i - B); k < i; k++) sum -= a[i * (B + 1) + i - k]! * out[k]!
    out[i] = sum / a[i * (B + 1)]!
  }
  for (let i = n - 1; i >= 0; i--) {
    let sum = out[i]!
    for (let k = i + 1; k <= Math.min(n - 1, i + B); k++) sum -= a[k * (B + 1) + k - i]! * out[k]!
    out[i] = sum / a[i * (B + 1)]!
  }
  return out
}

/** The map's places, metres east and north, smoothed; no place farther than COURSE.off from where the map has it. */
export const courseOf = (east: Float64Array, north: Float64Array): { readonly east: Float64Array; readonly north: Float64Array } => {
  const weight = new Float64Array(east.length).fill(1), e0 = east[0]!, n0 = north[0]!, E = east.map(v => v - e0), N = north.map(v => v - n0)
  for (let round = 0; ; round++) {
    const e = smooth(E, weight, 400), n = smooth(N, weight, 400); let more = false
    for (let i = 0; i < e.length; i++) { const d = Math.hypot(e[i]! - E[i]!, n[i]! - N[i]!); if (d > COURSE.off) { weight[i]! *= 1.5 * (d / COURSE.off) ** 2; more = true } }
    if (!more) return { east: e.map(v => v + e0), north: n.map(v => v + n0) }
    if (round > 80) throw new Error('the course of the line cannot be smoothed to lie near the map')
  }
}

/**
 * Heights along it from those of the ground, m. A bank or a ditch beside the track counts less the more it stands out;
 * under a bridge and over a tunnel the ground says nothing. A long tunnel's own heights are not known: its slope is taken
 * to be even from one mouth to the other.
 */
export const heightsOf = (ground: Float64Array, carried: ReadonlyArray<{ readonly from: number; readonly to: number }>, step: number): Float64Array => {
  const want = Float64Array.from(ground), least = new Float64Array(ground.length), weight = new Float64Array(ground.length).fill(1)
  for (const { from, to } of carried) for (let i = from; i <= to; i++) { least[i] = 1e-6; weight[i] = 1e-6 }
  let h: Float64Array = want
  const settle = (): void => {
    for (let round = 0; round < 12; round++) {
      h = smooth(want, weight, 3e4, 300)
      for (let i = 0; i < want.length; i++) if (least[i] === 0) { const d = Math.abs(want[i]! - h[i]!); weight[i] = d < 0.15 ? 1 : 0.15 / d }
    }
  }
  settle()
  const long = carried.filter(({ from, to }) => (to - from) * step >= COURSE.even)
  if (long.length === 0) return h
  for (const { from, to } of long) {
    const a = h[Math.max(0, from - 2)]!, b = h[Math.min(h.length - 1, to + 2)]!
    for (let i = from; i <= to; i++) { want[i] = a + (b - a) * (i - from) / (to - from); weight[i] = 1e-3; least[i] = 1e-3 }
  }
  settle(); return h
}
