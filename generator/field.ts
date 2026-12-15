// Cast and welded bodies told as distances: a field says how far a point is from the surface (negative inside), simple fields are joined
// with fillets, cut out of one another and mirrored, and `solidOf` draws the surface where the field is nothing. Sharp edges stay
// sharp, flat faces get few triangles, round ones as many as `fine` asks. The result is one closed skin without inner walls, so a cut
// through it is clean. For what is turned or extruded, skin.ts and lattice.ts are simpler and smaller.
import type { Kit, Mesh } from "./kit.ts";
import { polygonDistance } from "./casting.ts";
import type { Vec2, Vec3 } from "./math.ts";

/** Distance to the surface, negative inside; never more than the true distance grows along a way. */
export type Field = (x: number, y: number, z: number) => number;

const far = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
/** A block between two corners, its edges rounded by `r`. */
export const block = (a: Vec3, b: Vec3, r = 0): Field => {
  const c = [0, 1, 2].map((i) => (a[i]! + b[i]!) / 2), h = [0, 1, 2].map((i) => Math.abs(b[i]! - a[i]!) / 2 - r);
  return (x, y, z) => { const u = Math.abs(x - c[0]!) - h[0]!, v = Math.abs(y - c[1]!) - h[1]!, w = Math.abs(z - c[2]!) - h[2]!, o = Math.max(u, v, w); return o <= 0 ? o - r : far(Math.max(u, 0), Math.max(v, 0), Math.max(w, 0)) - r; };
};
/** A round bar from `a` to `b`, its two end edges rounded by `r`. */
export const rod = (a: Vec3, b: Vec3, radius: number, r = 0): Field => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), e = d.map((v) => v / l);
  return (x, y, z) => { const p = x - a[0], q = y - a[1], s = z - a[2], t = p * e[0]! + q * e[1]! + s * e[2]!, u = Math.sqrt(Math.max(0, p * p + q * q + s * s - t * t)) - radius + r, v = Math.abs(t - l / 2) - l / 2 + r, o = Math.max(u, v); return o <= 0 ? o - r : far(Math.max(u, 0), Math.max(v, 0), 0) - r; };
};
/** An egg about `c` with the half axes `r`: not the true distance off its surface, but near it and smooth, so that a casting's bulge lights evenly. */
export const ellipsoid = (c: Vec3, r: Vec3): Field => (x, y, z) => {
  const p = [(x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]], k0 = far(p[0]!, p[1]!, p[2]!), k1 = far(p[0]! / r[0], p[1]! / r[1], p[2]! / r[2]);
  return k1 ? k0 * (k0 - 1) / k1 : -Math.min(...r);
};
/** A bar with round ends, thinning from `ra` at `a` to `rb` at `b`. */
export const limb = (a: Vec3, b: Vec3, ra: number, rb = ra): Field => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ll = d[0]! ** 2 + d[1]! ** 2 + d[2]! ** 2;
  return (x, y, z) => { const p = x - a[0], q = y - a[1], s = z - a[2], t = clamp((p * d[0]! + q * d[1]! + s * d[2]!) / ll, 0, 1); return far(p - d[0]! * t, q - d[1]! * t, s - d[2]! * t) - ra - (rb - ra) * t; };
};
/** A ring of round section about an axis through `c` along x (0), y (1) or z (2). */
export const torus = (c: Vec3, axis: 0 | 1 | 2, big: number, small: number): Field => (x, y, z) => { const p = [x - c[0], y - c[1], z - c[2]], a = p[axis]!; return far(far(p[(axis + 1) % 3]!, p[(axis + 2) % 3]!, 0) - big, a, 0) - small; };
/** A closed outline [radius, height] turned about the z axis. */
export const spun = (outline: Vec2[]): Field => { const d = polygonDistance(outline); return (x, y, z) => d(far(x, y, 0), z); };
/** A closed outline in two directions, as thick as from `lo` to `hi` along the third (0 = x, 1 = y, 2 = z; the outline's two follow it in turn: y z, z x, x y). */
export const slab = (outline: Vec2[], axis: 0 | 1 | 2, lo: number, hi: number, r = 0): Field => {
  const d = polygonDistance(outline), m = (lo + hi) / 2, h = (hi - lo) / 2 - r;
  return (x, y, z) => { const p = [x, y, z], u = d(p[(axis + 1) % 3]!, p[(axis + 2) % 3]!) + r, v = Math.abs(p[axis]! - m) - h, o = Math.max(u, v); return o <= 0 ? o - r : far(Math.max(u, 0), Math.max(v, 0), 0) - r; };
};
/** What lies on the far side of a plane from where `n` points. */
export const behind = (p: Vec3, n: Vec3): Field => { const l = Math.hypot(...n), [a, b, c] = n.map((v) => v / l) as Vec3; return (x, y, z) => (x - p[0]) * a + (y - p[1]) * b + (z - p[2]) * c; };

/** All of them together; where two meet, a fillet of about `k`. */
export const join = (k: number, ...f: Field[]): Field => (x, y, z) => { let d = Infinity; for (const g of f) { const e = g(x, y, z); if (k > 0 && Math.abs(d - e) < k) { const h = k - Math.abs(d - e); d = Math.min(d, e) - (h * h) / (4 * k); } else if (e < d) d = e; } return d; };
/** What is left of `f` without the others; the new edges broken by about `k`. */
export const cut = (f: Field, k: number, ...away: Field[]): Field => (x, y, z) => { let d = f(x, y, z); for (const g of away) { const e = -g(x, y, z); if (k > 0 && Math.abs(d - e) < k) { const h = k - Math.abs(d - e); d = Math.max(d, e) + (h * h) / (4 * k); } else if (e > d) d = e; } return d; };
/** What lies in all of them. */
export const within = (k: number, f: Field, ...g: Field[]): Field => cut(f, k, ...g.map((h): Field => (x, y, z) => -h(x, y, z)));
export const moved = (f: Field, d: Vec3): Field => (x, y, z) => f(x - d[0], y - d[1], z - d[2]);
/** Turned by `a` about the axis through the origin along x (0), y (1) or z (2). */
export const turnedBy = (f: Field, axis: 0 | 1 | 2, a: number): Field => { const c = Math.cos(a), s = Math.sin(a); return axis === 0 ? (x, y, z) => f(x, c * y + s * z, c * z - s * y) : axis === 1 ? (x, y, z) => f(c * x - s * z, y, c * z + s * x) : (x, y, z) => f(c * x + s * y, c * y - s * x, z); };
/** The same on both sides of the plane through the origin across x (0), y (1) or z (2). */
export const both = (f: Field, axis: 0 | 1 | 2): Field => axis === 0 ? (x, y, z) => f(Math.abs(x), y, z) : axis === 1 ? (x, y, z) => f(x, Math.abs(y), z) : (x, y, z) => f(x, y, Math.abs(z));
/** `n` times round the z axis: the one given, which lies in the direction of x, stands at the angle `start` and from there on. */
export const ringed = (f: Field, n: number, start = 0): Field => (x, y, z) => { const step = 2 * Math.PI / n, t = -start - Math.round((Math.atan2(y, x) - start) / step) * step, c = Math.cos(t), s = Math.sin(t); return f(c * x - s * y, s * x + c * y, z); };

/** The eight corners of a cell (bit 0 = x, 1 = y, 2 = z), its twelve edges and its six faces, each face's corners in turn. */
const EDGES: [number, number][] = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
const FACES = [[0, 2, 6, 4], [1, 3, 7, 5], [0, 1, 5, 4], [2, 3, 7, 6], [0, 1, 3, 2], [4, 5, 7, 6]];
const edgeOf = (a: number, b: number) => EDGES.findIndex(([p, q]) => (p === a && q === b) || (p === b && q === a));
const FACE_EDGES = FACES.map((f) => f.map((a, i) => edgeOf(a, f[(i + 1) % 4]!)));

export interface Sampling { /** from where to where; the surface must lie inside */ min: Vec3; max: Vec3; /** size of the cells it is found with: no wall and no gap thinner than twice this */ cell: number; /** how far a flat triangle may stand off the true surface */ fine: number; /** degrees between two faces from where an edge is drawn sharp */ crease?: number }

/** The surface of `f` as one closed mesh. */
export function solidOf(k: Kit, f: Field, o: Sampling): Mesh {
  const { cell, fine } = o, eps = cell * 1e-3, off = [.381, .427, .463];      // the grid never stands on a face that lies on a round number
  const lo = o.min.map((v, i) => v - cell * (1 + off[i]!)) as Vec3, n = o.max.map((v, i) => Math.ceil((v - lo[i]!) / cell) + 2), [nx, ny] = [n[0]! + 1, n[1]! + 1], nz = n[2]! + 1;
  const at = (i: number, j: number, l: number) => i + nx * (j + ny * l), px = (i: number) => lo[0] + i * cell, py = (j: number) => lo[1] + j * cell, pz = (l: number) => lo[2] + l * cell;
  // corners: whole blocks far from the surface are left at once
  const v = new Float32Array(nx * ny * nz).fill(1), B = 4;
  for (let a = 0; a < nx; a += B) for (let b = 0; b < ny; b += B) for (let c = 0; c < nz; c += B) {
    const h = (B / 2) * cell, d = f(px(a) + h, py(b) + h, pz(c) + h), away = Math.abs(d) > h * 1.9;
    for (let i = a; i < Math.min(nx, a + B); i++) for (let j = b; j < Math.min(ny, b + B); j++) for (let l = c; l < Math.min(nz, c + B); l++) v[at(i, j, l)] = away ? d : f(px(i), py(j), pz(l));
  }
  const grad = (x: number, y: number, z: number): Vec3 => { const g: Vec3 = [f(x + eps, y, z) - f(x - eps, y, z), f(x, y + eps, z) - f(x, y - eps, z), f(x, y, z + eps) - f(x, y, z - eps)], l = far(...g) || 1; return [g[0] / l, g[1] / l, g[2] / l]; };
  // where the grid's lines go through the surface, and how it lies there
  const hits = new Map<number, { p: Vec3; n: Vec3 }>(), step = [1, nx, nx * ny], hit = (c: number, axis: number, i: number, j: number, l: number) => {
    const key = c * 3 + axis, known = hits.get(key); if (known) return known;
    const p: Vec3 = [px(i), py(j), pz(l)], a = p[axis]!; let t0 = 0, t1 = 1, s0 = v[c]!, s1 = v[c + step[axis]!]!; const inside = s0 < 0;
    for (let r = 0; r < 40 && t1 - t0 > 1e-7; r++) { const t = r % 3 === 2 ? (t0 + t1) / 2 : clamp(t0 + (t1 - t0) * s0 / (s0 - s1), t0 + (t1 - t0) * .02, t1 - (t1 - t0) * .02); p[axis] = a + t * cell; const s = f(...p); if (s < 0 === inside) { t0 = t; s0 = s; } else { t1 = t; s1 = s; } if (Math.abs(s) < 1e-8) break; }
    const h = { p, n: grad(...p) }; hits.set(key, h); return h;
  };
  // one point for every piece of the surface in a cell (two that only touch at a corner stay two, so that no edge has four faces)
  const pts: Vec3[] = [], of = new Map<number, number>(), tris: number[] = [];
  for (let l = 0; l + 1 < nz; l++) for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
    const c = at(i, j, l), s = [0, 1, 2, 3, 4, 5, 6, 7].map((q) => v[c + (q & 1) + nx * ((q >> 1) & 1) + nx * ny * (q >> 2)]! < 0), count = s.filter(Boolean).length; if (!count || count === 8) continue;
    const group = EDGES.map(([a, b], e) => s[a] !== s[b] ? e : -1), root = (e: number): number => group[e] === e ? e : root(group[e]!);
    FACES.forEach((face, q) => {
      const crossed = FACE_EDGES[q]!.filter((e) => group[e]! >= 0); if (crossed.length === 2) group[root(crossed[0]!)] = root(crossed[1]!);
      else if (crossed.length === 4) face.forEach((corner, w) => { if (s[corner]) group[root(FACE_EDGES[q]![w]!)] = root(FACE_EDGES[q]![(w + 3) % 4]!); });
    });
    const pieces = new Map<number, number[]>(); EDGES.forEach((_, e) => { if (group[e]! >= 0) { const r = root(e); pieces.set(r, [...pieces.get(r) ?? [], e]); } });
    for (const es of pieces.values()) {
      const hs = es.map((e) => { const [a] = EDGES[e]!, ai = a & 1, aj = (a >> 1) & 1, al = a >> 2; return hit(c + ai + nx * aj + nx * ny * al, e >> 2, i + ai, j + aj, l + al); });
      const m = [0, 1, 2].map((w) => hs.reduce((t, h) => t + h.p[w]!, 0) / hs.length) as Vec3, A = [[.02, 0, 0], [0, .02, 0], [0, 0, .02]], r = [0, 0, 0];
      for (const h of hs) { const d = h.n[0] * (h.p[0] - m[0]) + h.n[1] * (h.p[1] - m[1]) + h.n[2] * (h.p[2] - m[2]); for (let a = 0; a < 3; a++) { r[a]! += h.n[a]! * d; for (let b = 0; b < 3; b++) A[a]![b]! += h.n[a]! * h.n[b]!; } }
      const x = solve(A, r), p = m.map((w, a) => clamp(w + x[a]!, lo[a]! + cell * ([i, j, l][a]! + .02), lo[a]! + cell * ([i, j, l][a]! + .98))) as Vec3;
      for (const e of es) of.set(c * 12 + e, pts.length); pts.push(p);
    }
  }
  // four cells round every crossed line of the grid
  for (const key of hits.keys()) {
    const c = Math.floor(key / 3), axis = key % 3, b = (axis + 1) % 3, d = (axis + 2) % 3, L = (p: number, q: number) => { const e = EDGES.findIndex(([a, z]) => z - a === 1 << axis && ((a >> b) & 1) === p && ((a >> d) & 1) === q); return of.get((c - p * step[b]! - q * step[d]!) * 12 + e)!; };
    const q = [L(1, 1), L(0, 1), L(0, 0), L(1, 0)], w = v[c]! < 0 ? q : q.reverse(); if (q.some((x) => x === undefined)) throw new Error(`field: the surface reaches out of the box it was looked for in, near ${hits.get(key)!.p.map((x) => x.toFixed(3)).join(" ")}`);
    const [p0, p1, p2, p3] = w.map((x) => pts[x]!) as [Vec3, Vec3, Vec3, Vec3], D = (a: Vec3, z: Vec3) => far(a[0] - z[0], a[1] - z[1], a[2] - z[2]);
    if (D(p0, p2) <= D(p1, p3)) tris.push(w[0]!, w[1]!, w[2]!, w[0]!, w[2]!, w[3]!); else tris.push(w[1]!, w[2]!, w[3]!, w[1]!, w[3]!, w[0]!);
  }
  const { P, T } = fewer(pts, tris, fine);
  return shaded(k, P, T, grad, o.crease ?? 32);
}

/** Three equations in three unknowns. */
function solve(A: number[][], r: number[]): Vec3 {
  const [a, b, c] = A as [number[], number[], number[]], det = a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) - a[1]! * (b[0]! * c[2]! - b[2]! * c[0]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!), by = (i: number) => { const M = [a, b, c].map((l, j) => l.map((v, q) => q === i ? r[j]! : v)) as [number[], number[], number[]]; return (M[0][0]! * (M[1][1]! * M[2][2]! - M[1][2]! * M[2][1]!) - M[0][1]! * (M[1][0]! * M[2][2]! - M[1][2]! * M[2][0]!) + M[0][2]! * (M[1][0]! * M[2][1]! - M[1][1]! * M[2][0]!)) / det; };
  return [by(0), by(1), by(2)];
}

/** Draws edges together as long as the surface stays within `fine` of where it was (Garland and Heckbert's measure), cheapest first. */
function fewer(pts: Vec3[], tris: number[], fine: number): { P: Vec3[]; T: number[] } {
  const n = pts.length, P = Float64Array.from(pts.flat()), T = Int32Array.from(tris), faces: number[][] = Array.from({ length: n }, () => []), age = new Int32Array(n), N = new Float64Array(4);
  const Q = new Float64Array(n * 11), S = new Float64Array(11), to = new Float64Array(3);      // for each point ten numbers: a sum of squared distances to planes, weighed by area, and the area; the sum of two; a place
  const normal = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number) => { const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az, x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z) || 1e-300; N[0] = x / l; N[1] = y / l; N[2] = z / l; N[3] = l / 2; };
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t]! * 3, b = T[t + 1]! * 3, c = T[t + 2]! * 3; normal(P[a]!, P[a + 1]!, P[a + 2]!, P[b]!, P[b + 1]!, P[b + 2]!, P[c]!, P[c + 1]!, P[c + 2]!);
    const x = N[0]!, y = N[1]!, z = N[2]!, d = -(x * P[a]! + y * P[a + 1]! + z * P[a + 2]!), q = [x * x, x * y, x * z, x * d, y * y, y * z, y * d, z * z, z * d, d * d, 1];
    for (let e = 0; e < 3; e++) { const i = T[t + e]!; faces[i]!.push(t); for (let w = 0; w < 11; w++) Q[i * 11 + w]! += q[w]! * N[3]!; }
  }
  const error = (x: number, y: number, z: number) => Math.max(0, S[0]! * x * x + 2 * S[1]! * x * y + 2 * S[2]! * x * z + 2 * S[3]! * x + S[4]! * y * y + 2 * S[5]! * y * z + 2 * S[6]! * y + S[7]! * z * z + 2 * S[8]! * z + S[9]!) / Math.max(1e-18, S[10]!);
  /** Where two points are best drawn together (left in `to`), and what that costs. */
  const best = (i: number, j: number): number => {
    for (let w = 0; w < 11; w++) S[w] = Q[i * 11 + w]! + Q[j * 11 + w]!;
    const ax = P[i * 3]!, ay = P[i * 3 + 1]!, az = P[i * 3 + 2]!, bx = P[j * 3]!, by = P[j * 3 + 1]!, bz = P[j * 3 + 2]!, mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2, g = 1e-3 * S[10]!, l = (ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2;
    const a = S[0]! + g, b = S[1]!, c = S[2]!, d = S[4]! + g, e = S[5]!, h = S[7]! + g, r = g * mx - S[3]!, s = g * my - S[6]!, t = g * mz - S[8]!, A = d * h - e * e, B = c * e - b * h, C = b * e - c * d, det = a * A + b * B + c * C;
    const x = (r * A + s * B + t * C) / det, y = (r * B + s * (a * h - c * c) + t * (b * c - a * e)) / det, z = (r * C + s * (b * c - a * e) + t * (a * d - b * b)) / det; let cost = Infinity;
    const take = (x: number, y: number, z: number) => { const v = error(x, y, z); if (v < cost) { cost = v; to[0] = x; to[1] = y; to[2] = z; } };
    if ((x - mx) ** 2 + (y - my) ** 2 + (z - mz) ** 2 < l) take(x, y, z); take(mx, my, mz); take(ax, ay, az); take(bx, by, bz);
    return cost + l * 1e-7;
  };
  // the edges wait in a heap, each with its cost, its ends, how old they were and the new place
  const cost: number[] = [], ends: number[] = [], place: number[] = [], heap: number[] = [], limit = fine * fine / 3, less = (a: number, b: number) => cost[a]! < cost[b]! || (cost[a] === cost[b] && a < b);
  const offer = (i: number, j: number) => { const a = Math.min(i, j), b = Math.max(i, j), e = best(a, b); if (e >= limit) return; const id = cost.push(e) - 1; ends.push(a, b, age[a]!, age[b]!); place.push(to[0]!, to[1]!, to[2]!); let q = heap.push(id) - 1; while (q) { const u = (q - 1) >> 1; if (!less(id, heap[u]!)) break; heap[q] = heap[u]!; q = u; } heap[q] = id; };
  const pop = () => { const top = heap[0]!, last = heap.pop()!, m = heap.length; if (m) { let q = 0; for (;;) { let s = 2 * q + 1; if (s >= m) break; if (s + 1 < m && less(heap[s + 1]!, heap[s]!)) s++; if (!less(heap[s]!, last)) break; heap[q] = heap[s]!; q = s; } heap[q] = last; } return top; };
  const round = (i: number) => { const s: number[] = []; for (const t of faces[i]!) for (let w = 0; w < 3; w++) { const v = T[t + w]!; if (v !== i && !s.includes(v)) s.push(v); } return s; };
  /** Whether a face may have its corner `i` at `x y z`: it must not turn over, nor become a needle that it was not. */
  const fits = (t: number, i: number, x: number, y: number, z: number) => {
    const o: number[] = [], p: number[] = []; for (let w = 0; w < 3; w++) { const v = T[t + w]!; o.push(P[v * 3]!, P[v * 3 + 1]!, P[v * 3 + 2]!); if (v === i) p.push(x, y, z); else p.push(P[v * 3]!, P[v * 3 + 1]!, P[v * 3 + 2]!); }
    const long = (q: number[]) => { let m = 0; for (let a = 0; a < 9; a += 3) { const b = (a + 3) % 9; m = Math.max(m, (q[a]! - q[b]!) ** 2 + (q[a + 1]! - q[b + 1]!) ** 2 + (q[a + 2]! - q[b + 2]!) ** 2); } return m; };
    normal(...o as [number, number, number, number, number, number, number, number, number]); const [a, b, c, was] = N as unknown as [number, number, number, number]; normal(...p as [number, number, number, number, number, number, number, number, number]);
    const shape = N[3]! / long(p); return a * N[0]! + b * N[1]! + c * N[2]! > .5 && N[3]! > 1e-10 && (shape > .004 || shape > was / long(o));
  };
  for (let t = 0; t < T.length; t += 3) for (let w = 0; w < 3; w++) { const a = T[t + w]!, b = T[t + (w + 1) % 3]!; if (a < b) offer(a, b); }
  while (heap.length) {
    const id = pop(), a = ends[id * 4]!, b = ends[id * 4 + 1]!; if (age[a] !== ends[id * 4 + 2] || age[b] !== ends[id * 4 + 3]) continue;
    const fa = faces[a]!, fb = faces[b]!, gone = fa.filter((t) => fb.includes(t)); if (gone.length !== 2) continue;
    const na = round(a), nb = round(b); if (na.filter((x) => nb.includes(x)).length !== 2 || na.length + nb.length < 8) continue;
    const x = place[id * 3]!, y = place[id * 3 + 1]!, z = place[id * 3 + 2]!; if (!fa.every((t) => gone.includes(t) || fits(t, a, x, y, z)) || !fb.every((t) => gone.includes(t) || fits(t, b, x, y, z))) continue;
    for (const t of gone) for (let w = 0; w < 3; w++) { const v = T[t + w]!; if (v !== a && v !== b) faces[v] = faces[v]!.filter((q) => q !== t); }
    for (const t of fb) for (let w = 0; w < 3; w++) if (T[t + w] === b) T[t + w] = a;
    faces[a] = [...fa, ...fb].filter((t) => !gone.includes(t)); faces[b] = []; for (const t of gone) T[t] = -1;
    P[a * 3] = x; P[a * 3 + 1] = y; P[a * 3 + 2] = z; for (let w = 0; w < 11; w++) Q[a * 11 + w]! += Q[b * 11 + w]!; age[a]!++; age[b]!++;
    for (const v of round(a)) offer(a, v);
  }
  const ids = new Map<number, number>(), out: Vec3[] = [], keep: number[] = [];
  for (let t = 0; t < T.length; t += 3) if (T[t]! >= 0) for (let w = 0; w < 3; w++) { const i = T[t + w]!; if (!ids.has(i)) { ids.set(i, out.length); out.push([P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!]); } keep.push(ids.get(i)!); }
  return { P: out, T: keep };
}

/** Normals from the field itself, so that a round face looks round however few triangles it has; split where faces meet at a sharp edge. */
function shaded(k: Kit, P: Vec3[], T: number[], grad: (x: number, y: number, z: number) => Vec3, crease: number): Mesh {
  const mesh: Mesh = { positions: [], normals: [], indices: new Array(T.length) }, at: number[][] = P.map(() => []), N: Vec3[] = new Array(T.length), cos = Math.cos(crease * Math.PI / 180), W: number[] = new Array(T.length);
  for (let t = 0; t < T.length; t += 3) {
    const [a, b, c] = [P[T[t]!]!, P[T[t + 1]!]!, P[T[t + 2]!]!], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], x: Vec3 = [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!], l = Math.hypot(...x), flat: Vec3 = [x[0] / l, x[1] / l, x[2] / l];
    for (let e = 0; e < 3; e++) {      // a part of the way into the face: a corner on an edge takes this side of it, and one where a fillet begins does not bend the light on the long face beside it
      const p = P[T[t + e]!]!, m = [0, 1, 2].map((i) => (a[i]! + b[i]! + c[i]!) / 3 - p[i]!), s = .15, g = grad(p[0] + m[0]! * s, p[1] + m[1]! * s, p[2] + m[2]! * s);
      N[t + e] = g[0] * flat[0] + g[1] * flat[1] + g[2] * flat[2] > .5 ? g : flat; W[t + e] = l; at[T[t + e]!]!.push(t + e);
    }
  }
  at.forEach((cs, i) => {
    const group = cs.map((_, a) => a), root = (a: number): number => group[a] === a ? a : root(group[a]!);
    cs.forEach((a, x) => cs.forEach((b, y) => { if (y > x && N[a]![0] * N[b]![0] + N[a]![1] * N[b]![1] + N[a]![2] * N[b]![2] > cos) group[root(x)] = root(y); }));
    const made = new Map<number, number>(); cs.forEach((c, x) => {
      const r = root(x); if (!made.has(r)) {
        const s = [0, 0, 0]; cs.forEach((d, y) => { if (root(y) === r) for (let e = 0; e < 3; e++) s[e]! += N[d]![e]! * W[d]!; }); const l = Math.hypot(...s) || 1; made.set(r, mesh.positions.length / 3); mesh.positions.push(...P[i]!); mesh.normals.push(s[0]! / l, s[1]! / l, s[2]! / l);
      }
      mesh.indices[c] = made.get(r)!;
    });
  });
  return mesh;
}
