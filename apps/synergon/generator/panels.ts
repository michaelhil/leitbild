// Curved sheet and soft things: what a vehicle, its lining, its furniture and what people carry are made of. A panel is an outline
// laid on a surface and given a thickness; a ribbon is a line on that surface with a width (a shut line, a rub strip); a soft box has
// a real radius on every edge. Every function returns closed solids with their faces outward (solids.ts refuses anything else).
// No sizes in here. lattice.ts does grids of cells with openings, skin.ts turned parts and free skins.
import { shade, type Mesh } from "./kit.ts";
import type { Vec2, Vec3 } from "./math.ts";

/** A surface: where the point (a, b) of a flat drawing lies, `d` metres out from it. */
export type Surface = (a: number, b: number, d: number) => Vec3;

/** An outline whose long sides have points at most `step` apart, so that it can follow a curve. */
export function dense(outline: Vec2[], step: number, open = false): Vec2[] {
  return outline.flatMap((p, i) => {
    const q = outline[(i + 1) % outline.length]!; if (open && i === outline.length - 1) return [p];
    const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / step - 1e-9)); return Array.from({ length: n }, (_, k): Vec2 => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]);
  });
}
/** A rectangle from (a0, b0) to (a1, b1) with its corners rounded, one radius or one for each, counter-clockwise from (a0, b0). */
export function softRect(a0: number, b0: number, a1: number, b1: number, r: number | [number, number, number, number], n = 5): Vec2[] {
  const R = typeof r === "number" ? [r, r, r, r] : r, at: [number, number, number][] = [[a0, b0, Math.PI], [a1, b0, 1.5 * Math.PI], [a1, b1, 0], [a0, b1, Math.PI / 2]];
  return at.flatMap(([x, y, from], k) => {
    const q = R[k]!; if (q <= 0) return [[x, y] as Vec2];
    const cx = x + (x === a0 ? q : -q), cy = y + (y === b0 ? q : -q); return Array.from({ length: n + 1 }, (_, i): Vec2 => [cx + q * Math.cos(from + ((Math.PI / 2) * i) / n), cy + q * Math.sin(from + ((Math.PI / 2) * i) / n)]);
  });
}
const middle = (o: Vec2[]): Vec2 => [(Math.min(...o.map((p) => p[0])) + Math.max(...o.map((p) => p[0]))) / 2, (Math.min(...o.map((p) => p[1])) + Math.max(...o.map((p) => p[1]))) / 2];
/** The outline drawn in by `by` along the lines that halve its corners: as the kit's offsetOutline, which cuts very sharp corners short. */
export function drawnIn(o: Vec2[], by: number): Vec2[] {
  const n = o.length, area = o.reduce((s, p, i) => s + p[0] * o[(i + 1) % n]![1] - o[(i + 1) % n]![0] * p[1], 0), turn = Math.sign(area) || 1;
  return o.map((p, i) => {
    const a = o[(i + n - 1) % n]!, b = o[(i + 1) % n]!, u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(u[0]!, u[1]!) || 1, lv = Math.hypot(v[0]!, v[1]!) || 1;
    const nu = [-u[1]! / lu, u[0]! / lu], nv = [-v[1]! / lv, v[0]! / lv], m = [nu[0]! + nv[0]!, nu[1]! + nv[1]!], l = m[0]! * m[0]! + m[1]! * m[1]! || 1, k = (2 * by * turn) / l; return [p[0] + m[0]! * k, p[1] + m[1]! * k];
  });
}

/** An outline on a surface, from depth d0 to d1 (d1 the side that is seen), its seen edge broken by `bevel`. `rings` of points between the
 *  edge and the middle let it follow a curve; the outline must be seen whole from its middle. */
export function panel(outline: Vec2[], at: Surface, d0: number, d1: number, o: { rings?: number; bevel?: number; crease?: number; middle?: Vec2 } = {}): Mesh {
  const n = outline.length, c = o.middle ?? middle(outline), rings = o.rings ?? 1, b = o.bevel ?? 0, sign = Math.sign(d1 - d0), pts: Vec3[] = [], tris: number[] = [];
  const loop = (line: Vec2[], d: number) => { const from = pts.length; for (const [x, y] of line) pts.push(at(x, y, d)); return from; };
  const join = (p: number, q: number) => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; tris.push(p + i, p + j, q + j, p + i, q + j, q + i); } };
  const face = (line: Vec2[], d: number) => {
    const first = loop(line, d); let last = first;
    for (let k = rings - 1; k >= 1; k--) { const next = loop(line.map((p): Vec2 => [c[0] + ((p[0] - c[0]) * k) / rings, c[1] + ((p[1] - c[1]) * k) / rings]), d); join(last, next); last = next; }
    const m = pts.push(at(c[0], c[1], d)) - 1; for (let i = 0; i < n; i++) tris.push(last + i, last + ((i + 1) % n), m); return first;
  };
  const seen = face(b ? drawnIn(outline, b) : outline, d1), at1 = b ? loop(outline, d1 - sign * b) : seen; if (b) join(at1, seen);
  const count = tris.length, hid = face(outline, d0); for (let t = count; t < tris.length; t += 3) [tris[t + 1], tris[t + 2]] = [tris[t + 2]!, tris[t + 1]!];   // the hidden face looks the other way
  join(hid, at1); return shade(pts, tris, { orient: true, crease: o.crease });
}

/** A line on a surface with a width, from depth d0 to d1. `closed`: it comes back to its start. */
export function ribbon(line: Vec2[], width: number, at: Surface, d0: number, d1: number, o: { closed?: boolean; crease?: number } = {}): Mesh {
  const n = line.length, pts: Vec3[] = [], tris: number[] = [], h = width / 2;
  line.forEach((p, i) => {
    const a = line[o.closed ? (i + n - 1) % n : Math.max(0, i - 1)]!, b = line[o.closed ? (i + 1) % n : Math.min(n - 1, i + 1)]!, unit = (q: Vec2, r: Vec2) => { const l = Math.hypot(r[0] - q[0], r[1] - q[1]); return l < 1e-9 ? undefined : [(r[0] - q[0]) / l, (r[1] - q[1]) / l]; };
    const u = unit(a, p) ?? unit(p, b)!, v = unit(p, b) ?? u, m = [-(u[1]! + v[1]!), u[0]! + v[0]!], k = (2 * h) / (m[0]! * m[0]! + m[1]! * m[1]!), s: Vec2 = [m[0]! * k, m[1]! * k];
    for (const [side, d] of [[1, d0], [-1, d0], [-1, d1], [1, d1]] as const) pts.push(at(p[0] + side * s[0], p[1] + side * s[1], d));
  });
  for (let i = 0; i < (o.closed ? n : n - 1); i++) for (let k = 0; k < 4; k++) { const a = 4 * i + k, b = 4 * i + ((k + 1) % 4), c = 4 * ((i + 1) % n) + ((k + 1) % 4), d = 4 * ((i + 1) % n) + k; tris.push(a, b, c, a, c, d); }
  if (!o.closed) { const e = 4 * (n - 1); tris.push(0, 2, 1, 0, 3, 2, e, e + 1, e + 2, e, e + 2, e + 3); }
  return shade(pts, tris, { orient: true, crease: o.crease });
}

/** A box with a radius on every edge, standing on z = 0, centred in x and y: cushions, cases, bags. `n` facets to a quarter turn. */
export function softBox(sx: number, sy: number, sz: number, r: number, n = 3, crease = 60): Mesh {
  const q = Math.min(r, sx / 2, sy / 2, sz / 2), pts: Vec3[] = [], tris: number[] = [], rows: number[][] = [], m = 4 * (n + 1);
  for (let j = 0; j <= 2 * n + 1; j++) {
    const up = j > n, t = ((up ? j - 1 : j) / n - 1) * (Math.PI / 2), ring: number[] = [], c = Math.cos(t), z = (up ? sz - q : q) + q * Math.sin(t);
    for (let i = 0; i < m; i++) { const k = Math.floor(i / (n + 1)), a = ((k + (i % (n + 1)) / n) * Math.PI) / 2, x = (k === 0 || k === 3 ? 1 : -1) * (sx / 2 - q), y = (k < 2 ? 1 : -1) * (sy / 2 - q); ring.push(pts.push([x + q * c * Math.cos(a), y + q * c * Math.sin(a), z]) - 1); }
    rows.push(ring);
  }
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < m; i++) { const k = (i + 1) % m, [a, b, c, d] = [rows[j]![i]!, rows[j]![k]!, rows[j + 1]![k]!, rows[j + 1]![i]!]; tris.push(a, b, c, a, c, d); }
  for (const [ring, up] of [[rows[0]!, false], [rows.at(-1)!, true]] as const) { const z = pts[ring[0]!]![2], mid = pts.push([0, 0, z]) - 1; for (let i = 0; i < m; i++) { const k = (i + 1) % m; if (up) tris.push(ring[i]!, ring[k]!, mid); else tris.push(ring[k]!, ring[i]!, mid); } }
  return shade(pts, tris, { orient: true, crease });
}

/** A closed sheet between two outlines with one point for each other: a frame round an opening, flat or on a surface. */
export function frame(outer: Vec2[], inner: Vec2[], at: Surface, d0: number, d1: number, o: { crease?: number } = {}): Mesh {
  if (outer.length !== inner.length) throw new Error(`frame: ${outer.length} points outside, ${inner.length} inside`);
  const n = outer.length, pts: Vec3[] = [], tris: number[] = []; for (const [line, d] of [[outer, d0], [inner, d0], [inner, d1], [outer, d1]] as const) for (const [x, y] of line) pts.push(at(x, y, d));
  for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, p = k * n, q = ((k + 1) % 4) * n; tris.push(p + i, p + j, q + j, p + i, q + j, q + i); }
  return shade(pts, tris, { orient: true, crease: o.crease });
}
