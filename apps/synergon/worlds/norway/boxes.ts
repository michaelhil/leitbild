// An outline from the map told as a few rectangles in its own direction: the body first, then the wings. A roof, a floor plan and a wall with
// windows are easy on a rectangle and hard on a polygon. `fit` says how well the rectangles cover the outline (1: exactly).
import type { P } from "./data.ts";
export interface Box { x0: number; x1: number; z0: number; z1: number; /** Only where a part differs from the whole house: its own eaves and ridge over the house's ground, its own slope (0: flat). */ eave?: number; ridge?: number; pitch?: number }
export interface Plan { at: P; turn: number; boxes: Box[]; area: number; fit: number }
export const areaOf = (r: P[]) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
export const inside = (r: P[], x: number, z: number) => { let is = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i]!, [c, d] = r[j]!; if (b > z !== d > z && x < (c - a) * (z - b) / (d - b) + a) is = !is; } return is; };
/** `inside` for an outline that is asked about many points: its walls lie sorted by the strip they cross, so that a point meets only those of its own. The same answer, always. */
export function insideOf(r: P[]): (x: number, z: number) => boolean {
  if (r.length < 9) return (x, z) => inside(r, x, z); let lo = Infinity, hi = -Infinity; for (const [, z] of r) { lo = Math.min(lo, z); hi = Math.max(hi, z); }
  const n = Math.min(256, r.length), k = n / (hi - lo || 1), strip = (z: number) => Math.max(0, Math.min(n - 1, Math.floor((z - lo) * k))), lists = Array.from({ length: n }, (): number[] => []);
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i]!, [c, d] = r[j]!; if (b !== d) for (let s = strip(Math.min(b, d)), e = strip(Math.max(b, d)); s <= e; s++) lists[s]!.push(a, b, c, d); } const walls = lists.map((l) => Float64Array.from(l));
  return (x, z) => { if (z < lo || z >= hi) return false; const l = walls[strip(z)]!; let is = false; for (let q = 0; q < l.length; q += 4) { const a = l[q]!, b = l[q + 1]!, c = l[q + 2]!, d = l[q + 3]!; if (b > z !== d > z && x < (c - a) * (z - b) / (d - b) + a) is = !is; } return is; };
}
/** The directions its walls run in, the strongest first, a quarter turn being the same; `long` is the length of wall in each. */
export function wallsOf(ring: P[]): { turn: number; long: number }[] {
  const Q = Math.PI / 2, off = (a: number, b: number) => { const d = ((a - b) % Q + Q) % Q; return d > Q / 2 ? d - Q : d; }, left = ring.map((p, i) => { const q = ring[(i + 1) % ring.length]!; return { a: Math.atan2(q[1] - p[1], q[0] - p[0]), l: Math.hypot(q[0] - p[0], q[1] - p[1]) }; }).filter((w) => w.l > .05), out: { turn: number; long: number }[] = [];
  while (left.length) { let best = left[0]!, most = -1; for (const w of left) { const n = left.reduce((s, v) => s + (Math.abs(off(v.a, w.a)) < .12 ? v.l : 0), 0); if (n > most + 1e-9) { most = n; best = w; } } const near = left.filter((v) => Math.abs(off(v.a, best.a)) < .12), turn = best.a + near.reduce((s, v) => s + off(v.a, best.a) * v.l, 0) / most; out.push({ turn: off(turn, 0), long: most }); for (const v of near) left.splice(left.indexOf(v), 1); }
  return out.sort((a, b) => b.long - a.long);
}
/** Measures every part of a drawn shape in the surveyed heights: `low` the ground at any point, `over` the surface there, given its ground. A part where nothing stands is a yard and goes; a part of another height than the house keeps its own. */
export function measured(shape: ReturnType<typeof shapeOf>, h: { ground: number; eave: number; mid: number }, over: (x: number, z: number, ground: number) => number, low: (x: number, z: number) => number): ReturnType<typeof shapeOf> {
  if (h.mid < 1.6 || shape.boxes.length + (shape.wings?.length ?? 0) < 2) return shape; const nth = (a: number[], p: number) => a[Math.min(a.length - 1, Math.floor(p * a.length))]!;
  const look = (p: Plan, b: Box): Box | undefined => { const C = Math.cos(p.turn), S = Math.sin(p.turn), X = (u: number, v: number) => p.at[0] + u * C - v * S, Z = (u: number, v: number) => p.at[1] + u * S + v * C, high: number[] = [], rise: number[] = []; let steep = 0, sum = 0;
    const us: number[] = [], vs: number[] = [], tops: number[] = []; for (let u = b.x0 + .8; u <= b.x1 - .7; u++) us.push(u); for (let v = b.z0 + .8; v <= b.z1 - .7; v++) vs.push(v);
    for (const u of us) for (const v of vs) { const x = X(u, v), z = Z(u, v), g = low(x, z), t = over(x, z, g); tops.push(t); high.push(t); rise.push(t - g); }
    // the surface a metre beside a point is the next point's own, but only where that is the same place to the last bit (0.7 - 1 + 1 is not always 0.7); elsewhere it is asked for
    const top = (i: number, k: number, u: number, v: number) => { if (us[i] === u && vs[k] === v) return tops[i * vs.length + k]!; const x = X(u, v), z = Z(u, v); return over(x, z, low(x, z)); };
    us.forEach((u, i) => vs.forEach((v, k) => { const gu = (top(i + 1, k, u + 1, v) - top(i - 1, k, u - 1, v)) / 2, gv = (top(i, k + 1, u, v + 1) - top(i, k - 1, u, v - 1)) / 2, s = Math.hypot(gu, gv); if (s > .2 && s < 1.6) { steep++; sum += s; } }));
    if (high.length < 12) return b; high.sort((p, q) => p - q); rise.sort((p, q) => p - q); if (nth(rise, .5) < 1.2) return undefined; const pitch = steep / high.length > .5 ? +(sum / steep).toFixed(2) : 0, ridge = +(nth(high, .95) - h.ground).toFixed(2), eave = +((pitch ? Math.max(nth(high, .12), 2 * nth(high, .5) - nth(high, .95)) : nth(high, .3)) - h.ground).toFixed(2);   /* half way up a sloping roof lies its middle height: a yard under a corner of the part does not pull its eaves down */ return { ...b, ridge, pitch, ...(Math.abs(eave - h.eave) > .8 ? { eave } : {}) }; };
  const boxes = shape.boxes.map((b) => look(shape, b)).filter((b): b is Box => !!b), wings = (shape.wings ?? []).flatMap((w) => { const b = look(w, w.boxes[0]!); return b ? [{ ...w, boxes: [b] }] : []; });
  if (!boxes.length) return shape; return { ...shape, boxes, wings: wings.length ? wings : undefined };
}
/** The whole drawn shape: the body and its wings in the strongest direction, then what is left of the outline as wings of their own, each a rectangle in the direction of its own walls. */
export interface Wing extends Plan { body: { at: P; long: number; slim: number; k: number } }
export function shapeOf(ring: P[]): Plan & { wings?: Wing[] } {
  const main = planOf(ring, 12), m0 = main.boxes[0], wings: Wing[] = []; if (!m0 || main.area < 60) return main; const lx = m0.x1 - m0.x0, lz = m0.z1 - m0.z0, body = { at: main.at, long: Math.max(lx, lz) / Math.min(lx, lz), slim: Math.min(lx, lz) }, step = Math.max(.4, Math.min(1, Math.sqrt(main.area) / 60)), dirs = wallsOf(ring).filter((d) => d.long > 4).slice(0, 8);
  // the outline in each direction once: which cells lie inside it, and which of them no part covers yet
  const views = dirs.map((d) => { const C = Math.cos(d.turn), S = Math.sin(d.turn), own = ring.map(([x, z]): P => [(x - main.at[0]) * C + (z - main.at[1]) * S, -(x - main.at[0]) * S + (z - main.at[1]) * C]), xs = own.map((p) => p[0]), zs = own.map((p) => p[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), nx = Math.ceil((Math.max(...xs) - x0) / step), nz = Math.ceil((Math.max(...zs) - z0) / step), W = nx + 1, inn = new Float32Array(W * (nz + 1)), open = new Uint8Array(nx * nz), is = insideOf(own);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const one = open[j * nx + i] = is(x0 + (i + .5) * step, z0 + (j + .5) * step) ? 1 : 0, k = (j + 1) * W + i + 1; inn[k] = one + inn[k - 1]! + inn[k - W]! - inn[k - W - 1]!; } const cuts = (v: number[], o: number, n: number) => [...new Set(v.map((q) => Math.max(0, Math.min(n, Math.round((q - o) / step)))))].sort((a, b) => a - b), X = cuts(xs, x0, nx), Z = cuts(zs, z0, nz);
    /** Takes the cells under a part away, and adds up what is left. */
    const cover = (p: Plan) => { const c = Math.cos(p.turn), s = Math.sin(p.turn), fresh = new Float32Array(W * (nz + 1)); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = j * nx + i, k = (j + 1) * W + i + 1; if (open[q]) { const u = x0 + (i + .5) * step, v = z0 + (j + .5) * step, dx = main.at[0] + u * C - v * S - p.at[0], dz = main.at[1] + u * S + v * C - p.at[1], a = dx * c + dz * s, b = -dx * s + dz * c; if (p.boxes.some((r) => a > r.x0 && a < r.x1 && b > r.z0 && b < r.z1)) open[q] = 0; } fresh[k] = open[q]! + fresh[k - 1]! + fresh[k - W]! - fresh[k - W - 1]!; } return fresh; };
    return { turn: d.turn, x0, z0, nz, W, inn, X, Z, cover, fresh: cover(main) }; });
  while (wings.length < 8) { let best: { turn: number; b: Box; score: number } | undefined;
    for (const { turn, x0, z0, nz, W, inn, X, Z, fresh } of views) { if (fresh.at(-1)! * step * step < Math.max(10, main.area * .025)) continue; const sum = (t: Float32Array, a: number, b: number, c: number, e: number) => t[e * W + b]! - t[c * W + b]! - t[e * W + a]! + t[c * W + a]!;
      // a rectangle scores no more than the uncovered cells in it: strips that cannot beat the best are passed over
      for (let a = 0; a < X.length; a++) for (let b = a + 1; b < X.length; b++) { const w = X[b]! - X[a]!; if (w * step < 2.4 || best && sum(fresh, X[a]!, X[b]!, 0, nz) <= best.score) continue; for (let c = 0; c < Z.length; c++) { if (best && sum(fresh, X[a]!, X[b]!, Z[c]!, nz) <= best.score) break; for (let e = c + 1; e < Z.length; e++) { const h = Z[e]! - Z[c]!; if (h * step < 2.4) continue; const f = sum(fresh, X[a]!, X[b]!, Z[c]!, Z[e]!), i = sum(inn, X[a]!, X[b]!, Z[c]!, Z[e]!), out = w * h - i; if (out > w * h * .06) continue; const score = f - 1.5 * out - .04 * (i - f); if (!best || score > best.score) best = { turn, b: { x0: x0 + X[a]! * step, x1: x0 + X[b]! * step, z0: z0 + Z[c]! * step, z1: z0 + Z[e]! * step }, score }; } } } }
    if (!best || best.score * step * step < Math.max(8, main.area * .02)) break; const w: Wing = { at: main.at, turn: best.turn, boxes: [best.b], area: main.area, fit: 0, body: { ...body, k: wings.length + 1 } }; wings.push(w); for (const v of views) v.fresh = v.cover(w); }
  return wings.length ? { ...main, wings } : main;
}
export function planOf(ring: P[], most = 4, judge = false): Plan {
  // the direction most of the wall runs in, a quarter turn being the same
  const turn = wallsOf(ring)[0]?.turn ?? 0, C = Math.cos(turn), S = Math.sin(turn), mid: P = [ring.reduce((t, p) => t + p[0], 0) / ring.length, ring.reduce((t, p) => t + p[1], 0) / ring.length];
  const own = ring.map(([x, z]): P => [(x - mid[0]) * C + (z - mid[1]) * S, -(x - mid[0]) * S + (z - mid[1]) * C]);
  const lines = (k: 0 | 1) => { const all = own.map((p) => p[k]).sort((a, b) => a - b), out: number[][] = []; for (const v of all) { const last = out.at(-1); if (last && v - last[0]! < .7) last.push(v); else out.push([v]); } return out.map((g) => g.reduce((a, b) => a + b, 0) / g.length); };
  const X = lines(0), Z = lines(1), nx = X.length - 1, nz = Z.length - 1, free = Array.from({ length: nx }, (_, i) => Array.from({ length: nz }, (_, j) => inside(own, (X[i]! + X[i + 1]!) / 2, (Z[j]! + Z[j + 1]!) / 2) ? 1 : 0 as number)), boxes: Box[] = [], area = areaOf(ring);
  while (boxes.length < most) {
    let best: [number, number, number, number, number, number] | undefined;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) for (let k = i, end = nz; k < nx && end > j; k++) for (let l = j; l < end; l++) { let fresh = 0, all = 0, ok = true; for (let a = i; a <= k && ok; a++) for (let b = j; b <= l; b++) { const v = free[a]![b]!, m = (X[a + 1]! - X[a]!) * (Z[b + 1]! - Z[b]!); if (!v) { ok = false; break; } all += m; if (v === 1) fresh += m; } if (!ok) { end = l; break; /* nor is any larger one round this hole */ } if (fresh > 2 && (!best || fresh > best[4] + .01 || (fresh > best[4] - .01 && all < best[5]))) best = [i, j, k, l, fresh, all]; }
    if (!best || best[4] < Math.max(3, area * .03)) break; const [i, j, k, l] = best; for (let a = i; a <= k; a++) for (let b = j; b <= l; b++) free[a]![b] = 2; boxes.push({ x0: X[i]!, x1: X[k + 1]!, z0: Z[j]!, z1: Z[l + 1]! });
  }
  let both = 0, either = 0; const x0 = Math.min(...X), x1 = Math.max(...X), z0 = Math.min(...Z), z1 = Math.max(...Z), step = Math.max(.4, Math.sqrt((x1 - x0) * (z1 - z0)) / 40);
  if (judge) for (let x = x0 - .2; x < x1 + .2; x += step) for (let z = z0 - .2; z < z1 + .2; z += step) { const a = inside(own, x, z), b = boxes.some((q) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1); if (a && b) both++; if (a || b) either++; }
  return { at: mid, turn, boxes, area, fit: either ? both / either : 0 };
}
