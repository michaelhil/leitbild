// Words as geometry: each letter is a few lines of a pen (params: letters.strokes), and each line one raised ribbon, so that it is read without a picture file.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import { Skin } from "../../../../generator/skin.ts";
import { list, type Vec2, type Vec3 } from "./plain.ts";

/** What is left of a convex outline on the side of a line where `n` · p is at most `most`. */
function clip(o: Vec2[], n: Vec2, most: number): Vec2[] {
  const far = o.map((p) => p[0] * n[0] + p[1] * n[1] - most).map((d) => (Math.abs(d) < 1e-7 ? 0 : d));
  return o.flatMap((p, i) => { const j = (i + 1) % o.length, a = far[i]!, b = far[j]!, q = o[j]!, u = a / (a - b); return [...(a <= 0 ? [p] : []), ...(a * b < 0 ? [[p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u] as Vec2] : [])]; });
}
/** Convex outlines that meet along whole edges, made one raised plate. */
function plate(c: Ctx, cells: Vec2[][], put: (right: number, up: number, face: number) => Vec3): Mesh {
  const s = new Skin(), id = new Map<string, number>(), name = (p: Vec2) => p.map((v) => Math.round(v * 1e6)).join(), v = (p: Vec2, d: number) => { const q = `${name(p)},${d}`; if (!id.has(q)) id.set(q, s.add(put(...p, d))); return id.get(q)!; };
  const tidy = cells.map((o) => o.filter((p, i) => name(p) !== name(o[(i + 1) % o.length]!))), edges = new Set(tidy.flatMap((o) => o.map((p, i) => `${name(p)}|${name(o[(i + 1) % o.length]!)}`)));
  for (const o of tidy) {
    for (const d of [0, 1]) for (let i = 1; i + 1 < o.length; i++) s.tri(v(o[0]!, d), v(o[i]!, d), v(o[i + 1]!, d));
    o.forEach((p, i) => { const q = o[(i + 1) % o.length]!; if (!edges.has(`${name(q)}|${name(p)}`)) s.quad(v(p, 0), v(q, 0), v(q, 1), v(p, 1)); });
  }
  return s.solid(c.kit);
}
/** A word or number round its middle, read from left to right: `put` says where a point stands that is so far to the right and up, on the outer (0) or the inner face (1). */
export function written(c: Ctx, text: string, [high, wide, pen, room]: readonly [number, number, number, number], put: (right: number, up: number, face: number) => Vec3): Mesh[] {
  const signs = [...text].map((ch) => { const l = list(c, "letters.strokes").filter((s) => s[0] === ch.charCodeAt(0)); if (!l.length) throw new Error(`letters.strokes has no '${ch}'`); return l; });
  const broad = signs.map((l) => l[0]![1]! * wide), h = high - pen, sharp = c.p("letters.sharp"); let x = -(broad.reduce((a, b) => a + b, 0) + room * (signs.length - 1)) / 2;
  return signs.flatMap((lines, i) => {
    const from = x, w = broad[i]! - pen; x += broad[i]! + room;
    const along = (a: Vec2, b: Vec2): Vec2 => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
    const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1], same = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6;
    const rows = lines.filter((l) => l.length > 2).map((l) => Array.from({ length: (l.length - 2) / 2 }, (_, n): Vec2 => [from + pen / 2 + l[2 * n + 2]! * w, (l[2 * n + 3]! - 1 / 2) * h])), all = rows.flat();
    // the letter's own frame: nothing goes beyond it, so that slanted lines end level with the upright ones
    const frame = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as Vec2[]).map((n) => [n, Math.max(...all.map((p) => dot(p, n))) + pen / 2] as const);
    // an end that lies on another line stops there; else it goes on by half the pen's width, and a slanted one at the top or the foot until it ends level. A ring closes in itself
    const reach = (q: Vec2, d: Vec2) => {
      const on = rows.some((r) => r.some((p, n) => { if (n && n + 1 < r.length && same(p, q)) return true; const b = r[n + 1]; if (!b || same(p, q) || same(b, q)) return false; const d = along(p, b), v: Vec2 = [q[0] - p[0], q[1] - p[1]], t = dot(v, d); return t > 0 && t < Math.hypot(b[0] - p[0], b[1] - p[1]) && Math.abs(v[0] * d[1] - v[1] * d[0]) < pen / 4; }));
      return on ? 0 : Math.abs(d[1]) > Math.abs(d[0]) / 2 && frame.slice(2).some(([n, most]) => dot(q, n) > most - pen / 2 - 1e-6) ? pen / 2 * (1 + Math.abs(d[0])) / Math.abs(d[1]) : pen / 2;
    };
    return rows.flatMap((all) => {
      const way = all.slice(1).map((q, n) => along(all[n]!, q)), bent = (n: number) => n > 0 && n < way.length && dot(way[n - 1]!, way[n]!) < sharp, cuts = all.flatMap((_, n) => (n === 0 || n === way.length || bent(n) ? [n] : []));
      return cuts.slice(1).map((to, m) => {
        const first = cuts[m]!, ring = same(all[0]!, all.at(-1)!), more = (n: number) => (bent(n) ? 3 * pen : ring ? 0 : reach(all[n]!, way[Math.min(n, way.length - 1)]!));
        // at a bend the ribbon's edges meet on the line that halves it
        const edge = Array.from({ length: to - first + 1 }, (_, i): [Vec2, Vec2] => { const n = first + i, a = way[Math.max(first, n - 1)]!, b = way[Math.min(to - 1, n)]!, v: Vec2 = [-a[1] - b[1], a[0] + b[0]], k = pen / dot(v, v), on = n === to ? more(n) : n === first ? -more(n) : 0, o: Vec2 = [all[n]![0] + a[0] * on, all[n]![1] + a[1] * on]; return [[o[0] - v[0] * k, o[1] - v[1] * k], [o[0] + v[0] * k, o[1] + v[1] * k]]; });
        const cells = edge.slice(1).map((e, i) => frame.reduce((o, [n, most]) => clip(o, n, most), [edge[i]![0], e[0], e[1], edge[i]![1]]));
        // at a sharp bend two ribbons meet: neither goes beyond the other's outer edge, and the tip is cut across
        for (const [n, i, other, turn] of [[first, 0, way[first - 1], 1], [to, cells.length - 1, way[to], -1]] as const) if (bent(n)) {
          const mine = way[turn > 0 ? n : n - 1]!, q = all[n]!, side: Vec2 = [-other![1], other![0]], out: Vec2 = dot(side, mine) * turn > 0 ? [-side[0], -side[1]] : side, tip = along([0, 0], [way[n - 1]![0] - way[n]![0], way[n - 1]![1] - way[n]![1]]);
          cells[i] = clip(clip(cells[i]!, out, dot(q, out) + pen / 2), tip, dot(q, tip) + pen * c.p("letters.tip"));
        }
        return plate(c, cells, put);
      });
    });
  });
}
