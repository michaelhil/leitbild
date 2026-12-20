// Item 2: what makes a farm building one: the bridge up to the hay floor, big doors, air shafts on the ridge, a silo, a stack of wrapped bales.
// All frames look outwards: x to the right, y up, z towards whoever looks at the wall.
import { At, Batch, KIND, rgb, type C3, type Rnd } from "./town.ts";
const EARTH: C3 = [.105, .125, .045], IRON: C3 = [.07, .07, .075];
/** Double doors of upright boards on hinges, with braces; `slide` hangs them on a rail instead. */
export function barnDoor(b: Batch, g: At, c: number, y: number, wide: number, tall: number, col: C3, trim: C3, full: boolean, slide = false) {
  const x0 = c - wide / 2, x1 = c + wide / 2, z = slide ? .12 : .05;
  b.box(g, x0, y, 0, x1, y + tall, z, KIND.upright, col, "flrt"); if (!full) return;
  for (const [a, e] of [[x0, c - .03], [c + .03, x1]] as const) { for (const h of [.12, tall / 2 - .08, tall - .28]) b.box(g, a + .05, y + h, z, e - .05, y + h + .16, z + .03, KIND.plain, trim, "flrtu"); b.bar(g.p(a + .15, y + .3, z + .02), g.p(e - .15, y + tall / 2 - .1, z + .02), .06, .06, 4, KIND.plain, trim); b.bar(g.p(a + .15, y + tall / 2 + .1, z + .02), g.p(e - .15, y + tall - .3, z + .02), .06, .06, 4, KIND.plain, trim); }
  b.box(g, c - .03, y, z - .01, c + .03, y + tall, z + .005, KIND.plain, IRON, "f"); if (slide) b.box(g, x0 - .1, y + tall, 0, x1 + wide * .55, y + tall + .1, z + .05, KIND.plain, IRON, "flrtu"); else for (const s of [x0 - .12, x1]) b.box(g, s, y - .02, 0, s + .12, y + tall + .12, .07, KIND.plain, trim, "flrt");
}
/** The bridge to the hay floor: an earth bank between stone walls, then a short wooden deck. `ground(u, o)` is the height of the land in the frame of the wall. */
export function ramp(b: Batch, g: At, c: number, y: number, wide: number, ground: (x: number, out: number) => number, full: boolean): number {
  const h = y - ground(c, 8), long = Math.max(4, Math.min(16, h * 4.2)), n = 5, w = wide / 2 + .35, deck = 1.6, at = (k: number) => deck + (long - deck) * k / n, up = (o: number) => y - .04 - (y - ground(c, long)) * Math.max(0, (o - deck) / (long - deck)) ** 1.15;
  b.box(g, c - w, y - .22, 0, c + w, y - .02, deck + .1, KIND.lying, rgb("#7d7466"), "flrt");
  for (let k = 0; k < n; k++) { const a = at(k), e = at(k + 1), ya = up(a), ye = up(e), lo = (o: number, s: number) => Math.min(ground(c + s * w, o), up(o)) - .4; b.quad(g, [c - w, ye, e], [c + w, ye, e], [c + w, ya, a], [c - w, ya, a], KIND.gravel, [.19, .18, .15]);
    for (const s of [1, -1]) { const f = [c + s * w, 0] as const, A: C3 = [f[0], lo(a, s), a], E: C3 = [f[0], lo(e, s), e], Ea: C3 = [f[0], ye, e], Aa: C3 = [f[0], ya, a]; s > 0 ? b.quad(g, E, A, Aa, Ea, KIND.rubble, rgb("#8a877f")) : b.quad(g, A, E, Ea, Aa, KIND.rubble, rgb("#8a877f")); if (full) b.bar(g.p(f[0], ya + .03, a), g.p(f[0], ye + .03, e), .17, .17, 5, KIND.grass, EARTH); } }
  { const lo = Math.min(y - .6, ground(c, deck)) - .5; b.quad(g, [c - w, lo, deck], [c + w, lo, deck], [c + w, y - .2, deck], [c - w, y - .2, deck], KIND.rubble, rgb("#8a877f")); }
  if (full) for (const s of [1, -1]) { for (let k = 0; k <= 3; k++) { const o = .1 + k * (long * .55 - .1) / 3, yy = up(o); b.box(g, c + s * w - .05, yy - .1, o - .05, c + s * w + .05, yy + .95, o + .05, KIND.plain, rgb("#6d675c"), "flrbt"); } b.bar(g.p(c + s * w, up(.1) + .9, .1), g.p(c + s * w, up(long * .55) + .9, long * .55), .045, .045, 4, KIND.plain, rgb("#6d675c")); }
  return long;
}
/** An air shaft on the ridge: a small house of louvres with a roof of its own. */
export function shaft(b: Batch, F: At, x: number, ridge: number, tan: number, trim: C3, roof: { kind: number; col: C3 }, full: boolean) {
  const s = .55, y = ridge - s * tan - .1, t = ridge + .95; b.box(F, x - s, y, -s, x + s, t, s, full ? KIND.lying : KIND.plain, trim, "flrb");
  for (const [a, c] of [[[-1, 1], [1, 1]], [[1, 1], [1, -1]], [[1, -1], [-1, -1]], [[-1, -1], [-1, 1]]] as const) b.poly(F, [[x + a[0] * s * 1.35, t, a[1] * s * 1.35], [x + c[0] * s * 1.35, t, c[1] * s * 1.35], [x, t + .6, 0]], roof.kind, roof.col);
}
/** A tower silo: concrete staves in iron hoops or a glazed steel tank, under a low cone. */
export function silo(b: Batch, at: At, rad: number, tall: number, steel: boolean, level: number) {
  const n = level ? 18 : 10, col = steel ? rgb("#3f5560") : rgb("#a5a29a"), c = at.p(0, 0, 0); b.bar([c[0], c[1] - 1.5, c[2]], [c[0], c[1] + tall, c[2]], rad, rad, n, steel ? KIND.plain : KIND.concrete, col, steel ? .5 : 0);
  if (level === 2) for (let y = 1.2; y < tall - .3; y += steel ? 1.5 : 1.0) b.bar([c[0], c[1] + y, c[2]], [c[0], c[1] + y + .07, c[2]], rad + .03, rad + .03, n, KIND.plain, steel ? rgb("#33464f") : IRON, .3);
  b.bar([c[0], c[1] + tall, c[2]], [c[0], c[1] + tall + rad * .42, c[2]], rad + .12, .12, n, KIND.seam, steel ? rgb("#8b9295") : rgb("#6d7173")); if (level === 2) { const x = rad + .08; for (const s of [-.2, .2]) b.bar(at.p(s, 1.6, x), at.p(s, tall, x), .025, .025, 4, KIND.plain, rgb("#8d9294")); for (let y = 1.8; y < tall; y += .45) b.bar(at.p(-.2, y, x), at.p(.2, y, x), .016, .016, 4, KIND.plain, rgb("#8d9294")); }
}
/** Wrapped round bales lying in rows, two or three high. */
/** Wrapped round bales as farmers leave them: lying end to end in one or two long rows, the film rounded at each end. */
export function stack(b: Batch, at: At, long: number, high: number, r: Rnd, level: number) {
  const n = level === 2 ? 16 : 10, white = r() < .75, o = at.p(0, 0, 0), ax = at.p(1, 0, 0).map((v, i) => v - o[i]!) as C3;
  for (let k = 0; k < high; k++) for (let i = 0; i < long; i++) { const R = .6 + .04 * r(), x = i * 1.25 + (r() - .5) * .06, z = k * 1.27, y = R, col = (white ? [.66, .67, .65] : [.28, .37, .27]).map((v) => v * (.9 + .16 * r())) as C3;
    b.bar(at.p(x + .07, y, z), at.p(x + 1.16, y, z), R, R, n, KIND.plain, col, .35);
    for (const [x0, x1, s] of [[x + .07, x, -1], [x + 1.16, x + 1.23, 1]] as const) { b.bar(at.p(x0, y, z), at.p(x1, y, z), R, R * .84, n, KIND.plain, col, .35); const C: number[] = [];
      for (let m = 0; m <= n; m++) { const w = m / n * 2 * Math.PI; C.push(b.v(at.p(x1, y + Math.cos(w) * R * .84, z + Math.sin(w) * R * .84), ax.map((v) => v * s) as C3, 0, 0, col, KIND.plain, 9, 9, .3)); }
      for (let m = 1; m + 1 < n; m++) s > 0 ? b.idx.push(C[0]!, C[m]!, C[m + 1]!) : b.idx.push(C[0]!, C[m + 1]!, C[m]!); } }
}
/** The old storehouse: corner posts with stone slabs against mice, a log room, and over it a wider upper floor; stone steps that do not touch it. */
export function storehouse(b: Batch, F: At, L: number, half: number, E: number, tan: number, ground: (x: number, z: number) => number, col: C3, trim: C3, door: 1 | -1, level: number) {
  const post = .75, mid = post + (E - post) * .47, inset = Math.min(.45, half * .24), l0 = L / 2 - inset, h0 = half - inset, dark = col.map((v) => v * .8) as C3;
  for (const x of [-1, 0, 1]) for (const z of [-1, 1]) { const u = x * (l0 - .2), v = z * (h0 - .2), q = F.p(u, 0, v), y = ground(q[0], q[2]) - F.y; b.box(F, u - .2, y - .3, v - .2, u + .2, y + .18, v + .2, KIND.granite, rgb("#8a877f"), "flrbt"); b.box(F, u - .13, y + .18, v - .13, u + .13, post - .12, v + .13, KIND.bark, dark, "flrb"); b.box(F, u - .27, post - .12, v - .27, u + .27, post, v + .27, KIND.granite, rgb("#7c7a74"), "flrbtu"); }
  const room = (x: number, z: number, y0: number, y1: number, kind: number, c: C3) => { b.box(F, -x, y0, -z, x, y1, z, kind, c, "flrb", { low: true }); b.quad(F, [-x, y0, -z], [x, y0, -z], [x, y0, z], [-x, y0, z], KIND.plain, dark); if (level) for (const a of [-1, 1]) for (const e of [-1, 1]) b.box(F, a * x - .13, y0, e * z - .13, a * x + .13, y1, e * z + .13, kind, c, "flrb"); };
  room(l0, h0, post, mid, KIND.log, col); b.box(F, -L / 2 - .04, mid, -half - .04, L / 2 + .04, mid + .2, half + .04, KIND.plain, dark, "flrbu"); room(L / 2, half, mid + .2, E, level ? KIND.upright : KIND.log, col);
  for (const s of [1, -1]) b.poly(F.go(s * L / 2, 0, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2), [[-half, E, 0], [half, E, 0], [0, E + half * tan + .1, 0]], KIND.upright, col);
  const g = F.go(0, 0, door * h0, door > 0 ? 0 : Math.PI); b.box(g, -.62, post, 0, .62, post + 1.85, .05, KIND.plain, trim, "flrt"); b.box(g, -.47, post + .08, 0, .47, post + 1.72, .09, KIND.upright, rgb("#3c4a3a"), "flrt");
  const q = g.p(0, 0, 1.2), y = ground(q[0], q[2]) - F.y; for (let i = 0; i < 3; i++) b.box(g, -.6, y - .3, .35 + i * .3, .6, y + (post - y) * (1 - (i + .35) / 3.2), .35 + (i + 1) * .3, KIND.granite, rgb("#8a877f"), "flrt");
  if (level) for (const s of [-1, 1]) b.box(F, s * L * .22 - .16, (mid + E) / 2 - .05, door * (half + .012) - .02, s * L * .22 + .16, (mid + E) / 2 + .35, door * (half + .012) + .02, KIND.plain, [.03, .03, .03], "fb");
}
