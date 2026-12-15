// The strainer below its cover: the welded body with its nozzles, flanges, legs, inside walls and small valves; the swing bolts; the
// rubber ring; the vent valve. Heights and sizes from params/body.toml. Every part is made of closed solids that touch their neighbours
// or keep a small gap.
import { readFileSync } from "node:fs";
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { Skin, TAU, eyePlate, hex, pipe, bends, polar, turned } from "../../../generator/skin.ts";
import { cast, roundBranch } from "../../../generator/casting.ts";
import { lattice } from "../../../generator/lattice.ts";
import { angleLeg, ballValve, boltAngles, boltBlock, dished, flange, seams, shell } from "./lib/body-shapes.ts";

const SEG = 96, ELL = 16, PIPE = 20;   // points round the body (a multiple of four: pipes at a quarter turn), rows down a dished end, round a small pipe

/** The nozzles: where they leave the shell, and how they end. */
function nozzles(c: Ctx) {
  const pipes = { az: 0, z: c.p("pipes.height"), ro: c.p("pipes.size") / 2, wall: c.p("pipes.wall"), face: c.p("pipes.span") / 2, ring: c.arr("pipes.flange"), hub: c.arr("pipes.hub") as Vec2, holes: [c.p("count.pipe_holes"), ...c.arr("pipes.holes")], seg: SEG - 16 };
  const [rd, rw] = c.arr("rinse.size") as Vec2;
  const rinse = { az: c.p("rinse.angle"), z: c.p("rinse.height"), ro: rd / 2, wall: rw, face: c.p("rinse.face"), ring: c.arr("rinse.flange"), hub: c.arr("rinse.hub") as Vec2, holes: [c.p("count.rinse_holes"), ...c.arr("rinse.holes")], seg: SEG / 2 };
  return [pipes, { ...pipes, az: Math.PI }, rinse].map((n) => ({ ...n, end: n.face - n.ring[1]! - n.ring[3]! - n.hub[1], bore: n.ro - n.wall }));
}

function body(c: Ctx) {
  const k = c.kit, s = shell(c), { R, Ri, t, D, zB, zK, zJ, e, w } = s, [fh, fo] = s.flange, [gw, gd, gi] = c.arr("shell.groove") as Vec3, [bo, bi] = c.arr("pipes.blend") as Vec2;
  const [dd, dw] = c.arr("small.drain") as number[], hole = dd! / 2 - dw!, step = TAU / SEG;
  // rows of the straight wall, evenly from under the flange's weld down to the knuckle; then the dished end down to the drain's hole
  const zTop = zJ - fh - w, n = Math.max(2, Math.round((zTop - zK) / c.p("mesh.row"))), wall = Array.from({ length: n + 1 }, (_, i) => zTop - ((zTop - zK) * i) / n);
  const ell = (a: number, b: number): Vec2[] => Array.from({ length: ELL }, (_, i) => { const th = ((i + 1) / ELL) * Math.acos(hole / a); return [a * Math.cos(th), zK - b * Math.sin(th)]; });
  const outer: Vec2[] = [[Ri + e, zJ], [Ri + gi, zJ], [Ri + gi, zJ - gd], [Ri + gi + gw, zJ - gd], [Ri + gi + gw, zJ], [R + fo - e, zJ], [R + fo, zJ - e], [R + fo, zJ - fh + e], [R + fo - e, zJ - fh], [R + w, zJ - fh], ...wall.map((z): Vec2 => [R, z]), ...ell(R, D)];
  const inner: Vec2[] = [[Ri, zJ - e], [Ri, zJ - fh], ...wall.map((z): Vec2 => [Ri, z]), ...ell(Ri, D - t)];
  const rows = (line: Vec2[], z: number, span: number): [number, number] => [line.findLastIndex((p) => p[1] >= z + span), line.findIndex((p) => p[1] <= z - span)];
  const half = (r: number, span: number) => Math.ceil(Math.asin(Math.min(1, span / r)) / step);
  const N = nozzles(c), sk = new Skin();
  const out = cast(sk, outer, SEG, N.map((q) => { const span = q.ro + 2 * bo; return roundBranch(q.az, q.z, () => q.ro, [[R + 2 * bo, q.ro], [q.end, q.ro]], { half: half(R, span), rows: rows(outer, q.z, span), blend: bo, between: 4 }); }));
  const inn = cast(sk, inner, SEG, N.map((q) => { const span = q.bore + 3 * bi; return roundBranch(q.az, q.z, () => q.bore, [[Ri + 2 * bi, q.bore], [q.end, q.bore]], { half: half(Ri, span), rows: rows(inner, q.z, span), blend: bi, between: 3 }); }));
  sk.strip(out.first, inn.first); sk.strip(out.last, inn.last);
  N.forEach((q, i) => sk.zip(out.ends[i]!, inn.ends[i]!, (p) => Math.atan2(p[2] - q.z, -p[0] * Math.sin(q.az) + p[1] * Math.cos(q.az))));
  const flanges = N.map((q) => flange(k, polar(q.end, q.az, q.z), [Math.cos(q.az), Math.sin(q.az), 0], q.bore, q.hub, q.ring, { count: q.holes[0]!, pitch: q.holes[1]! / 2, radius: q.holes[2]! / 2 }, e, q.seg));
  return { shell: sk.solid(k), flanges };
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

/** The walls inside: the slanting wall, the inner cylinder on it, the cup the arm's shaft ends in and the rinsing pipe from it. */
function inside(c: Ctx): Mesh[] {
  const k = c.kit, { Ri, e } = shell(c), [s0, s1, ts] = c.arr("inside.slant") as Vec3, [di, wi, zi] = c.arr("inside.inner") as Vec3, [dc, wc, zc1, zc0] = c.arr("inside.cup") as number[];
  const plane = (x: number) => s0 + ((x + Ri) / (2 * Ri)) * (s1 - s0), ro = di / 2, ri = ro - wi, at = (r: number, i: number) => polar(r, (i / SEG) * TAU, 0);
  const slant = lattice(SEG, 1, (i, j, side) => { const p = at(j ? Ri : ri, i); return [p[0], p[1], plane(p[0]) + (side ? ts / 2 : -ts / 2)]; }, { wrap: true });
  const tube = lattice(SEG, 1, (i, j, side) => { const p = at(side ? ro : ri, i); return [p[0], p[1], j ? zi : plane(p[0]) + ts / 2]; }, { wrap: true });
  const rc = dc! / 2, cup = turned(k, [[0, zc0!], [rc - e, zc0!], [rc, zc0! + e], [rc, zc1!], [rc - wc!, zc1!], [rc - wc!, zc0! + wc!], [0, zc0! + wc!]], SEG / 2);
  const [rd, rw] = c.arr("rinse.size") as Vec2, az = c.p("rinse.angle"), zr = c.p("rinse.height");
  // flat bars that hold the cup, the rinsing pipe the third of three
  const [sh, st, sz] = c.arr("inside.stays") as Vec3, n = c.p("count.stays"), bar = k.translate(k.box(ri - rc + e * 2, st, sh, { bevel: e / 2 }), [(ri + rc) / 2, 0, sz - sh / 2]);
  const stays = Array.from({ length: n }, (_, i) => k.rotate(bar, [0, 0, 1], az + ((i + 1) / (n + 1)) * TAU));
  return [slant, tube, cup, ...stays, pipe(k, [polar(rc - wc! / 2, az, zr), polar(Ri + e / 2, az, zr)], rd / 2, rd / 2 - rw, PIPE)];
}

/** The small pipes outside: two taps for the gauge, the drain at the bottom and the drain of the clean side; each with its valve. */
function smallPipes(c: Ctx): { pipes: Mesh[]; valves: Mesh[] } {
  const k = c.kit, { R, zB, e } = shell(c), pipes: Mesh[] = [], valves: Mesh[] = [], L = (d: number) => c.arr("small.valve")[0]! * d;
  const fit = (p: Vec3, dir: Vec3, lever: Vec3, d: number) => { const v = ballValve(c, k, p, dir, lever, d); valves.push(v.body, v.handle); };
  const [td, tw, tz, reach] = c.arr("small.taps") as number[], ta = c.p("small.taps_angle");
  for (const az of [ta, Math.PI - ta]) {
    const d = td!, end = R + reach!; pipes.push(pipe(k, [polar(R - e, az, tz!), polar(end, az, tz!)], d / 2, d / 2 - tw!, PIPE));
    fit(polar(end + L(d) / 2, az, tz!), [Math.cos(az), Math.sin(az), 0], [0, 0, 1], d);
    valves.push(k.translate(k.rotate(k.rotate(hex(k, d * c.arr("small.valve_shape")[0]!, d / 2), [0, 1, 0], Math.PI / 2), [0, 0, 1], az), polar(end + L(d), az, tz!)));
  }
  const [dd, dw, drop, run] = c.arr("small.drain") as number[];
  pipes.push(pipe(k, bends([[0, 0, zB + e], [0, 0, zB - drop!], [-run!, 0, zB - drop!]], dd!), dd! / 2, dd! / 2 - dw!, PIPE));
  fit([-run! - L(dd!) / 2, 0, zB - drop!], [-1, 0, 0], [0, -1, 0], dd!);
  const [cd, cw, cz, cout, cdown] = c.arr("small.clean_drain") as number[], ca = c.p("small.clean_drain_angle"), cx = R + cout!;
  pipes.push(pipe(k, bends([polar(R - e, ca, cz!), polar(cx, ca, cz!), polar(cx, ca, cz! - cdown!)], cd!), cd! / 2, cd! / 2 - cw!, PIPE));
  fit(polar(cx, ca, cz! - cdown! - L(cd!) / 2), [0, 0, -1], [Math.cos(ca), Math.sin(ca), 0], cd!);
  return { pipes, valves };
}

/** One swing bolt in its own frame: x out from the axis, z up, the pin's middle at the origin. Pin, eye, bolt, washer, nut. */
function swingBolt(c: Ctx): Mesh {
  const k = c.kit, [pd, pl] = c.arr("bolts.pin_size") as Vec2, [ed, et] = c.arr("bolts.eye") as Vec2, [nf, nh] = c.arr("bolts.nut_size") as Vec2, [wd, wt] = c.arr("bolts.washer") as Vec2, b = c.p("bolts.size"), z0 = c.p("bolts.pin");
  const seat = c.p("bolts.nut") - nh / 2 - z0, across = (m: Mesh, y: number) => k.translate(k.rotate(m, [1, 0, 0], -Math.PI / 2), [0, y, 0]);
  const pin = across(k.cylinder(pd / 2, pl, { segments: 16, bevel: pd / 10 }), -pl / 2), eye = across(k.cylinder(ed / 2, et, { segments: 28, bevel: et / 8 }), -et / 2);
  const bolt = k.cylinder(b / 2, seat + nh + c.p("bolts.thread"), { segments: 18, bevel: b / 10 }), washer = k.translate(k.tube(wd / 2, b / 2, wt, { segments: 24, bevel: wt / 4 }), [0, 0, seat - wt]);
  return k.merge(pin, eye, bolt, washer, k.translate(hex(k, nf, nh), [0, 0, seat]));
}

export const components: GroupModule["components"] = {
  C_body(c) {
    const k = c.kit, { shell: sh, flanges } = body(c), z0 = c.p("bolts.pin"), h = c.p("blocks.lower"), small = smallPipes(c), s = shell(c), zs = s.zK + c.arr("shell.seam")[0]!;
    const welds = seams(c, k, zs, zs, s.zJ - s.flange[0] - s.w);
    const forks = boltAngles(c).map((a) => k.rotate(boltBlock(c, k, z0 - h / 2, h, true, z0), [0, 0, 1], a));
    return [k.part("paint_body", sh, flanges, legs(c), forks, small.pipes, welds), k.part("coating", inside(c)), k.part("dark_fitting", small.valves)];
  },
  C_cover_ring(c) {
    const { Ri, zJ } = shell(c), [gw, gd, gi] = c.arr("shell.groove") as Vec3, r = c.p("small.ring") / 2, rg = Ri + gi + gw / 2;
    const section: Vec2[] = Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * TAU; return [rg + r * Math.cos(a), zJ - gd + r + r * Math.sin(a)]; });
    return c.kit.part("rubber", turned(c.kit, section, SEG));
  },
  C_vent_valve(c) {
    const k = c.kit, [vr, vd, vh] = c.arr("small.vent") as Vec3, va = c.p("small.vent_angle"), { zKd } = shell(c), z = dished(c, zKd, 1)(vr) + vh, L = c.arr("small.valve")[0]! * vd;
    const v = ballValve(c, k, polar(vr, va, z + L / 2), [0, 0, 1], [-Math.sin(va), Math.cos(va), 0], vd);
    return [k.part("bronze", v.body), k.part("dark_fitting", v.handle)];
  },
};
// every swing bolt the spec names under C_swing_bolts is drawn the same in its own frame; the spec places and turns each
const spec = Bun.TOML.parse(readFileSync(new URL("../spec/rig.toml", import.meta.url), "utf8")) as { nodes: Record<string, { parent?: string }> };
for (const [id, n] of Object.entries(spec.nodes)) if (n.parent === "C_swing_bolts") components[id] = (c: Ctx) => c.kit.part("bolt_steel", swingBolt(c));
