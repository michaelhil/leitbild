// The parts that tell one house type from another: the roof with its hips and overhangs, the gable in the middle of the front, dormers, porches.
// All frames look outwards: x to the right, y up, z towards whoever looks at the wall.
import { At, Batch, KIND, rgb, fill, type C3, type Hole, type Rnd, type World } from "./town.ts"; import type { HouseType } from "./house-types.ts";
type P = [number, number];
export interface RoofLook { kind: number; col: C3; trim: C3; full: boolean; inner: [number, number]; eaves: number; gable: number; /** 0 a gable, 1 a whole hip, between: the share of the half width that the hip takes */ hip?: number; /** stretches of the eaves that a wall gable breaks through */ gaps?: { s: 1 | -1; a: number; b: number }[]; rafters?: boolean }
const THICK = .2;
/** A pitched roof over a box, its ridge along x. */
export function roof(b: Batch, f: At, L: number, half: number, eave: number, tan: number, o: RoofLook) {
  const turf = o.kind === KIND.grass, t = turf ? .3 : THICK, e = o.eaves, hip = o.hip ?? 0, out = half + e, yr = eave + t + half * tan, y = (z: number) => yr - Math.abs(z) * tan, whole = hip > .99, zc = (k: 0 | 1) => o.inner[k] ? 0 : whole ? out : hip * half, X = [-L / 2 - (o.inner[0] || (whole ? e : o.gable)), L / 2 + (o.inner[1] || (whole ? e : o.gable))] as const, board = turf ? .24 : .17, shift = Math.abs(f.x * 3.7) % 1, shade = o.col.map((v) => v * .85) as C3;
  const z0 = zc(0), z1 = zc(1);
  for (const s of [1, -1] as const) {
    const cuts = (o.gaps ?? []).filter((g) => g.s === s).sort((p, q) => p.a - q.a), parts: { a: number; b: number; z: number }[] = []; let x = X[0] as number; for (const g of cuts) { parts.push({ a: x, b: g.a, z: out }, { a: g.a, b: g.b, z: half }); x = g.b; } parts.push({ a: x, b: X[1], z: out });
    parts.forEach((p, i) => { const pts: C3[] = [[p.a, y(p.z), p.z], [p.b, y(p.z), p.z]]; if (i === parts.length - 1 && z1) { if (z1 < p.z - .01) pts.push([X[1], y(z1), z1]); pts.push([X[1] - z1, yr, 0]); } else pts.push([p.b, yr, 0]); if (!i && z0) { pts.push([X[0] + z0, yr, 0]); if (z0 < p.z - .01) pts.push([X[0], y(z0), z0]); } else pts.push([p.a, yr, 0]);
      const own = s > 0 ? pts : ([pts[1]!, pts[0]!, ...pts.slice(2).reverse()].map((q) => [q[0], q[1], -q[2]]) as C3[]); b.poly(f, own, o.kind, o.col, { from: [s > 0 ? X[0] - shift : X[1] + shift, y(out), s * out] });
      if (p.z < out) return; const a = p.a, c = p.b, yo = y(out); b.quad(f, s > 0 ? [a, yo - board, out] : [c, yo - board, -out], s > 0 ? [c, yo - board, out] : [a, yo - board, -out], s > 0 ? [c, yo, out] : [a, yo, -out], s > 0 ? [a, yo, out] : [c, yo, -out], KIND.plain, o.trim);
      if (!o.full) return; b.poly(f, own.map((q) => [q[0], q[1] - board, q[2]] as C3).reverse(), KIND.upright, o.trim, { high: .3 });
      if (turf) b.bar(f.p(a, yo + .02, s * (out - .06)), f.p(c, yo + .02, s * (out - .06)), .09, .09, 7, KIND.bark, rgb("#5a4836")); else { b.bar(f.p(a + .02, yo - .035, s * (out + .065)), f.p(c - .02, yo - .035, s * (out + .065)), .062, .062, 7, KIND.plain, o.trim, .25); b.box(f, a + .03, yo + .004, s * (out + .065) - .05, c - .03, yo + .012, s * (out + .065) + .05, KIND.plain, [.05, .05, .05], "t"); }
      if (o.rafters) for (let x2 = a + .35; x2 < c - .2; x2 += .85) b.bar(f.p(x2, y(half) - board - .07, s * half), f.p(x2, y(out - .06) - board - .05, s * (out - .06)), .055, .05, 4, KIND.plain, o.trim); });
    b.quad(f, s > 0 ? [X[0] + z0, yr - .05, .13] : [X[1] - z1, yr - .05, -.13], s > 0 ? [X[1] - z1, yr - .05, .13] : [X[0] + z0, yr - .05, -.13], s > 0 ? [X[1] - z1, yr + .055, 0] : [X[0] + z0, yr + .055, 0], s > 0 ? [X[0] + z0, yr + .055, 0] : [X[1] - z1, yr + .055, 0], KIND.plain, shade);
  }
  for (const k of [0, 1] as const) { if (o.inner[k]) continue; const x = X[k], s = k ? 1 : -1, c = zc(k), yc = y(c);
    if (c) { b.poly(f, k ? [[x, yc, c], [x, yc, -c], [x - c, yr, 0]] : [[x, yc, -c], [x, yc, c], [x + c, yr, 0]], o.kind, o.col); b.quad(f, k ? [x, yc - board, c] : [x, yc - board, -c], k ? [x, yc - board, -c] : [x, yc - board, c], k ? [x, yc, -c] : [x, yc, c], k ? [x, yc, c] : [x, yc, -c], KIND.plain, o.trim); if (o.full) for (const z of [1, -1]) b.bar(f.p(x, yc + .01, z * c), f.p(x - s * c, yr + .01, 0), .07, .07, 5, KIND.plain, shade); if (whole) { if (o.full) b.bar(f.p(x + s * .065, yc - .035, -c), f.p(x + s * .065, yc - .035, c), .062, .062, 7, KIND.plain, o.trim, .25); continue; } }
    for (const z of [1, -1]) { const at = (q: number, up: number, d = 0): C3 => [x - s * d, y(q) + up, z * q], a = at(out, -board), g = at(out, .025), m = at(c, -board - (c ? 0 : .02)), d = at(c, .025), flip = s * z > 0; flip ? b.quad(f, a, m, d, g, KIND.plain, o.trim) : b.quad(f, m, a, g, d, KIND.plain, o.trim); if (!o.full) continue;
      const a2 = at(out, -board, .035), m2 = at(c, -board - (c ? 0 : .02), .035), g2 = at(out, .025, .035), d2 = at(c, .025, .035); flip ? b.quad(f, a2, m2, m, a, KIND.plain, o.trim) : b.quad(f, m2, a2, a, m, KIND.plain, o.trim); flip ? b.quad(f, g, d, d2, g2, KIND.plain, o.trim) : b.quad(f, d, g, g2, d2, KIND.plain, o.trim); }
    if (o.rafters && o.full && !c && half * tan > 1.6) { const q = x - s * .06, w = Math.min(1.15, half * .45), yb = yr - w * tan - .12; b.bar(f.p(q, yb, -w), f.p(q, yb, w), .055, .055, 4, KIND.plain, o.trim); b.bar(f.p(q, yr - .15, 0), f.p(q, yb - .35, 0), .06, .05, 4, KIND.plain, o.trim); for (const z of [1, -1]) b.bar(f.p(q, yb, z * w * .12), f.p(q, yr - w * .55 * tan - .12, z * w * .55), .04, .04, 4, KIND.plain, o.trim); }
  }
  return { top: yr };
}
/** A small saddle roof over something that stands out of a wall or a roof: its ridge runs away from whoever looks; `back` tells how far in it goes at a height. */
export function saddle(b: Batch, g: At, c: number, h: number, side: number, front: number, y0: number, tan: number, back: (y: number) => number, kind: number, col: C3, trim: C3) {
  const ye = y0 + .12 - side * tan, yr = y0 + .12 + h * tan, X = h + side, be = back(ye), br = back(yr);
  b.poly(g, [[c + X, ye, front], [c + X, ye, be], [c, yr, br], [c, yr, front]], kind, col); b.poly(g, [[c - X, ye, be], [c - X, ye, front], [c, yr, front], [c, yr, br]], kind, col);
  b.quad(g, [c - X, ye - .14, front], [c, yr - .16, front], [c, yr + .02, front], [c - X, ye + .02, front], KIND.plain, trim); b.quad(g, [c, yr - .16, front], [c + X, ye - .14, front], [c + X, ye + .02, front], [c, yr + .02, front], KIND.plain, trim);
  for (const s of [1, -1]) b.quad(g, s > 0 ? [c + X, ye - .12, front] : [c - X, ye - .12, be], s > 0 ? [c + X, ye - .12, be] : [c - X, ye - .12, front], s > 0 ? [c + X, ye, be] : [c - X, ye, front], s > 0 ? [c + X, ye, front] : [c - X, ye, be], KIND.plain, trim);
  return yr;
}
export interface Gablet { c: number; w: number; /** how far behind the wall its front stands: 0 carries the wall on upwards */ in: number; top: number }
/** The gable in the middle of a front, or a dormer on the roof: cheeks and a roof of its own, dying into the main roof. */
export function gablet(b: Batch, g: At, q: Gablet, main: { eave: number; tan: number; thick?: number }, own: { tan: number; kind: number; col: C3; trim: C3; boards: number; wall: C3 }) {
  const t = main.thick ?? THICK, into = (y: number) => -Math.max(q.in, (y - main.eave - t) / main.tan), h = q.w / 2, yb = main.eave + (q.in ? t : 0) + q.in * main.tan, deep = into(q.top);
  b.poly(g, [[q.c + h, yb, -q.in], [q.c + h, q.top, deep], [q.c + h, q.top, -q.in]], own.boards, own.wall); b.poly(g, [[q.c - h, yb, -q.in], [q.c - h, q.top, -q.in], [q.c - h, q.top, deep]], own.boards, own.wall);
  return saddle(b, g, q.c, h, .2, -q.in + .26, q.top, own.tan, into, own.kind, own.col, own.trim);
}
/** Posts, rails and balusters between two spots of a frame. */
export function railing(b: Batch, g: At, a: P, e: P, y: number, col: C3, full: boolean, boards = false) {
  const l = Math.hypot(e[0] - a[0], e[1] - a[1]), f = g.go(a[0], y, a[1], Math.atan2(e[1] - a[1], e[0] - a[0])), n = Math.max(1, Math.ceil(l / 1.5)); for (let i = 0; i <= n; i++) b.box(f, l * i / n - .035, 0, -.035, l * i / n + .035, .95, .035, KIND.plain, col, "flrbt");
  b.box(f, 0, .93, -.05, l, .98, .05, KIND.plain, col, "fbt"); if (boards) { b.box(f, 0, .1, -.012, l, .84, .012, KIND.upright, col, "fb"); return; } if (!full) { for (const h of [.3, .62]) b.box(f, 0, h, -.012, l, h + .06, .012, KIND.plain, col, "fb"); return; } b.box(f, 0, .1, -.02, l, .15, .02, KIND.plain, col, "fbt"); for (let x = .12; x < l - .05; x += .125) b.box(f, x - .014, .15, -.014, x + .014, .93, .014, KIND.plain, col, "flrb");
}
export interface Entry { c: number; len: number; floor: number; deep: number; boards: number; wall: C3; trim: C3; roof: { kind: number; col: C3 }; stone: { kind: number; col: C3 }; T: HouseType }
/** A way in that is a small house of its own: a closed porch, or a glazed verandah with a flat top to stand on or a lean-to roof. Returns how far it stands out. */
export function porch(w: World, g: At, kind: "shut" | "veranda", o: Entry, r: Rnd, full: boolean): number {
  const b = w.solid, big = kind === "veranda", W = big ? Math.min(1.85, o.len / 2 - .35) : .95 + .2 * r(), D = big ? 1.75 : 1.3 + .4 * r(), H = big ? 2.6 : 2.35, c = Math.max(W + .1, Math.min(o.len - W - .1, o.c)), panes = o.T.panes === "plain" ? "two" : o.T.panes, cas = Math.min(.1, o.T.casing), tan = .62;
  b.box(g, c - W - .03, o.deep - .3, 0, c + W + .03, 0, D + .03, o.stone.kind, o.stone.col, "flr");
  const faces: [At, number][] = [[g.go(c - W, 0, D), W * 2], [g.go(c + W, 0, D, -Math.PI / 2), D], [g.go(c - W, 0, 0, Math.PI / 2), D]];
  faces.forEach(([f, l], i) => { const holes: Hole[] = [], door = !i; if (door) holes.push({ x0: l / 2 - .47, x1: l / 2 + .47, z0: .05, z1: 2.08, door: true, bars: 0 }); if (big) { const span2 = door ? l / 2 - .62 : l - .3, n = Math.max(1, Math.round(span2 / .78)), st = span2 / n; for (const from of door ? [.12, l / 2 + .5] : [.15]) for (let k = 0; k < n; k++) holes.push({ x0: from + st * k + .06, x1: from + st * (k + 1) - .06, z0: .82, z1: 2.2, bars: 0, panes, casing: .045 }); } else if (!door) holes.push({ x0: l / 2 - .28, x1: l / 2 + .28, z0: 1.05, z1: 1.95, bars: 0, panes, casing: cas });
    b.wall(f, door && !big ? [[0, 0], [l, 0], [l, H], [l / 2, H + W * tan], [0, H]] : [[0, 0], [l, 0], [l, H], [0, H]], full ? holes : [], o.boards, o.wall, 0, H); for (const h of holes) fill(w, f, h, o.trim, r, full); for (const x of [0, l - .09]) b.box(f, x, 0, 0, x + .09, H, .022, KIND.plain, o.trim, "flr"); });
  if (!big) { saddle(b, g, c, W, .16, D + .18, H, tan, () => 0, o.roof.kind, o.roof.col, o.trim); return D; }
  if (r() < .5) { b.box(g, c - W - .14, H, 0, c + W + .14, H + .2, D + .14, KIND.plain, o.trim, "flrtu"); for (const [a, e] of [[[c - W, .05], [c - W, D]], [[c - W, D], [c + W, D]], [[c + W, D], [c + W, .05]]] as [P, P][]) railing(b, g, a, e, H + .2, o.trim, full); }
  else { const X = W + .18, Z = D + .18, y = H + .02, u = .55, k = .7; b.box(g, c - X, H - .1, 0, c + X, y, Z, KIND.plain, o.trim, "flru"); b.poly(g, [[c - X, y, Z], [c + X, y, Z], [c + X - k, y + u, .02], [c - X + k, y + u, .02]], o.roof.kind, o.roof.col); b.poly(g, [[c + X, y, Z], [c + X, y, 0], [c + X - k, y + u, .02]], o.roof.kind, o.roof.col); b.poly(g, [[c - X, y, 0], [c - X, y, Z], [c - X + k, y + u, .02]], o.roof.kind, o.roof.col); }
  return D;
}
