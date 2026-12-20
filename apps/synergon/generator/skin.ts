// Closed solids the kit has no operation for: one skin put together from loops of points. Every solid is welded, turned
// outward and refused when an edge is open, because the viewer cuts the model with a plane and fills the cut.
// Turned parts with bolt holes, rounded profiles, hexagon bolts, plates with a hole or slots, hollow pipes. lattice.ts does walls with
// openings; casting.ts, drum.ts and blades.ts build on this file. Some names are in both (turned, pipe, bends, hex): they differ.
import type { Kit, Mesh } from "./kit.ts";
import { type Vec2, type Vec3, add, sub, mul, dot, cross, len, norm } from "./math.ts";

export const TAU = 2 * Math.PI;
/** [radius, height] or [radius, height, corner]: the corner radius rounds that point (a small one gives a single chamfer). */
export type Corner = [number, number, number?];
export type Loop = number[];
export const polar = (r: number, a: number, z: number): Vec3 => [r * Math.cos(a), r * Math.sin(a), z];
export const azimuth = (p: Vec3) => Math.atan2(p[1], p[0]);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Skin {
  pts: Vec3[] = []; tris: number[] = [];
  add(p: Vec3) { this.pts.push(p); return this.pts.length - 1; }
  loop(ps: Vec3[]): Loop { return ps.map((p) => this.add(p)); }
  circle(r: number, z: number, n: number, start = 0): Loop { return this.loop(Array.from({ length: n }, (_, i) => polar(r, start + (i / n) * TAU, z))); }
  tri(a: number, b: number, c: number) { this.tris.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number) {   // split along the shorter diagonal
    const P = this.pts;
    if (len(sub(P[a], P[c])) <= len(sub(P[b], P[d]))) this.tris.push(a, b, c, a, c, d); else this.tris.push(a, b, d, b, c, d);
  }
  /** Quads between two loops of the same length; `open` leaves out the piece from the last point back to the first. */
  strip(A: Loop, B: Loop, open = false) {
    if (A.length !== B.length) throw new Error(`strip: ${A.length} points against ${B.length}`);
    for (let i = 0; i < A.length - (open ? 1 : 0); i++) { const j = (i + 1) % A.length; this.quad(A[i], A[j], B[j], B[i]); }
  }
  /** Triangles between two closed loops of any length, matched by angle (each loop goes once round). */
  zip(A: Loop, B: Loop, angle: (p: Vec3) => number = azimuth) {
    const order = (L: Loop, from: number) => {   // counter-clockwise from the first point at or after `from`, angles unwrapped
      const w = L.map((i) => { const d = (angle(this.pts[i]) - from) % TAU; const v = d < -1e-9 ? d + TAU : d; return { i, a: v > TAU - 1e-9 ? 0 : Math.max(0, v) }; });
      const s = w.sort((p, q) => p.a - q.a); return [...s, { i: s[0].i, a: s[0].a + TAU }];
    };
    const from = angle(this.pts[A[0]]), a = order(A, from), b = order(B, from);
    let i = 0, j = 0;
    while (i + 1 < a.length || j + 1 < b.length) {
      const mid = (L: typeof a, k: number) => (L[k].a + L[k + 1].a) / 2;
      if (j + 1 >= b.length || (i + 1 < a.length && mid(a, i) <= mid(b, j))) { this.tri(a[i].i, a[i + 1].i, b[j].i); i++; }
      else { this.tri(a[i].i, b[j + 1].i, b[j].i); j++; }
    }
  }
  /** Triangles between two open lines, matched by a rising coordinate; the two ends are joined by straight edges. */
  ladder(A: Loop, B: Loop, along: (p: Vec3) => number) {
    let i = 0, j = 0;
    const at = (L: Loop, k: number) => along(this.pts[L[k]]);
    while (i + 1 < A.length || j + 1 < B.length) {
      if (j + 1 >= B.length || (i + 1 < A.length && at(A, i + 1) <= at(B, j + 1))) { this.tri(A[i], A[i + 1], B[j]); i++; }
      else { this.tri(A[i], B[j + 1], B[j]); j++; }
    }
  }
  /** Circles along a line of [radius, height] joined one to the next; gives back the first and the last. */
  lathe(profile: Vec2[], n: number): [Loop, Loop] {
    const L = profile.map(([r, z]) => this.circle(r, z, n));
    for (let i = 0; i + 1 < L.length; i++) this.strip(L[i], L[i + 1]);
    return [L[0], L.at(-1)!];
  }
  fan(L: Loop, centre: Vec3) { const c = this.add(centre); L.forEach((a, i) => this.tri(a, L[(i + 1) % L.length], c)); }

  /** Weld, make every shell closed and outward, shade. Throws when an edge does not join exactly two triangles. */
  solid(k: Kit, crease?: number): Mesh {
    const id = new Map<string, number>(), w = this.pts.map((p) => { const key = p.map((v) => Math.round(v * 1e6)).join(); if (!id.has(key)) id.set(key, id.size); return id.get(key)!; });
    const first: number[] = []; w.forEach((v, i) => { first[v] ??= i; });
    const T: [number, number, number][] = [];
    for (let t = 0; t < this.tris.length; t += 3) { const [a, b, c] = [w[this.tris[t]], w[this.tris[t + 1]], w[this.tris[t + 2]]]; if (a !== b && b !== c && a !== c) T.push([a, b, c]); }
    const P = first.map((i) => this.pts[i]), edges = new Map<string, number[]>(), key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
    T.forEach((t, i) => { for (let e = 0; e < 3; e++) { const s = key(t[e], t[(e + 1) % 3]); const l = edges.get(s); if (l) l.push(i); else edges.set(s, [i]); } });
    const bad = [...edges].filter(([, l]) => l.length !== 2);
    if (bad.length) throw new Error(`skin: ${bad.length} edge(s) not shared by exactly two triangles, e.g. ${bad.slice(0, 3).map(([s, l]) => `${l.length}x at ${s.split(",").map((v) => `(${P[+v].map((x) => x.toFixed(4)).join(" ")})`).join(" - ")}`).join("; ")}`);
    const seen = new Uint8Array(T.length), out: number[] = [];
    for (let s = 0; s < T.length; s++) {
      if (seen[s]) continue;
      const shell = [s]; seen[s] = 1;
      for (let q = 0; q < shell.length; q++) {
        const t = T[shell[q]];
        for (let e = 0; e < 3; e++) {
          const a = t[e], b = t[(e + 1) % 3];
          for (const o of edges.get(key(a, b))!) if (!seen[o]) {
            const u = T[o], i = u.indexOf(a); if (u[(i + 1) % 3] === b) T[o] = [u[0], u[2], u[1]];
            seen[o] = 1; shell.push(o);
          }
        }
      }
      const vol = shell.reduce((v, i) => v + dot(P[T[i][0]], cross(P[T[i][1]], P[T[i][2]])), 0);
      for (const i of shell) { const [a, b, c] = T[i]; if (vol < 0) out.push(a, c, b); else out.push(a, b, c); }
    }
    return k.shade(P, out, { crease });
  }
}

/** A profile with its corners rounded: a corner up to `fine` metres becomes one chamfer, a larger one an arc. */
export function rounded(points: Corner[], closed = true, fine = 0.0101, step = 0.42): Vec2[] {
  const out: Vec2[] = [], n = points.length;
  points.forEach(([x, y, f], i) => {
    if (!f || (!closed && (i === 0 || i === n - 1))) { out.push([x, y]); return; }
    const a = points[(i + n - 1) % n], b = points[(i + 1) % n], la = Math.hypot(a[0] - x, a[1] - y), lb = Math.hypot(b[0] - x, b[1] - y);
    const u: Vec2 = [(a[0] - x) / la, (a[1] - y) / la], v: Vec2 = [(b[0] - x) / lb, (b[1] - y) / lb];
    const turn = Math.PI - Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1])));
    if (turn < 1e-3) { out.push([x, y]); return; }
    const back = Math.min(f * Math.tan(turn / 2), la * 0.49, lb * 0.49), r = back / Math.tan(turn / 2), far = r / Math.cos(turn / 2), m = [u[0] + v[0], u[1] + v[1]], l = Math.hypot(m[0], m[1]);
    const c: Vec2 = [x + (m[0] / l) * far, y + (m[1] / l) * far], s: Vec2 = [x + u[0] * back, y + u[1] * back], e: Vec2 = [x + v[0] * back, y + v[1] * back];
    const steps = f <= fine ? 1 : Math.max(2, Math.ceil(turn / step));
    for (let j = 0; j <= steps; j++) {
      const t = j / steps, w0 = Math.sin((1 - t) * turn) / Math.sin(turn), w1 = Math.sin(t * turn) / Math.sin(turn);
      out.push(j === 0 ? s : j === steps ? e : [c[0] + (s[0] - c[0]) * w0 + (e[0] - c[0]) * w1, c[1] + (s[1] - c[1]) * w0 + (e[1] - c[1]) * w1]);
    }
  });
  return out;
}

export const bezier = (p: Vec2[], n: number): Vec2[] => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n, s = 1 - t, w = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
  return [w.reduce((v, q, j) => v + q * p[j][0], 0), w.reduce((v, q, j) => v + q * p[j][1], 0)] as Vec2;
});

/** `count` equal round holes on a circle of radius `pitch`; `depth` makes them blind. The first is at angle 0. */
export interface Holes { count: number; pitch: number; radius: number; depth?: number; sides?: number }

/** One flat ring face between the loops `inner` and `outer` with round holes in it; gives back the holes' loops. */
export function holedRing(s: Skin, inner: Loop, outer: Loop, z: number, h: Holes): Loop[] {
  const sides = h.sides ?? 12, take = (L: Loop, q: number) => { const m = L.length / h.count; if (m % 2) throw new Error(`holes: ${L.length} points for ${h.count} holes (needs an even number each)`); return Array.from({ length: m + 1 }, (_, i) => L[(q * m + i - m / 2 + L.length) % L.length]); };
  return Array.from({ length: h.count }, (_, q) => {
    const a = (q / h.count) * TAU, c = polar(h.pitch, a, z), hole = s.loop(Array.from({ length: sides }, (_, i) => add(c, polar(h.radius, a + ((i + 0.5) / sides) * TAU, 0))));
    s.zip(hole, [...take(outer, q), ...take(inner, q).reverse()], (p) => Math.atan2(p[1] - c[1], p[0] - c[0]));
    return hole;
  });
}
/** The walls (and, for a blind hole, the bottom) that belong to the loops of one or two holed faces. */
export function holeWalls(s: Skin, top: Loop[], other: Loop[] | null, depth = 0) {
  top.forEach((L, i) => {
    if (other) { s.strip(L, other[i]); return; }
    const low = s.loop(L.map((p) => sub(s.pts[p], [0, 0, depth]))), c = low.reduce((v, p) => add(v, mul(s.pts[p], 1 / low.length)), [0, 0, 0] as Vec3);
    s.strip(L, low); s.fan(low, c);
  });
}

/** Turned part: a profile (closed, or from axis to axis) revolved about Z, with holes through its flat faces if asked. */
export function turned(k: Kit, profile: Vec2[], seg: number, o: { holes?: Holes; crease?: number } = {}): Mesh {
  const s = new Skin(), axis = (p: Vec2) => p[0] < 1e-9, open = axis(profile[0]) && axis(profile.at(-1)!), n = profile.length, holed: { z: number; loops: Loop[] }[] = [];
  const L = profile.map((p) => (axis(p) ? null : s.circle(p[0], p[1], seg)));
  for (let i = 0; i < (open ? n - 1 : n); i++) {
    const j = (i + 1) % n, p = profile[i], q = profile[j], h = o.holes;
    if (!L[i] && !L[j]) continue;
    if (!L[i]) { s.fan(L[j]!, [0, 0, p[1]]); continue; }
    if (!L[j]) { s.fan(L[i]!, [0, 0, q[1]]); continue; }
    const lo = Math.min(p[0], q[0]), hi = Math.max(p[0], q[0]);
    if (h && Math.abs(p[1] - q[1]) < 1e-9 && lo < h.pitch - h.radius && hi > h.pitch + h.radius) holed.push({ z: p[1], loops: holedRing(s, p[0] < q[0] ? L[i]! : L[j]!, p[0] < q[0] ? L[j]! : L[i]!, p[1], h) });
    else s.strip(L[i]!, L[j]!);
  }
  if (o.holes) {
    if (holed.length !== (o.holes.depth ? 1 : 2)) throw new Error(`turned: ${holed.length} flat face(s) take the holes`);
    holeWalls(s, holed[0].loops, holed[1]?.loops ?? null, o.holes.depth);
  }
  return s.solid(k, o.crease);
}

/** A ring section: rounded rectangle between two radii and two heights. */
export const ringOf = (k: Kit, ri: number, ro: number, z0: number, z1: number, seg: number, corner = 0, holes?: Holes) =>
  turned(k, rounded([[ri, z0, corner], [ro, z0, corner], [ro, z1, corner], [ri, z1, corner]]), seg, { holes });

export const around = (k: Kit, mesh: Mesh, n: number, start = 0) => k.merge(Array.from({ length: n }, (_, i) => k.rotate(mesh, [0, 0, 1], start + (i / n) * TAU)));

/** Hexagon head or nut standing on z = 0, top edge chamfered; `flats` is the width across flats. */
export function hex(k: Kit, flats: number, h: number, bevel = flats / 12): Mesh {
  const r = flats / Math.sqrt(3), at = (q: number, z: number) => Array.from({ length: 6 }, (_, i) => polar(q, (i / 6) * TAU, z));
  return k.loft([at(r, 0), at(r, h - bevel), at(r - bevel * 1.5, h)]);
}
/** Hexagon bolts on a circle, heads up (or down from `z`). */
export const bolts = (k: Kit, n: number, pitch: number, z: number, flats: number, h: number, o: { down?: boolean; start?: number } = {}) =>
  around(k, k.translate(o.down ? k.rotate(hex(k, flats, h), [1, 0, 0], Math.PI) : hex(k, flats, h), [pitch, 0, z]), n, o.start ?? 0);

/** A plate with one round hole: the outline (which must be seen whole from the hole's centre) pushed up by `t`. */
export function eyePlate(k: Kit, outline: Vec2[], centre: Vec2, r: number, t: number, sides = 20, bevel = 0): Mesh {
  const s = new Skin(), ang = (p: Vec3) => Math.atan2(p[1] - centre[1], p[0] - centre[0]), at = (o: Vec2[], z: number) => s.loop(o.map(([x, y]) => [x, y, z])), ins = bevel ? k.offsetOutline(outline, bevel) : outline;
  const hole = (z: number) => s.loop(Array.from({ length: sides }, (_, i) => add([centre[0], centre[1], z], polar(r, (i / sides) * TAU, 0))));
  const a = at(ins, 0), d = at(ins, t), h0 = hole(0), h1 = hole(t);
  if (bevel) { const b = at(outline, bevel), c = at(outline, t - bevel); s.strip(a, b); s.strip(b, c); s.strip(c, d); } else s.strip(a, d);
  s.zip(h0, a, ang); s.zip(h1, d, ang); s.strip(h0, h1);
  return s.solid(k);
}

/** A pipe's centreline with every corner replaced by an arc of radius `r`. */
export function bends(points: Vec3[], r: number, steps = 6): Vec3[] {
  const out: Vec3[] = [points[0]];
  for (let i = 1; i + 1 < points.length; i++) {
    const p = points[i], a = norm(sub(points[i - 1], p)), b = norm(sub(points[i + 1], p)), half = Math.acos(dot(a, b)) / 2, back = r / Math.tan(half), turn = Math.PI - 2 * half;
    const c = add(p, mul(norm(add(a, b)), r / Math.sin(half))), s = sub(add(p, mul(a, back)), c), e = sub(add(p, mul(b, back)), c);
    for (let j = 0; j <= steps; j++) { const t = j / steps; out.push(add(c, add(mul(s, Math.sin((1 - t) * turn) / Math.sin(turn)), mul(e, Math.sin(t * turn) / Math.sin(turn))))); }
  }
  return [...out, points.at(-1)!];
}
/** A hollow pipe along a line of points. */
export function pipe(k: Kit, path: Vec3[], ro: number, ri: number, seg = 12): Mesh {
  const s = new Skin(), tan = (i: number) => norm(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]));
  let u = norm(cross(Math.abs(tan(0)[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], tan(0)));
  const rings = path.map((p, i) => { const t = tan(i); u = norm(sub(u, mul(t, dot(u, t)))); const v = cross(t, u); return [ro, ri].map((r) => s.loop(Array.from({ length: seg }, (_, j) => add(p, add(mul(u, r * Math.cos((j / seg) * TAU)), mul(v, r * Math.sin((j / seg) * TAU))))))); });
  for (let i = 0; i + 1 < rings.length; i++) { s.strip(rings[i][0], rings[i + 1][0]); s.strip(rings[i][1], rings[i + 1][1]); }
  s.strip(rings[0][0], rings[0][1]); s.strip(rings.at(-1)![0], rings.at(-1)![1]);
  return s.solid(k, 60);
}

/** A plate on a grid of cells, some of them left out: sheet with square slots. `at` places (column line, row line, side 0 or 1);
 *  `wrap` joins the last column to the first, for a sleeve. */
export function cellPlate(k: Kit, cols: number, rows: number, filled: (c: number, r: number) => boolean, at: (c: number, r: number, side: number) => Vec3, wrap = false): Mesh {
  const s = new Skin(), id = new Map<string, number>(), col = (c: number) => wrap ? (c + cols) % cols : c, v = (col0: number, r: number, d: number) => { const c = col(col0), q = `${c},${r},${d}`; if (!id.has(q)) id.set(q, s.add(at(c, r, d))); return id.get(q)!; };
  const on = (c: number, r: number) => r >= 0 && r < rows && (wrap || (c >= 0 && c < cols)) && filled(col(c), r);
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) if (on(c, r)) {
    for (const d of [0, 1]) s.quad(v(c, r, d), v(c + 1, r, d), v(c + 1, r + 1, d), v(c, r + 1, d));
    if (!on(c - 1, r)) s.quad(v(c, r, 0), v(c, r + 1, 0), v(c, r + 1, 1), v(c, r, 1));
    if (!on(c + 1, r)) s.quad(v(c + 1, r, 0), v(c + 1, r + 1, 0), v(c + 1, r + 1, 1), v(c + 1, r, 1));
    if (!on(c, r - 1)) s.quad(v(c, r, 0), v(c + 1, r, 0), v(c + 1, r, 1), v(c, r, 1));
    if (!on(c, r + 1)) s.quad(v(c, r + 1, 0), v(c + 1, r + 1, 0), v(c + 1, r + 1, 1), v(c, r + 1, 1));
  }
  return s.solid(k);
}

/** Stands a mesh built along Z at point `p`, its Z along `d`. */
export function aim(k: Kit, mesh: Mesh, p: Vec3, d: Vec3): Mesh {
  const t = norm(d), axis = cross([0, 0, 1], t), a = Math.acos(Math.max(-1, Math.min(1, t[2])));
  return k.translate(a < 1e-9 ? mesh : k.rotate(mesh, len(axis) < 1e-9 ? [1, 0, 0] : axis, a), p);
}

/** A plate with any number of holes of any shape: the outline pushed up by `t`, its upper and lower rim broken by `bevel`. */
export function pierced(k: Kit, outline: Vec2[], holes: Vec2[][], t: number, bevel = 0, crease?: number): Mesh {
  const s = new Skin(), turn = (o: Vec2[], way: number) => (k.outlineArea(o) * way > 0 ? o : o.slice().reverse()), out = turn(outline, 1), ins = bevel ? k.offsetOutline(out, bevel) : out, cut = holes.map((h) => turn(h, -1));
  const side = (a: Vec2, b: Vec2, p: Vec2) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]), same = (a: Vec2, b: Vec2) => a[0] === b[0] && a[1] === b[1];
  const cross2 = (a: Vec2, b: Vec2, p: Vec2, q: Vec2) => !same(a, p) && !same(a, q) && !same(b, p) && !same(b, q) && side(a, b, p) * side(a, b, q) <= 0 && side(p, q, a) * side(p, q, b) <= 0;
  // one line round it all: each hole is joined to the nearest corner it sees, there and back
  type At = { p: Vec2; loop: number; i: number }; let line: At[] = ins.map((p, i) => ({ p, loop: 0, i })); const left = cut.map((h, n) => h.map((p, i) => ({ p, loop: n + 1, i })));
  while (left.length) {
    let best: { d: number; n: number; i: number; j: number } | undefined; const walls = [line, ...left];
    for (const [n, h] of left.entries()) for (const [i, a] of h.entries()) for (const [j, b] of line.entries()) {
      const d = Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]); if (best && d >= best.d) continue;
      if (!walls.some((w) => w.some((p, m) => cross2(a.p, b.p, p.p, w[(m + 1) % w.length]!.p)))) best = { d, n, i, j };
    }
    if (!best) throw new Error("pierced: a hole that nothing can be joined to; do two holes meet?");
    const [h] = left.splice(best.n, 1) as [At[]]; line = [...line.slice(0, best.j + 1), ...h.slice(best.i), ...h.slice(0, best.i + 1), ...line.slice(best.j)];
  }
  const ears: [At, At, At][] = [], rest = line.slice();
  while (rest.length > 3) {
    const n = rest.length, e = rest.findIndex((b, i) => { const a = rest[(i + n - 1) % n]!, c = rest[(i + 1) % n]!; return side(a.p, b.p, c.p) > 1e-13 && !rest.some(({ p }) => !same(p, a.p) && !same(p, b.p) && !same(p, c.p) && side(a.p, b.p, p) >= -1e-13 && side(b.p, c.p, p) >= -1e-13 && side(c.p, a.p, p) >= -1e-13); });
    if (e < 0) throw new Error("pierced: this outline with these holes cannot be divided into triangles"); ears.push([rest[(e + n - 1) % n]!, rest[e]!, rest[(e + 1) % n]!]); rest.splice(e, 1);
  }
  ears.push(rest as [At, At, At]);
  const at = (o: Vec2[], z: number) => s.loop(o.map(([x, y]) => [x, y, z])), low = [at(ins, 0), ...cut.map((h) => at(h, 0))], high = [at(ins, t), ...cut.map((h) => at(h, t))];
  for (const [a, b, c] of ears) { s.tri(...([a, b, c].map((q) => high[q.loop]![q.i]!) as [number, number, number])); s.tri(...([a, c, b].map((q) => low[q.loop]![q.i]!) as [number, number, number])); }
  if (bevel) { const b = at(out, bevel), c = at(out, t - bevel); s.strip(low[0]!, b); s.strip(b, c); s.strip(c, high[0]!); } else s.strip(low[0]!, high[0]!);
  cut.forEach((_, i) => s.strip(low[i + 1]!, high[i + 1]!));
  return s.solid(k, crease);
}

/** A block from one corner to the other with other blocks taken out of it: what fills the room round square things. */
export function carved(k: Kit, min: Vec3, max: Vec3, out: readonly (readonly [Vec3, Vec3])[]): Mesh {
  const s = new Skin(), lines = [0, 1, 2].map((a) => [...new Set([min[a]!, max[a]!, ...out.flatMap((b) => [b[0][a]!, b[1][a]!]).filter((v) => v > min[a]! && v < max[a]!)].map((v) => Math.round(v * 1e6) / 1e6))].sort((p, q) => p - q)), [X, Y, Z] = lines as [number[], number[], number[]];
  const full = (i: number, j: number, l: number) => { const p = [[X, i], [Y, j], [Z, l]].map(([L, n]) => { const q = L as number[], m = n as number; return m < 0 || m > q.length - 2 ? NaN : (q[m]! + q[m + 1]!) / 2; }); return !p.some(Number.isNaN) && !out.some(([a, b]) => p.every((v, n) => v > a[n]! && v < b[n]!)); };
  const ids = new Map<string, number>(), id = (i: number, j: number, l: number) => { const q = [i, j, l].join(); if (!ids.has(q)) ids.set(q, s.add([X[i]!, Y[j]!, Z[l]!])); return ids.get(q)!; }, quad = (...c: [number, number, number][]) => s.quad(...(c.map((q) => id(...q)) as [number, number, number, number]));
  for (let i = -1; i < X.length; i++) for (let j = -1; j < Y.length; j++) for (let l = -1; l < Z.length; l++) {
    const here = full(i, j, l);
    if (here !== full(i + 1, j, l)) quad([i + 1, j, l], [i + 1, j + 1, l], [i + 1, j + 1, l + 1], [i + 1, j, l + 1]);
    if (here !== full(i, j + 1, l)) quad([i, j + 1, l], [i + 1, j + 1, l], [i + 1, j + 1, l + 1], [i, j + 1, l + 1]);
    if (here !== full(i, j, l + 1)) quad([i, j, l + 1], [i + 1, j, l + 1], [i + 1, j + 1, l + 1], [i, j + 1, l + 1]);
  }
  return s.solid(k);
}

/** The same mesh with a place in a picture for every point [across, down], found from where the point lies and which way it faces: how dust comes to lie low, or on top. */
export const pictured = (m: Mesh, at: (p: Vec3, normal: Vec3) => Vec2): Mesh => { const three = (list: number[], i: number) => list.slice(3 * i, 3 * i + 3) as Vec3; return { ...m, uvs: Array.from({ length: m.positions.length / 3 }, (_, i) => at(three(m.positions, i), three(m.normals, i))).flat() }; };
