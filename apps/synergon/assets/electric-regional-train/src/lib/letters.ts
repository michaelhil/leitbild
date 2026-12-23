// Words as geometry: each letter is a few lines of a pen (params: letters.strokes), and each line one raised ribbon, so that it is read without a picture file.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import { cellPlate } from "../../../../generator/skin.ts";
import { list, type Vec2, type Vec3 } from "./plain.ts";

/** A word or number round its middle, read from left to right: `put` says where a point stands that is so far to the right and up, on the outer (0) or the inner face (1). */
export function written(c: Ctx, text: string, [high, wide, pen, room]: readonly [number, number, number, number], put: (right: number, up: number, face: number) => Vec3): Mesh[] {
  const signs = [...text].map((ch) => { const l = list(c, "letters.strokes").filter((s) => s[0] === ch.charCodeAt(0)); if (!l.length) throw new Error(`letters.strokes has no '${ch}'`); return l; });
  const broad = signs.map((l) => l[0]![1]! * wide), h = high - pen, blunt = c.p("letters.blunt"); let x = -(broad.reduce((a, b) => a + b, 0) + room * (signs.length - 1)) / 2;
  return signs.flatMap((lines, i) => {
    const from = x, w = broad[i]! - pen; x += broad[i]! + room;
    return lines.filter((l) => l.length > 2).map((l) => {
      const p = Array.from({ length: (l.length - 2) / 2 }, (_, n): Vec2 => [from + pen / 2 + l[2 * n + 2]! * w, (l[2 * n + 3]! - 1 / 2) * h]), way = p.slice(1).map((q, n): Vec2 => { const d = Math.hypot(q[0] - p[n]![0], q[1] - p[n]![1]); return [(q[0] - p[n]![0]) / d, (q[1] - p[n]![1]) / d]; });
      // at a bend the ribbon's edges meet on the line that halves it; at an end it goes on by half the pen's width
      const edge = p.map((q, n): [Vec2, Vec2] => { const a = way[Math.max(0, n - 1)]!, b = way[Math.min(way.length - 1, n)]!, m: Vec2 = [-a[1] - b[1], a[0] + b[0]], k = pen / Math.max(blunt, m[0] * m[0] + m[1] * m[1]), on = (n === way.length ? pen : n ? 0 : -pen) / 2, o: Vec2 = [q[0] + a[0] * on, q[1] + a[1] * on]; return [[o[0] - m[0] * k, o[1] - m[1] * k], [o[0] + m[0] * k, o[1] + m[1] * k]]; });
      return cellPlate(c.kit, way.length, 1, () => true, (n, r, d) => put(...edge[n]![r as 0 | 1], d));
    });
  });
}
