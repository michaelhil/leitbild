// The roads as the driving engine gets them, and the height of whoever is on one. A road comes once, by way id and `from`, as soon as a square
// that touches it is read, and is never let go. Its line stays in whole centimetres of the national grid: the scene's metres are worked out
// afresh from them each time, never from metres worked out before.
import type { RoadFact } from "./facts.ts";
/** A road whole from one junction to the next; `from` and `long`: where on its way it begins and how long the way is, cm. Tunnels are `closed` until the page draws them. */
export interface Way extends Omit<RoadFact, "line" | "service"> { /** East, north, whole centimetres of the national grid. */ line: Int32Array }
/** Centimetres in a kilometre: a square's lines are counted from its south-west corner. */
const KM = 100_000;
export const wayKey = (w: { id: number; from: number }) => w.id + ":" + w.from;
/** A square's road as the engine gets it. */
export function wayOf(r: RoadFact, i: number, j: number): Way {
  const line = new Int32Array(r.line.length); for (let k = 0; k < line.length; k += 2) { line[k] = r.line[k]! + i * KM; line[k + 1] = r.line[k + 1]! + j * KM; }
  const { service: _, line: __, ...rest } = r; return { ...rest, closed: r.closed || r.tunnel, line };
}
/** The point `along` metres from a line's first point (cm in, metres out), the segment it lies on and how far into it, 0 to 1. Before the start or past the end: the end. */
export function pointAlong(line: ArrayLike<number>, along: number): { e: number; n: number; k: number; u: number } {
  let left = along * 100; const last = line.length / 2 - 1;
  for (let k = 0; k < last; k++) { const x = line[k * 2]!, y = line[k * 2 + 1]!, dx = line[k * 2 + 2]! - x, dy = line[k * 2 + 3]! - y, l = Math.hypot(dx, dy); if (left <= l || k === last - 1) { const u = l ? Math.max(0, Math.min(1, left / l)) : 0; return { e: (x + dx * u) / 100, n: (y + dy * u) / 100, k, u }; } left -= l; }
  return { e: line[0]! / 100, n: line[1]! / 100, k: 0, u: 0 };
}
/** What a height is read from, in metres of the national grid. */
export interface Under {
  /** The surface somebody whose feet are at `feet` stands on: the ground, or a deck no more than a step above them. */
  stand(e: number, n: number, feet: number): number | undefined;
  /** The ground alone. */
  ground(e: number, n: number): number | undefined;
  /** The deck under a point whose middle line lies nearest, or undefined where no deck is. */
  deck(e: number, n: number): number | undefined;
}
/** How far from a mouth a tunnel's floor slides from the heights of the bake onto the page's own ground, metres (cases/TUNNELS.md, 2). */
export const SLIDE = 100;
/** Metres above the sea on a road, `along` metres (national grid) from its first point; `now`: the height of the wheels a moment ago, if there was one.
 * In a tunnel its floor (bake/tunnels.ts), which within 100 m of a mouth slides onto the ground there; on a bridge its deck; elsewhere the road's
 * ground, or a deck that begins on the bank, if the wheels can step onto it. */
export function heightOn(w: Way, along: number, now: number | undefined, at: Under): number | undefined {
  const p = pointAlong(w.line, along);
  if (w.tunnel) { const h = w.heights, a = h?.[p.k], b = h?.[p.k + 1], base = a !== undefined && b !== undefined ? (a + (b - a) * p.u) / 100 : (a ?? b) !== undefined ? (a ?? b)! / 100 : undefined; if (base === undefined || !w.mouths) return base;
    let L = 0, y = base; const n = w.line.length / 2; for (let k = 1; k < n; k++) L += Math.hypot(w.line[k * 2]! - w.line[k * 2 - 2]!, w.line[k * 2 + 1]! - w.line[k * 2 - 1]!) / 100;
    for (const end of [0, 1]) { if (!(w.mouths & (1 << end))) continue; const reach = Math.min(SLIDE, w.mouths === 3 ? L / 2 : L), d = end ? L - along : along, m = end ? n - 1 : 0, g = at.ground(w.line[m * 2]! / 100, w.line[m * 2 + 1]! / 100), hm = h?.[m]; if (d >= reach || g === undefined || hm === undefined) continue; const t = 1 - Math.max(0, d) / reach; y += (g - hm / 100) * t * t * (3 - 2 * t); }
    return y; }
  if (w.bridge) { const d = at.deck(p.e, p.n); if (d !== undefined) return d; }
  return at.stand(p.e, p.n, now ?? at.ground(p.e, p.n) ?? 0);
}
