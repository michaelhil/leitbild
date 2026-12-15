// Fuel: the injection pumps in the valley, one pipe from each to its injector, and the injectors. The injector of the opened cylinder is drawn
// part by part; the others are its outside only. An injector is made along its own z from its tip, x across the engine toward the platform.
// Sizes: params/fuel.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { bends, hex, pierced, pipe, turned } from "../../../generator/skin.ts";
import { type C, LEFT, RIGHT, cylinders, deckOf, injectorInRow, injectorPoint, mirrorX, onRow, opened, pumpAxis } from "./lib/engine-bank.ts";
import { aimAt, coil, nut } from "./lib/engine-shapes.ts";

const GAP = (c: C) => c.p("fits.gap");
const into = (c: C, m: Mesh, y: number, s: number) => onRow(c, injectorInRow(c, m), y, s);
const ARM = (c: C): Vec3 => [Math.sin(c.p("injector.arm")), 0, Math.cos(c.p("injector.arm"))];
const along = (p: Vec3, d: Vec3, t: number): Vec3 => [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t];

// ---- the injector, part by part, in its own frame
/** A turned part from a list of [radius, height] corners, closed or from axis to axis. */
const lathe = (c: C, prof: Vec2[], n = 32) => turned(c.kit, prof, n);
function injectorParts(c: C): Record<string, Mesh> {
  const k = c.kit, g = GAP(c), [low, lowD] = c.arr("injector.lower") as number[], up = c.p("injector.upper"), top = c.p("injector.top");
  const [tipD, shD, out, sh0, sh1] = c.arr("injector.tip") as number[], [nozD, noz1] = c.arr("injector.nozzle") as number[], [coneD, cone0, cone1] = c.arr("injector.cap") as number[];
  const [chD, ch0, ch1] = c.arr("injector.chamber") as number[], [prD, prTop, colD, colH] = c.arr("injector.push") as number[], [spD, spW, sp1] = c.arr("injector.spring") as number[];
  const plateH = c.p("injector.plate"), [scD, scTop] = c.arr("injector.screw") as number[], [lnF, lnH] = c.arr("injector.lock_nut") as number[], [cnF, cnH, cnD, cnTop] = c.arr("injector.closing") as number[];
  const [w1o, w1i, w2o, w2i, wt] = c.arr("injector.washers") as number[], [ro, rt, rAt] = c.arr("injector.ring") as number[];
  const aAt = c.p("injector.arm_at"), [fD, fL, ff, fh, spgD, spgL] = c.arr("injector.filter") as number[], a = ARM(c), aL = c.arr("injector.arm_size")[1] as number;
  const tip = lathe(c, [[0, -out], [tipD / 2 - g, -out], [tipD / 2, -out + g], [tipD / 2, sh0], [shD / 2, sh0], [shD / 2, sh1], [0, sh1]]);
  const cap = lathe(c, [[tipD / 2 + g / 2, cone0], [coneD / 2, cone0], [lowD / 2, cone1], [lowD / 2, low], [w2o / 2 + g / 2, low], [w2o / 2 + g / 2, noz1], [nozD / 2 + g / 2, noz1], [nozD / 2 + g / 2, sh1], [shD / 2 + g / 2, sh1], [shD / 2 + g / 2, sh0], [tipD / 2 + g / 2, sh0]], 48);
  const nozzle = lathe(c, [[0, sh1], [nozD / 2, sh1], [nozD / 2, noz1 - wt], [0, noz1 - wt]]);
  const washer2 = lathe(c, [[w2i / 2, noz1 - wt], [nozD / 2, noz1 - wt], [nozD / 2, noz1], [w2i / 2, noz1]]);
  // the body: a spigot into the cap nut, the long part with the spring's chamber, the flange round it and the arm for the pipe
  // (the flange is as wide as the body is thick: the body is turned below and above it, the flange fills between)
  const [, , ft, f0] = c.arr("injector.flange") as number[];
  const body = k.merge(lathe(c, [[prD / 2 + g, noz1], [w2o / 2, noz1], [w2o / 2, low], [up / 2 - g * 2, low], [up / 2, low + g * 2], [up / 2, f0], [chD / 2, f0], [chD / 2, ch0], [prD / 2 + g, ch0]], 48),
    lathe(c, [[chD / 2, f0 + ft], [up / 2, f0 + ft], [up / 2, top - g * 2], [up / 2 - g * 2, top], [scD / 2 + g, top], [scD / 2 + g, ch1], [chD / 2, ch1]], 48));
  const p0: Vec3 = [0, 0, aAt];
  const filter = aimAt(k, k.merge(turned(k, [[0, aL], [fD / 2 - g, aL], [fD / 2, aL + g], [fD / 2, aL + fL - g], [fD / 2 - g, aL + fL], [0, aL + fL]], 32), k.translate(hex(k, ff, fh), [0, 0, aL + fL]), k.translate(k.cylinder(spgD / 2, spgL, { segments: 16, bevel: g }), [0, 0, aL + fL + fh])), p0, a);
  const push = lathe(c, [[0, noz1], [prD / 2, noz1], [prD / 2, prTop], [colD / 2, prTop], [colD / 2, prTop + colH], [0, prTop + colH]], 24);
  const spring = k.translate(coil(k, spD / 2, spW / 2, sp1 - prTop - colH, c.p("injector.turns"), 14, 6), [0, 0, prTop + colH]);
  const plate = lathe(c, [[0, sp1], [colD / 2, sp1], [colD / 2, sp1 + plateH], [0, sp1 + plateH]]);
  const screw = k.merge(lathe(c, [[0, sp1 + plateH], [scD / 2, sp1 + plateH], [scD / 2, scTop - g], [scD / 2 - g, scTop], [0, scTop]], 24), k.translate(hex(k, lnF, lnH), [0, 0, top + wt]));
  const washer1 = lathe(c, [[w1i / 2, top], [w1o / 2, top], [w1o / 2, top + wt], [w1i / 2, top + wt]]);
  const closing = k.merge(pierced(k, hexOutline(cnF), [k.circleOutline(cnD / 2, 24)], cnH - cnTop, 0), k.translate(k.extrude(hexOutline(cnF), cnTop, { bevelTop: cnF / 16 }), [0, 0, cnH - cnTop]));
  const leak = k.translate(k.cylinder(spgD / 2, spgL, { segments: 16, bevel: g }), [0, 0, top + cnH]);
  const ring = lathe(c, [[lowD / 2 + g / 2, rAt], [ro / 2, rAt], [ro / 2, rAt + rt], [lowD / 2 + g / 2, rAt + rt]], 32);
  return {
    C_nozzle_tip: tip, C_cap_nut: cap, C_nozzle_body: nozzle, C_copper_washers: k.merge(washer1, washer2), C_body: k.merge(body, bodyOutside(c, true)), C_slot_filter: filter,
    C_push_rod: push, C_spring: spring, C_spring_plate: plate, C_adjusting_screw: screw, C_closing_nut: k.merge(k.translate(closing, [0, 0, top]), leak), C_sealing_ring: ring,
  };
}
const hexOutline = (flats: number): Vec2[] => Array.from({ length: 6 }, (_, i): Vec2 => { const a = (i / 6) * 2 * Math.PI, r = flats / Math.sqrt(3); return [r * Math.cos(a), r * Math.sin(a)]; });
/** One of the other injectors: its outside only, plainer where the head hides it. */
function plainInjector(c: C): Mesh {
  const k = c.kit, g = GAP(c), [low, lowD] = c.arr("injector.lower") as number[], [, , , sh0] = c.arr("injector.tip") as number[], up = c.p("injector.upper"), top = c.p("injector.top");
  const [, , ft, f0] = c.arr("injector.flange") as number[], [cnF, cnH] = c.arr("injector.closing") as number[], [fD, fL, ff, fh, spgD, spgL] = c.arr("injector.filter") as number[], aL = c.arr("injector.arm_size")[1] as number;
  // (the other injectors stand in the gaps between the covers, their tops seen only: drawn with few sides)
  const shell = [turned(k, [[0, sh0], [lowD / 2, sh0], [lowD / 2, low], [up / 2, low], [up / 2, f0], [0, f0]], 6), turned(k, [[0, f0 + ft], [up / 2, f0 + ft], [up / 2, top - g * 2], [up / 2 - g * 2, top], [0, top]], 10)];
  const filter = aimAt(k, k.merge(turned(k, [[0, aL], [fD / 2, aL], [fD / 2, aL + fL], [0, aL + fL]], 8), k.translate(hex(k, ff, fh), [0, 0, aL + fL]), k.translate(k.cylinder(spgD / 2, spgL, { segments: 6 }), [0, 0, aL + fL + fh])), [0, 0, c.p("injector.arm_at")], ARM(c));
  return k.merge(...shell, filter, k.translate(hex(k, cnF, cnH), [0, 0, top]), bodyOutside(c, false));
}
/** The flange, arm and nuts of the body, without its turned core; `open`: with the spring's chamber through the flange, and rounder. */
function bodyOutside(c: C, open: boolean): Mesh {
  const n = open ? 32 : 8;
  const k = c.kit, g = GAP(c), up = c.p("injector.upper"), [fl, fw, ft, f0] = c.arr("injector.flange") as number[], [sd, sa] = c.arr("injector.studs") as number[], [nf, nh] = c.arr("injector.stud_nut") as number[];
  const [aD, aL] = c.arr("injector.arm_size") as number[], from = (c.arr("injector.chamber")[0]! / 2 + g) / Math.sin(c.p("injector.arm")), hole = (x: number): Vec2[] => k.circleOutline(sd / 2 + g, n / 2 + 2).map(([p, q]): Vec2 => [p + x, q]);
  return k.merge(k.translate(pierced(k, k.obroundOutline(fl, fw, n / 2 + 2), [...(open ? [k.circleOutline(c.arr("injector.chamber")[0]! / 2, 32)] : []), hole(-sa / 2), hole(sa / 2)], ft, g), [0, 0, f0]),
    aimAt(k, turned(k, [[0, from], [aD / 2, from + aD / 2 / Math.tan(c.p("injector.arm"))], [aD / 2, aL - g], [aD / 2 - g, aL], [0, aL]], n), [0, 0, c.p("injector.arm_at")], ARM(c)),
    ...[-1, 1].map((s) => aimAt(k, hex(k, nf, nh), [s * sa / 2, 0, f0 + ft], [0, 0, 1])));
}

// ---- injection pumps: in the valley, each standing out of the tray's side, its axis rising outward
function pump(c: C): Mesh {
  const k = c.kit, g = GAP(c), t = c.p("pump.thick"), [fs, ft] = c.arr("pump.flange") as number[], [hf, hl] = c.arr("pump.holder") as number[], [rw, rh] = c.arr("pump.rack") as number[], { from, u, end } = pumpAxis(c);
  const l = Math.hypot(end[0] - from[0], end[2] - from[2]), side: Vec3 = [0, 1, 0];
  const body = aimAt(k, k.translate(k.roundedBox(t, t, l - ft - hl, t / 6, { bevel: g * 2, segments: 1 }), [0, 0, ft]), from, u, side);
  const flange = aimAt(k, k.roundedBox(fs, fs, ft, fs / 8, { bevel: g, segments: 1 }), from, u, side);
  // two of its four studs drawn, at opposite corners, to keep the file small
  const studs = [-1, 1].map((a) => aimAt(k, k.translate(nut(k, c.p("pump.nut"), ft), [a * (fs / 2 - fs / 8), a * (fs / 2 - fs / 8), ft]), from, u, side));
  const holder = aimAt(k, k.translate(nut(k, hf, hl), [0, 0, l - hl]), from, u, side);
  const rack = aimAt(k, k.translate(k.roundedBox(t, rw, rh, rw / 3, { bevel: g, segments: 1 }), [0, t / 2 + rw / 2 - g, ft + g]), from, u, side);
  // inside the tray: the housing of its roller tappet, down toward the cam
  const [td, tin] = c.arr("pump.tappet") as number[], tl = (from[0] - tin) / u[0];
  const tappet = aimAt(k, k.translate(k.cylinder(td / 2, tl + g, { segments: 8 }), [0, 0, -tl]), from, u, side);
  return k.merge(body, flange, ...studs, holder, rack, tappet);
}
function pumps(c: C, s: number): Part[] {
  const k = c.kit, one = pump(c), ys = cylinders(c), rod = c.arr("pump.rod") as number[], { from, u } = pumpAxis(c), t = c.p("pump.thick");
  const row = k.merge(ys.map((y) => k.translate(one, [0, y, 0])), k.translate(k.rotate(k.cylinder(rod[0]! / 2, ys.at(-1)! - ys[0]! + t, { segments: 12 }), [1, 0, 0], -Math.PI / 2), [from[0] + u[0] * rod[1]!, ys[0]! - t / 2, from[2] + t / 2 + rod[0]!]));
  return [k.part("engine_paint", s === LEFT ? row : mirrorX(row))];
}

// ---- injection pipes: from the pump's outlet, over the cover, down the gap into the injector's arm; all of one length
/** Where along the injector's arm the pipe ends, and where its nut sits; in the injector's frame. */
function armEnds(c: C) { const [, fL, , fh, , spgL] = c.arr("injector.filter") as number[], aL = c.arr("injector.arm_size")[1] as number, nh = c.arr("pipe.nut")[1] as number; return { end: aL + fL + fh + spgL, nut: aL + fL + fh, nh }; }
/** Rounds each corner of a line as much as `r`, but no more than the lines on either side leave (half of one between two corners). */
function smooth(points: Vec3[], r: number, steps: number): Vec3[] {
  const len = (i: number) => Math.hypot(...([0, 1, 2].map((a) => points[i + 1]![a]! - points[i]![a]!)) as [number, number, number]), out: Vec3[] = [points[0]!];
  for (let i = 1; i + 1 < points.length; i++) {
    const a = norm(points[i - 1]!.map((v, j) => v - points[i]![j]!) as Vec3), b = norm(points[i + 1]!.map((v, j) => v - points[i]![j]!) as Vec3), half = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) / 2;
    const room = Math.min(len(i - 1) * (i === 1 ? 0.9 : 0.5), len(i) * (i + 2 === points.length ? 0.9 : 0.5));
    out.push(...bends([points[i - 1]!, points[i]!, points[i + 1]!], Math.min(r, room * Math.tan(half)), steps).slice(1, -1));
  }
  return [...out, points.at(-1)!];
}
/** The way of the left row's pipe of the cylinder at y = 0, in the model's frame: out of the pump, over the cover, up the gap and into the
 *  injector's arm; as high over the cover as its length leaves; and where its clamp stands on the cover, from the cover up to the pipe. */
function pipeWay(c: C): { way: Vec3[]; clamp: [Vec3, Vec3] } {
  const [od, , length] = c.arr("pipe.size") as number[], air = c.p("pipe.air"), [nf, nh] = c.arr("pipe.nut") as number[], cover = c.arr("cover.size") as number[], head = c.arr("head.size")[2] as number;
  const { end, u } = pumpAxis(c), dir = (p: Vec3): Vec3 => { const o = injectorPoint(c, [0, 0, 0]), q = injectorPoint(c, p); return [q[0] - o[0], q[1] - o[1], q[2] - o[2]]; };
  const a = dir(ARM(c)), d = dir([0, 0, 1]), q0 = injectorPoint(c, along([0, 0, c.p("injector.arm_at")], ARM(c), armEnds(c).end)), q1 = along(q0, a, nh + nf);
  const b = c.p("place.bank"), zc = c.p("place.crank"), Z = (p: Vec3) => p[0] * Math.sin(b) + (p[2] - zc) * Math.cos(b), top = deckOf(c) + head + cover[2] + air + od / 2;
  const over = (X: number, y: number, h: number): Vec3 => [X * Math.cos(b) + (top + h) * Math.sin(b), y, zc - X * Math.sin(b) + (top + h) * Math.cos(b)];
  const p1 = along(end, u, nh + nf);
  const at2 = (h: number) => over(-cover[1] / 4, -cover[0] / 8, h), bend = c.p("pipe.bend");
  const way = (h: number) => smooth([end, p1, at2(h), along(q1, d, (top + h - Z(q1)) / (d[0] * Math.sin(b) + d[2] * Math.cos(b))), q1, q0], bend, 6);
  const len = (p: Vec3[]) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i]![0], q[1] - p[i]![1], q[2] - p[i]![2]), 0);
  let lo = 0, hi = cover[2];
  for (let i = 0; i < 40; i++) { const h = (lo + hi) / 2; if (len(way(h)) < length) lo = h; else hi = h; }
  return { way: way(lo), clamp: [at2(-air - od / 2 + c.p("fits.gap") * 2), at2(lo)] };
}
const norm = (v: Vec3): Vec3 => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; };
/** A pipe, and apart from it the clamp that holds it to the cover: a block from the cover up round the pipe. */
function onePipe(c: C, hollow: boolean): [Mesh, Mesh] {
  const k = c.kit, g = GAP(c), [od, id] = c.arr("pipe.size") as number[], [nf, nh] = c.arr("pipe.nut") as number[], spg = c.arr("injector.filter")[4] as number, { way, clamp: [cb, ct] } = pipeWay(c);
  const body = hollow ? pipe(k, way, od / 2, id / 2, 12) : k.tubePath(way, od / 2, { segments: 8 }), { u, end } = pumpAxis(c), e = armEnds(c);
  const up: Vec3 = [ct[0] - cb[0], ct[1] - cb[1], ct[2] - cb[2]], cl = Math.hypot(...up), [cw, cd] = c.arr("pipe.clamp") as number[];
  const clamp = aimAt(k, k.translate(k.roundedBox(cw, cd, cl + od, cw / 4, { segments: 2 }), [0, 0, (cl + od) / 2]), cb, up, [0, 1, 0]);
  const nut = (p: Vec3, q: Vec3) => aimAt(k, pierced(k, hexOutline(nf), [k.circleOutline(spg / 2 + g / 2, hollow ? 12 : 6)], nh, hollow ? g : 0), p, q);
  const arm = (t: number) => injectorPoint(c, along([0, 0, c.p("injector.arm_at")], ARM(c), t)), aw = arm(e.nut), ad = arm(e.nut + 1);
  return [k.merge(body, nut(end, u), nut(aw, [ad[0] - aw[0], ad[1] - aw[1], ad[2] - aw[2]])), clamp];
}
const pipesOf = (c: C, s: number, which: (i: number) => boolean, hollow: boolean): Part[] => {
  const k = c.kit, ones = onePipe(c, hollow), ys = cylinders(c);
  const each = (one: Mesh) => k.merge(ys.flatMap((y, i) => (which(i) ? [s === LEFT ? k.translate(one, [0, y, 0]) : mirrorX(k.translate(one, [0, y, 0]))] : [])));
  return [k.part("pipe_steel", each(ones[0])), k.part("fitting", each(ones[1]))];
};

const changed = (name: string) => (c: C): Part => c.kit.part(MATERIAL[name]!, into(c, injectorParts(c)[name]!, cylinders(c)[opened(c)]!, LEFT));
const MATERIAL: Record<string, string> = {
  C_body: "machined", C_nozzle_body: "machined", C_nozzle_tip: "forged", C_cap_nut: "machined", C_spring: "spring_steel", C_push_rod: "machined",
  C_spring_plate: "machined", C_adjusting_screw: "fitting", C_closing_nut: "fitting", C_slot_filter: "fitting", C_sealing_ring: "rubber", C_copper_washers: "copper",
};
export const components: GroupModule["components"] = {
  C_pumps_left_row: (c) => pumps(c, LEFT),
  C_pumps_right_row: (c) => pumps(c, RIGHT),
  C_injection_pipe: (c) => pipesOf(c, LEFT, (i) => i === opened(c), true),
  C_pipes_left_row: (c) => pipesOf(c, LEFT, (i) => i !== opened(c), false),
  C_pipes_right_row: (c) => pipesOf(c, RIGHT, () => true, false),
  C_injectors_left_row: (c) => { const one = plainInjector(c); return c.kit.part("machined", cylinders(c).flatMap((y, i) => (i === opened(c) ? [] : [into(c, one, y, LEFT)]))); },
  C_injectors_right_row: (c) => { const one = plainInjector(c); return c.kit.part("machined", cylinders(c).map((y) => into(c, one, y, RIGHT))); },
  ...Object.fromEntries(Object.keys(MATERIAL).map((n) => [n, changed(n)])),
};
