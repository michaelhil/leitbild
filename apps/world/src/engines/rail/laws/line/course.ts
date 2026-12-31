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
  /** m of ground there should be over the rails of such a tunnel, and how much steeper than even it goes down for that, m a metre. Both decided: no open source has the depths of the tunnels. */
  cover: 10, dives: 0.01,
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
 * under a bridge and over a tunnel the ground says nothing of where the track lies. A long tunnel's own heights are not
 * known: its slope is taken to be even from one mouth to the other, but where the ground over it is low it goes down, no
 * steeper than COURSE.dives more than even, until it lies COURSE.cover under the ground. One that the line ends in has only
 * the one mouth: it stays as high as that.
 */
export const heightsOf = (ground: Float64Array, carried: ReadonlyArray<{ readonly from: number; readonly to: number; readonly under?: boolean }>, step: number): Float64Array => {
  const want = Float64Array.from(ground), least = new Float64Array(ground.length), weight = new Float64Array(ground.length).fill(1)
  for (const { from, to } of carried) for (let i = from; i <= to; i++) { least[i] = 1e-6; weight[i] = 1e-6 }
  const open = carried.filter(({ from, to }) => from === 0 || to === ground.length - 1)
  for (const { from, to } of open) { const mouth = from > 0 ? ground[from - 1]! : to < ground.length - 1 ? ground[to + 1]! : Math.min(...ground); for (let i = from; i <= to; i++) { want[i] = mouth; least[i] = 0; weight[i] = 1 } }
  let h: Float64Array = want
  const settle = (): void => {
    for (let round = 0; round < 12; round++) {
      h = smooth(want, weight, 3e4, 300)
      for (let i = 0; i < want.length; i++) if (least[i] === 0) { const d = Math.abs(want[i]! - h[i]!); weight[i] = d < 0.15 ? 1 : 0.15 / d }
    }
  }
  settle()
  const long = carried.filter(on => !open.includes(on) && (on.to - on.from) * step >= COURSE.even)
  if (long.length === 0) return h
  for (const { from, to, under } of long) {
    const a = h[Math.max(0, from - 2)]!, b = h[Math.min(h.length - 1, to + 2)]!, even = (i: number): number => a + (b - a) * (i - from) / (to - from), dive = COURSE.dives * step
    // How far under even each place should lie, as far as it can be down there by then, for near a mouth nothing lies deep; and on both sides of it the way down and up again.
    const down = Float64Array.from({ length: to - from + 1 }, (_, k) => { const can = dive * Math.min(k, to - from - k); return under !== true ? 0 : Math.max(0, Math.min(even(from + k) - ground[from + k]! + Math.min(COURSE.cover, can), can)) })
    for (let k = 1; k < down.length; k++) down[k] = Math.max(down[k]!, down[k - 1]! - dive)
    for (let k = down.length - 2; k >= 0; k--) down[k] = Math.max(down[k]!, down[k + 1]! - dive)
    for (let i = from; i <= to; i++) { want[i] = even(i) - down[i - from]!; weight[i] = 1e-3; least[i] = 1e-3 }
  }
  settle(); return h
}
