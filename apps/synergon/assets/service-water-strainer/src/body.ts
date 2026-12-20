// The strainer below its cover: the welded body with its nozzles, flanges, legs, inside walls and small valves; the swing bolts; the
// rubber ring; the vent valve. Heights and sizes from params/body.toml. Every part is made of closed solids that touch their neighbours
// or keep a small gap.
import { readFileSync } from "node:fs";
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { Skin, TAU, eyePlate, hex, pipe, bends, polar, rounded, turned } from "../../../generator/skin.ts";
import { cast, roundBranch } from "../../../generator/casting.ts";
import { casing, lattice } from "../../../generator/lattice.ts";
import { angleLeg, arc, ballValve, boltAngles, dished, flange, fork, inlet, pin, seams, shell } from "./lib/body-shapes.ts";

const SEG = 96, ELL = 16, PIPE = 20;   // points round the body (a multiple of four: pipes at a quarter turn, when the inlet is), rows down a dished end, round a small pipe

/** The nozzles: where they leave the shell, and how they end. */
function nozzles(c: Ctx) {
  const pipes = { az: inlet(c), z: c.p("pipes.height"), ro: c.p("pipes.size") / 2, wall: c.p("pipes.wall"), face: c.p("pipes.span") / 2, ring: c.arr("pipes.flange"), hub: c.arr("pipes.hub") as Vec2, holes: [c.p("count.pipe_holes"), ...c.arr("pipes.holes")], seg: SEG - 16 };
  const [rd, rw] = c.arr("rinse.size") as Vec2;
  const rinse = { az: inlet(c) + c.p("rinse.angle"), z: c.p("rinse.height"), ro: rd / 2, wall: rw, face: c.p("rinse.face"), ring: c.arr("rinse.flange"), hub: c.arr("rinse.hub") as Vec2, holes: [c.p("count.rinse_holes"), ...c.arr("rinse.holes")], seg: SEG / 2 };
  return [pipes, { ...pipes, az: pipes.az + Math.PI }, rinse].map((n) => ({ ...n, end: n.face - n.ring[1]! - n.ring[3]! - n.hub[1], bore: n.ro - n.wall }));
}

function body(c: Ctx) {
  const k = c.kit, s = shell(c), { R, Ri, t, D, zB, zK, zJ, e, w } = s, [fh, fo] = s.flange, [gw, gd, gi] = c.arr("shell.groove") as Vec3, [bo, bi] = c.arr("pipes.blend") as Vec2;
  const [dd, dw] = c.arr("small.drain") as number[], hole = dd! / 2 - dw!;
  // rows of the straight wall, evenly from under the flange's weld down to the knuckle; then the dished end down to the drain's hole
  const zTop = zJ - fh - w, n = Math.max(2, Math.round((zTop - zK) / c.p("mesh.row"))), wall = Array.from({ length: n + 1 }, (_, i) => zTop - ((zTop - zK) * i) / n);
  const ell = (a: number, b: number): Vec2[] => Array.from({ length: ELL }, (_, i) => { const th = ((i + 1) / ELL) * Math.acos(hole / a); return [a * Math.cos(th), zK - b * Math.sin(th)]; });
  const outer: Vec2[] = [[Ri + e, zJ], [Ri + gi, zJ], [Ri + gi, zJ - gd], [Ri + gi + gw, zJ - gd], [Ri + gi + gw, zJ], [R + fo - e, zJ], [R + fo, zJ - e], [R + fo, zJ - fh + e], [R + fo - e, zJ - fh], [R + w, zJ - fh], ...wall.map((z): Vec2 => [R, z]), ...ell(R, D)];
  // the inside is lined: the steel ends shell.lining short of the inner radius, and the lining is a solid of its own
  const L = c.p("shell.lining"), within = (r: number, b: number): Vec2[] => [[r, zJ - e], [r, zJ - fh], ...wall.map((z): Vec2 => [r, z]), ...ell(r, b)], inner = within(Ri + L, D - t + L), lined = within(Ri, D - t);
  const rows = (line: Vec2[], z: number, span: number): [number, number] => [line.findLastIndex((p) => p[1] >= z + span), line.findIndex((p) => p[1] <= z - span)];
  const half = (r: number, span: number, seg = SEG) => Math.ceil(Math.asin(Math.min(1, span / r)) / (TAU / seg));
  const N = nozzles(c), sk = new Skin();
  const out = cast(sk, outer, SEG, N.map((q) => { const span = q.ro + 2 * bo; return roundBranch(q.az, q.z, () => q.ro, [[R + 2 * bo, q.ro], [q.end, q.ro]], { half: half(R, span), rows: rows(outer, q.z, span), blend: bo, between: 4 }); }));
  // inside, the lining and the steel behind it have half as many points round: the steel's inner face is never seen, and the lining is smooth-shaded
  const IN = SEG / 2, surface = (s: Skin, line: Vec2[], r: number, off: number) => cast(s, line, IN, N.map((q) => { const bore = q.bore + off, span = bore + 3 * bi; return roundBranch(q.az, q.z, () => bore, [[r + 2 * bi, bore], [q.end, bore]], { half: half(r, span, IN), rows: rows(line, q.z, span), blend: bi, between: 3 }); }));
  const close = (s: Skin, a: ReturnType<typeof cast>, b: ReturnType<typeof cast>) => { s.zip(a.first, b.first); s.zip(a.last, b.last); N.forEach((q, i) => s.zip(a.ends[i]!, b.ends[i]!, (p) => Math.atan2(p[2] - q.z, -p[0] * Math.sin(q.az) + p[1] * Math.cos(q.az)))); };
  close(sk, out, surface(sk, inner, Ri + L, L));
  const lk = new Skin(); close(lk, surface(lk, inner, Ri + L, L), surface(lk, lined, Ri, 0));
  const flanges = N.map((q) => flange(k, polar(q.end, q.az, q.z), [Math.cos(q.az), Math.sin(q.az), 0], q.bore, q.hub, q.ring, { count: q.holes[0]!, pitch: q.holes[1]! / 2, radius: q.holes[2]! / 2 }, e, q.seg));
  return { shell: sk.solid(k), lining: lk.solid(k), flanges };
}

/** Legs and their foot plates. */
function legs(c: Ctx): Mesh[] {
  const k = c.kit, { zK, e } = shell(c), [leg, lt, heel] = c.arr("feet.leg") as Vec3, [side, pt] = c.arr("feet.plate") as Vec2, top = dished(c, zK, -1), anchor = c.p("feet.circle") / 2;
  return Array.from({ length: c.p("feet.count") }, (_, i) => {
    const along = c.p("feet.angle") + (i / c.p("feet.count")) * TAU, mid = heel + (leg * Math.SQRT1_2) / 2;
    const plate = k.rotate(eyePlate(k, [[mid - side / 2, -side / 2], [mid + side / 2, -side / 2], [mid + side / 2, side / 2], [mid - side / 2, side / 2]], [anchor, 0], c.p("feet.hole") / 2, pt, 16, e), [0, 0, 1], along);
    return k.merge(plate, angleLeg(k, [heel * Math.cos(along), heel * Math.sin(along)], along, leg, lt, pt, (x, y) => top(Math.hypot(x, y)) + e));
  });
}

/** The walls inside: the slanting wall; the inner cylinder on it, with the opening the rinsing pipe passes through; the cup the arm's hollow
 *  shaft ends in, closed round the shaft by its bearing housing; the rinsing pipe from the cup's side out through the shell. */
function inside(c: Ctx): Mesh[] {
  const k = c.kit, { Ri, e } = shell(c), [s0, s1, ts] = c.arr("inside.slant") as Vec3, [di, wi, zi] = c.arr("inside.inner") as Vec3, [dc, wc, zc1, zc0] = c.arr("inside.cup") as number[], th = inlet(c), gap = c.p("dome.gap");
  const along = (p: Vec3) => p[0] * Math.cos(th) + p[1] * Math.sin(th), plane = (p: Vec3) => s0 + ((along(p) + Ri) / (2 * Ri)) * (s1 - s0), ro = di / 2, ri = ro - wi, at = (r: number, i: number) => polar(r, (i / SEG) * TAU, 0);
  const slant = lattice(SEG, 1, (i, j, side) => { const p = at(j ? Ri : ri, i); return [p[0], p[1], plane(p) + (side ? ts / 2 : -ts / 2)]; }, { wrap: true });
  // the inner cylinder in three rows, the middle one as high as the rinsing pipe, where the slanting wall lies lower: its cells round the pipe are left open
  const [rd, rw] = c.arr("rinse.size") as Vec2, az = th + c.p("rinse.angle"), zr = c.p("rinse.height"), half = rd / 2 + gap, wide = Math.asin(half / ri);
  const off = (i: number) => Math.abs(Math.atan2(Math.sin(((i + 0.5) / SEG) * TAU - az), Math.cos(((i + 0.5) / SEG) * TAU - az)));
  const tube = lattice(SEG, 3, (i, j, side) => { const p = at(side ? ro : ri, i), z0 = plane(p) + ts / 2, z1 = Math.max(z0 + gap, zr - half); return [p[0], p[1], [z0, z1, Math.max(z1 + gap, zr + half), zi][j]!]; }, { wrap: true, open: (i, j) => j === 1 && off(i) < wide });
  // the cup: its wall with the opening into the rinsing pipe, its bottom, and the bearing housing round the shaft at its top
  const rc = dc! / 2, rin = rc - wc!, [hh, hg] = c.arr("inside.housing") as Vec2, rb = c.arr("shaft.hollow")[0]! / 2 + hg, bore = rd / 2 - rw, hole = bore * Math.SQRT1_2;
  const wall = casing(SEG / 2, 1, [[rin, zc0!], [rin, zc1!]], [[rc, zc0!], [rc, zc1!]], [[az, Math.asin(hole / rc), zr - hole, zr + hole]]);
  const bottom = turned(k, [[0, zc0!], [rin, zc0!], [rin, zc0! + wc!], [0, zc0! + wc!]], SEG / 2), housing = turned(k, rounded([[rb, zc1! - hh], [rin, zc1! - hh], [rin, zc1!], [rb, zc1!, e]]), SEG / 2);
  // flat bars that hold the cup to the inner cylinder, the rinsing pipe the third of three
  const [sh, st, sz] = c.arr("inside.stays") as Vec3, n = c.p("count.stays"), bar = k.translate(k.box(ri - rc + e * 2, st, sh, { bevel: e / 2 }), [(ri + rc) / 2, 0, sz - sh / 2]);
  const stays = Array.from({ length: n }, (_, i) => k.rotate(bar, [0, 0, 1], az + ((i + 1) / (n + 1)) * TAU));
  // the rinsing pipe starts inside the cup's wall, so that its whole end meets the wall
  const start = Math.sqrt(rin * rin - (rd / 2) * (rd / 2));
  return [slant, tube, wall, bottom, housing, ...stays, pipe(k, [polar(start, az, zr), polar(Ri + e / 2, az, zr)], rd / 2, bore, PIPE)];
}

/** The small pipes outside: two taps for the gauge, the drain at the bottom and the drain of the clean side; each with its valve. */
function smallPipes(c: Ctx): { pipes: Mesh[]; valves: Mesh[] } {
  const k = c.kit, { R, zB, e } = shell(c), pipes: Mesh[] = [], valves: Mesh[] = [], L = (d: number) => c.arr("small.valve")[0]! * d;
  const fit = (p: Vec3, dir: Vec3, lever: Vec3, d: number) => { const v = ballValve(c, k, p, dir, lever, d); valves.push(v.body, v.handle); };
  const [td, tw, tz, reach] = c.arr("small.taps") as number[], ta = c.p("small.taps_angle");
  for (const az of [inlet(c) + ta, inlet(c) + Math.PI - ta]) {
    const d = td!, end = R + reach!; pipes.push(pipe(k, [polar(R - e, az, tz!), polar(end, az, tz!)], d / 2, d / 2 - tw!, PIPE));
    fit(polar(end + L(d) / 2, az, tz!), [Math.cos(az), Math.sin(az), 0], [0, 0, 1], d);
    valves.push(k.translate(k.rotate(k.rotate(hex(k, d * c.arr("small.valve_shape")[0]!, d / 2), [0, 1, 0], Math.PI / 2), [0, 0, 1], az), polar(end + L(d), az, tz!)));
  }
  const [dd, dw, drop, run] = c.arr("small.drain") as number[];
  // the drain runs towards the outlet, its lever lying round to the side
  const out = inlet(c) + Math.PI, dir: Vec3 = [Math.cos(out), Math.sin(out), 0];
  pipes.push(pipe(k, bends([[0, 0, zB + e], [0, 0, zB - drop!], polar(run!, out, zB - drop!)], dd!), dd! / 2, dd! / 2 - dw!, PIPE));
  fit(polar(run! + L(dd!) / 2, out, zB - drop!), dir, [-dir[1], dir[0], 0], dd!);
  const [cd, cw, cz, cout, cdown] = c.arr("small.clean_drain") as number[], ca = inlet(c) + c.p("small.clean_drain_angle"), cx = R + cout!;
  pipes.push(pipe(k, bends([polar(R - e, ca, cz!), polar(cx, ca, cz!), polar(cx, ca, cz! - cdown!)], cd!), cd! / 2, cd! / 2 - cw!, PIPE));
  fit(polar(cx, ca, cz! - cdown! - L(cd!) / 2), [0, 0, -1], [Math.cos(ca), Math.sin(ca), 0], cd!);
  return { pipes, valves };
}

/** One swing bolt in its own frame: x out from the axis, z up, the pin's middle at the origin. The forged eye, open towards the shell
 *  between the fork's cheeks so that it lifts off the pin when the bolt swings out, its neck tapering into the bolt; washer, nut. */
function swingBolt(c: Ctx): Mesh {
  const k = c.kit, [pd] = c.arr("bolts.pin_size") as Vec2, [ed, et, neck] = c.arr("bolts.eye") as Vec3, [nf, nh] = c.arr("bolts.nut_size") as Vec2, [wd, wt] = c.arr("bolts.washer") as Vec2, b = c.p("bolts.size"), z0 = c.p("bolts.pin");
  const seat = c.p("bolts.nut") - nh / 2 - z0, re = ed / 2, np = pd / 2 + c.p("dome.gap"), mouth = Math.asin(np / re), e = c.p("shell.edge"), side = Math.acos((b / 2 + 2 * e) / re);
  // round the eye from the mouth's upper side over the neck and back to its lower side, then in along the mouth and round the pin
  const outline: Vec2[] = [...arc(0, 0, re, Math.PI - mouth, Math.PI - side, 4), [-b / 2, neck], [b / 2, neck], ...arc(0, 0, re, side, -Math.PI + mouth, 20), ...arc(0, 0, np, -Math.PI / 2, Math.PI / 2, 8)];
  const eye = k.translate(k.rotate(k.extrude(outline, et, { bevel: e / 4 }), [1, 0, 0], Math.PI / 2), [0, et / 2, 0]);   // a larger bevel turns faces over at the mouth
  const bolt = k.translate(k.cylinder(b / 2, seat + nh + c.p("bolts.thread") - neck + e, { segments: 18, bevel: b / 10 }), [0, 0, neck - e]), washer = k.translate(k.tube(wd / 2, b / 2, wt, { segments: 24, bevel: wt / 4 }), [0, 0, seat - wt]);
  return k.merge(eye, bolt, washer, k.translate(hex(k, nf, nh), [0, 0, seat]));
}

export const components: GroupModule["components"] = {
  C_body(c) {
    const k = c.kit, { shell: sh, lining, flanges } = body(c), small = smallPipes(c), s = shell(c), zs = s.zK + c.arr("shell.seam")[0]!;
    const welds = seams(c, k, zs, zs, s.zJ - s.flange[0] - s.w);
    const one = fork(c, k), pinOne = pin(c, k), forks = boltAngles(c).map((a) => k.rotate(one, [0, 0, 1], a)), pins = boltAngles(c).map((a) => k.rotate(pinOne, [0, 0, 1], a));
    return [k.part("paint_body", sh, flanges, legs(c), forks, small.pipes, welds), k.part("lining", lining), k.part("coating", inside(c)), k.part("dark_fitting", small.valves), k.part("bolt_steel", pins)];
  },
  C_cover_ring(c) {
    const { Ri, zJ } = shell(c), [gw, gd, gi] = c.arr("shell.groove") as Vec3, r = c.p("small.ring") / 2, rg = Ri + gi + gw / 2;
    const section: Vec2[] = Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * TAU; return [rg + r * Math.cos(a), zJ - gd + r + r * Math.sin(a)]; });
    return c.kit.part("rubber", turned(c.kit, section, SEG));
  },
};
// every swing bolt the spec names under C_swing_bolts is drawn the same in its own frame; the spec places and turns each
const spec = Bun.TOML.parse(readFileSync(new URL("../spec/rig.toml", import.meta.url), "utf8")) as { nodes: Record<string, { parent?: string }> };
for (const [id, n] of Object.entries(spec.nodes)) if (n.parent === "C_swing_bolts") components[id] = (c: Ctx) => c.kit.part("bolt_steel", swingBolt(c));
