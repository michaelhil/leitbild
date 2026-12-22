// What is painted or stuck on: words in straight strokes, and stripes cut to a field.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../shared/math.ts";
import { faced } from "../../../wheel-loader/src/lib/badge.ts";

/** The letters that are used, each in strokes on a field of 4 by 6. */
const LETTERS: Readonly<Record<string, readonly (readonly Vec2[])[]>> = {
  A: [[[0, 0], [0, 4], [1, 6], [3, 6], [4, 4], [4, 0]], [[0, 2.4], [4, 2.4]]], B: [[[0, 0], [0, 6], [3.2, 6], [4, 5.2], [4, 3.9], [3.2, 3.1], [4, 2.3], [4, .8], [3.2, 0], [0, 0]], [[0, 3.1], [3.2, 3.1]]],
  D: [[[0, 0], [0, 6], [2.8, 6], [4, 4.8], [4, 1.2], [2.8, 0], [0, 0]]], E: [[[4, 6], [0, 6], [0, 0], [4, 0]], [[0, 3.1], [3.2, 3.1]]], G: [[[4, 4.8], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2.8], [2.2, 2.8]]],
  I: [[[2, 0], [2, 6]]], N: [[[0, 0], [0, 6], [4, 0], [4, 6]]], O: [[[1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 1], [3, 0], [1, 0]]], R: [[[0, 0], [0, 6], [3.2, 6], [4, 5.2], [4, 3.7], [3.2, 2.9], [0, 2.9]], [[2, 2.9], [4, 0]]],
  "0": [[[1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 1], [3, 0], [1, 0]]], "1": [[[.8, 4.6], [2.4, 6], [2.4, 0]]],
};
/** Words of so high letters, upright on a face that looks the way `out`, their middle at a place on it. */
export function words(c: Ctx, text: string, high: number, at: Vec3, out: Vec3): Mesh[] {
  const k = c.kit, thick = (c.arr("body.mark") as number[])[1]!, half = c.p("words.thick") * high / 2, sx = (c.p("words.wide") * high - 2 * half) / 4, sy = (high - 2 * half) / 6, step = (c.p("words.wide") + c.p("words.gap")) * high, left = -((text.length - 1) * step + 4 * sx) / 2, on = faced(c, at, out);
  return !c.p("words.draw") ? [] : [...text].flatMap((letter, i) => (LETTERS[letter] ?? []).flatMap((line) => line.slice(1).map((b, n) => {
    const [p, q] = [line[n]!, b].map(([x, y]): Vec2 => [left + i * step + x * sx, y * sy - 3 * sy]) as [Vec2, Vec2], l = Math.hypot(q[0] - p[0], q[1] - p[1]), ex = (q[0] - p[0]) / l * half, ey = (q[1] - p[1]) / l * half;
    return on(k.extrude([[p[0] - ex + ey, p[1] - ey - ex], [q[0] + ex + ey, q[1] + ey - ex], [q[0] + ex - ey, q[1] + ey + ex], [p[0] - ex - ey, p[1] - ey + ex]], thick));
  })));
}
type Four = readonly [number, number, number, number];
/** What of an outline lies on one side of a line across a coordinate. */
const cut = (o: Vec2[], axis: 0 | 1, at: number, above: boolean): Vec2[] => o.flatMap((p, i): Vec2[] => { const q = o[(i + 1) % o.length]!, a = above ? p[axis] - at : at - p[axis], b = above ? q[axis] - at : at - q[axis], t = a / (a - b), m: Vec2 = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; return a >= 0 ? b < 0 ? [p, m] : [p] : b > 0 ? [m] : []; });
/** Every other stripe of a field [aside, up], rising at 45 degrees to the middle: outlines. */
export function stripes([a, b, low, high]: Four, pitch: number): Vec2[][] {
  const out: Vec2[][] = []; for (let n = Math.floor((low + a) / pitch); n * pitch < high + b; n++) { const c = n * pitch, o = cut(cut([[a, c - a], [b, c - b], [b, c - b + pitch / 2], [a, c - a + pitch / 2]], 1, low, true), 1, high, false); if (o.length > 2) out.push(o.filter((p, i) => { const q = o[(i + 1) % o.length]!; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; })); } return out.filter((o) => o.length > 2);
}
