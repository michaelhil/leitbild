// The cover and all it carries: the dome with its blocks, lugs, stool and the plate under it; the drive (gear and motor); the shaft seal;
// the rinsing arm with its shaft; the screen; the ring under the screen with its bolts and the bush. Sizes from params/cover.toml and the
// shell's from params/body.toml. The arm stands at arm.angle; its wing is hollow and opens into the shaft's bore.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, aim, eyePlate, hex, polar, rounded, turned } from "../../../generator/skin.ts";
import { casing, lattice, web } from "../../../generator/lattice.ts";
import { ballValve, boltAngles, boltBlock, dished, seams, shell } from "./lib/body-shapes.ts";

const SEG = 96, ELL = 16, ROWS = 24;   // points round the dome, rows over a dished end, rows along the wing

/** Heights the parts share: the top of the dome, of the boss, of the stool; the hole the shaft passes through. */
function tops(c: Ctx) {
  const { zKd, D } = shell(c), apex = zKd + D, boss = apex + c.arr("dome.boss")[1]!, stool = apex + c.arr("stool.size")[1]!;
  return { apex, boss, stool, hole: c.arr("shaft.size")[0]! / 2 + c.p("dome.gap") };
}

function dome(c: Ctx): Mesh[] {
  const k = c.kit, { R, Ri, zJ, zKd, e, w, flange: [fh, fo] } = shell(c), { apex, boss, stool, hole } = tops(c), out = dished(c, zKd, 1), inn = dished(c, zKd, 1, true);
  const dish = (a: number, f: (r: number) => number): Vec2[] => Array.from({ length: ELL }, (_, i) => { const r = a * Math.cos(((i + 1) / ELL) * Math.acos(hole / a)); return [r, f(r)]; });
  // the shell: flange, wall, dished top with the shaft's hole, in one turned solid
  const profile: Vec2[] = [[Ri + e, zJ], [R + fo - e, zJ], [R + fo, zJ + e], [R + fo, zJ + fh - e], [R + fo - e, zJ + fh], [R + w, zJ + fh], [R, zJ + fh + w], [R, zKd], ...dish(R, out), ...dish(Ri, inn).reverse(), [Ri, zKd], [Ri, zJ + e]];
  const body = turned(k, profile, SEG);
  const [bd] = c.arr("dome.boss") as Vec2, bossM = turned(k, [[hole, out(bd / 2) - e], [bd / 2, out(bd / 2) - e], [bd / 2, boss - e], [bd / 2 - e, boss], [hole, boss]], SEG / 2);
  // the slotted blocks the swing bolts' nuts bear on
  const hu = c.p("blocks.upper"), zu = c.p("bolts.nut") - c.arr("bolts.nut_size")[1]! / 2 - c.arr("bolts.washer")[1]! - hu;
  const blocks = boltAngles(c).map((a) => k.rotate(boltBlock(c, k, zu, hu, false), [0, 0, 1], a));
  // three lifting lugs, each a plate standing on the dome with its hole above
  const [lt, lw, lh, ld] = c.arr("lugs.plate") as number[], rl = c.p("lugs.place"), r0 = rl - lw! / 2, r1 = rl + lw! / 2, zc = out(rl) + lh!;
  const foot = Array.from({ length: 9 }, (_, i): Vec2 => { const r = r0 + ((r1 - r0) * i) / 8; return [r, out(r) - e]; });
  const crown = Array.from({ length: 13 }, (_, i): Vec2 => { const a = (i / 12) * Math.PI; return [rl + (lw! / 2) * Math.cos(a), zc + (lw! / 2) * Math.sin(a)]; });
  const lug = k.translate(k.rotate(eyePlate(k, [...foot, ...crown], [rl, zc], ld! / 2, lt!, 20, e), [1, 0, 0], Math.PI / 2), [0, lt! / 2, 0]);
  const lugs = Array.from({ length: c.p("lugs.count") }, (_, i) => k.rotate(lug, [0, 0, 1], c.p("lugs.first") + (i / c.p("lugs.count")) * TAU));
  // four blocks inside the edge that the ring's studs go into
  const [bh, bw, bdp] = c.arr("dome.blocks") as Vec3, rb = c.arr("ring_bolts.size")[1]!, stud = c.arr("ring_bolts.size")[0]! / 2 + c.p("dome.gap") / 2;
  const inner = eyePlate(k, [[Ri - bdp, -bw / 2], [Ri + e, -bw / 2], [Ri + e, bw / 2], [Ri - bdp, bw / 2]], [rb, 0], stud, bh, 16, e / 2);
  const ringBlocks = Array.from({ length: c.p("count.ring_lugs") }, (_, i) => k.rotate(k.translate(inner, [0, 0, zJ]), [0, 0, 1], c.p("ring_bolts.start") + (i / c.p("count.ring_lugs")) * TAU));
  // the plate under the dome, on its webs
  const [pd, pt, pz] = c.arr("plate.size") as Vec3, [wt, w0] = c.arr("plate.webs") as Vec2, pr = pd / 2;
  const plate = turned(k, rounded([[hole, pz], [pr, pz, e], [pr, pz + pt, e], [hole, pz + pt]]), SEG);
  const webLine: Vec2[] = [[w0, pz + pt - e], [pr - wt, pz + pt - e], ...Array.from({ length: 7 }, (_, i): Vec2 => { const r = pr - wt - ((pr - wt - w0) * i) / 6; return [r, inn(r) + e]; })];
  const webs = Array.from({ length: c.p("count.webs") }, (_, i) => k.rotate(web(webLine, wt), [0, 0, 1], (i / c.p("count.webs") + 1 / 12) * TAU));
  // the stool that carries the gear: a round wall with windows to the seal and the shaft's flats, and its top plate
  const [sd, , sw] = c.arr("stool.size") as Vec3, [tt, th] = c.arr("stool.top") as Vec2, [ww, wh] = c.arr("stool.windows") as Vec2, sr = sd / 2, z0 = out(sr) - e, z1 = stool - tt;
  const win = Array.from({ length: c.p("count.windows") }, (_, i): [number, number, number, number] => [-Math.PI / 2 + (i / c.p("count.windows")) * TAU, Math.asin(ww / 2 / sr), z1 - e * 3 - wh, z1 - e * 3]);
  const wall = casing(SEG * 2 / 3, 1, [[sr - sw, z0], [sr - sw, z1]], [[sr, z0], [sr, z1]], win);
  const top = turned(k, rounded([[th / 2, z1], [sr, z1], [sr, stool, e], [th / 2, stool, e / 2]]), SEG * 2 / 3);
  // the half coupling the vent valve sits on
  const [vr, vd, vh] = c.arr("small.vent") as Vec3, va = c.p("small.vent_angle"), coupling = k.translate(k.cylinder(vd * c.arr("small.valve_shape")[0]! / 2, vh + e, { segments: 20, bevel: e / 2 }), polar(vr, va, out(vr) - e));
  const zs = zKd - c.arr("shell.seam")[0]!, welds = seams(c, k, zs, zJ + fh + w, zs);
  return [body, welds, bossM, ...blocks, ...lugs, ...ringBlocks, plate, ...webs, wall, top, coupling];
}

/** The drive: right-angled gear on the stool, motor lying towards the outlet, terminal box with its gland; the gear's hollow output
 *  reaches down over the shaft, a pin through both. */
function drive(c: Ctx) {
  const k = c.kit, { stool } = tops(c), [fl, fw, fh, hl, hw, hh] = c.arr("drive.gear") as number[], [md, ml, my, mz] = c.arr("drive.motor") as number[], [fd, ft] = c.arr("drive.flange") as Vec2;
  const [rh, rt, corner] = c.arr("drive.ribs") as Vec3, [td, tw] = c.arr("drive.terminal") as Vec2, [gd, gh] = c.arr("drive.gland") as Vec2, [ud, ul, pin] = c.arr("drive.hub") as Vec3, e = c.p("shell.edge");
  const z1 = stool + fh!, z2 = z1 + hh!, zm = z2 - mz!, x0 = -hl! / 2, rm = md! / 2, top = c.p("stack.top") - gh;
  const gear = [
    k.translate(k.roundedBox(fl!, fw!, fh!, corner * 3, { bevel: e }), [0, 0, stool]),
    k.translate(k.roundedBox(hl!, hw!, hh!, corner * 4, { bevel: e * 2 }), [0, 0, z1]),
    k.translate(k.tube(ud / 2, c.arr("shaft.size")[0]! / 2, ul, { segments: 32, bevel: e / 2 }), [0, 0, stool - ul]),
  ];
  // the pin through hub and shaft: its two ends, standing out of the hub
  const sD = c.arr("shaft.size")[0]!, stub = k.rotate(k.cylinder(pin / 2, (ud - sD) / 2 + pin / 2, { segments: 12, bevel: pin / 6 }), [1, 0, 0], -Math.PI / 2);
  for (const s of [-1, 1]) gear.push(k.translate(k.rotate(stub, [0, 0, 1], s > 0 ? 0 : Math.PI), [0, s * (sD / 2 + c.p("dome.gap")), stool - ul / 2]));
  // the motor along -x: its flange on the gear, the ribbed body and the fan cowl
  const n = 28, body = ml! - fd / 4, rib = k.translate(k.box(rh + e, rt, body - e * 8, { bevel: rt / 4 }), [rm + rh / 2 - e / 2, 0, ft + e * 4]);
  const along = k.merge(
    k.cylinder(fd / 2, ft, { segments: 40, bevel: e }),
    k.translate(k.cylinder(rm, body, { segments: 40, bevel: e }), [0, 0, ft]),
    ...Array.from({ length: n }, (_, i) => k.rotate(rib, [0, 0, 1], ((i + 0.5) / n) * TAU)),
    k.translate(k.cylinder(rm + rh, ml! - body, { segments: 40, bevel: e * 2 }), [0, 0, ft + body]),
  );
  const motor = [aim(k, along, [x0, my!, zm], [-1, 0, 0])];
  const xb = x0 - ft - ml! / 2, box = k.translate(k.roundedBox(td, tw, top - zm, corner, { bevel: e }), [xb, my!, zm]);
  const gland = k.merge(k.translate(hex(k, gd * 1.15, gh / 2), [xb, my!, top]), k.translate(k.cylinder(gd / 2 - e, gh, { segments: 16, bevel: e }), [xb, my!, top]));
  return { gear, motor: [...motor, box], gland };
}

/** The shaft seal: a bronze housing on the boss, the shaft through it. */
function seal(c: Ctx): Mesh {
  const k = c.kit, { boss, hole } = tops(c), [sd, sh, fd, ft] = c.arr("seal.size") as number[], e = c.p("shell.edge");
  return turned(k, rounded([[hole, boss], [fd! / 2, boss, e / 2], [fd! / 2, boss + ft!, e / 2], [sd! / 2, boss + ft!, e], [sd! / 2, boss + sh!, e], [hole, boss + sh!, e / 2]]), SEG / 2);
}

/** The arm: hollow shaft with a thicker piece where the wing sits, a window into its bore; solid above, with flats; the hollow wing. */
function arm(c: Ctx): { shaft: Mesh[]; wing: Mesh } {
  const k = c.kit, { stool } = tops(c), [sD, s0] = c.arr("shaft.size") as Vec2, sr = sD / 2, bore = c.p("shaft.bore") / 2, [hd, hx] = c.arr("arm.hub") as Vec2, hr = hd / 2, e = c.p("shell.edge");
  const [ex, ez0, ez1] = c.arr("arm.edge") as Vec3, [rz0, rz1] = c.arr("arm.root") as Vec2, [w0, w1, slot] = c.arr("arm.widths") as Vec3, p = c.p("arm.plate"), az = c.p("arm.angle");
  const zh0 = rz0 - hx, zh1 = rz1 + hx, [fa, fz, fl] = c.arr("shaft.flats") as Vec3, zTop = stool - c.arr("drive.hub")[1]! + c.p("shaft.reach");
  const half = Math.asin((w0 / 2 - p) / hr), shaft = casing(48, 1, [[bore, s0], [bore, zh1]], [[sr, s0], [sr, zh0 - e * 2], [hr, zh0], [hr, zh1]], [[az, half, rz0 + p, rz1 - p]]);
  const rod = k.translate(k.cylinder(sr, fz - zh1, { segments: 32 }), [0, 0, zh1]);
  const cut = Math.asin(fa / 2 / sr), flat: Vec2[] = [-1, 1].flatMap((s) => Array.from({ length: 9 }, (_, i): Vec2 => { const a = (s < 0 ? 0 : Math.PI) - cut + (2 * cut * i) / 8; return [sr * Math.cos(a), sr * Math.sin(a)]; }));
  const flats = k.translate(k.extrude(flat, fl, { bevel: e / 2 }), [0, 0, fz]), end = k.translate(k.cylinder(sr, zTop - fz - fl, { segments: 32, bevel: e }), [0, 0, fz + fl]);
  // the wing: a hollow box section from inside the hub out to the screen, its edges curving up and down, narrowing at its edge to the slot
  const r0 = hr - p, rn = ex - c.p("arm.nose"), q = c.p("arm.curve");
  const at = (j: number) => { if (j === ROWS) return { r: ex, w: slot / 2 + p, lo: ez0, hi: ez1 };
    const r = r0 + ((rn - r0) * j) / (ROWS - 1), s = (r - r0) / (rn - r0), f = 1 - (1 - s) ** q;
    return { r, w: (w0 + (w1 - w0) * s) / 2, lo: rz0 + (ez0 - rz0) * f, hi: rz1 + (ez1 - rz1) * f }; };
  const wing = lattice(8, ROWS, (i, j, side) => {
    const g = at(j), inset = side ? 0 : p, a = g.w - inset, cz = Math.min(a, (g.hi - g.lo) / 2) / 3, lo = g.lo + inset, hi = g.hi - inset;
    const [t, z] = ([[a, lo + cz], [a, hi - cz], [a - cz, hi], [-a + cz, hi], [-a, hi - cz], [-a, lo + cz], [-a + cz, lo], [a - cz, lo]] as Vec2[])[i]!;
    return [g.r * Math.cos(az) - t * Math.sin(az), g.r * Math.sin(az) + t * Math.cos(az), z];
  }, { wrap: true });
  return { shaft: [shaft, rod, flats, end], wing };
}

/** The screen: plain lower rim, the drum of wire, rods outside it, bands round the rods, the end ring at the top. */
function screen(c: Ctx): { wire: Mesh; steel: Mesh[] } {
  const k = c.kit, [, z0, z1] = c.arr("screen.size") as Vec3, [ri, wt] = c.arr("screen.wires") as Vec2, [rw, rd] = c.arr("screen.rods") as Vec2, [lh, lt, th, tt] = c.arr("screen.rims") as number[], [bh, bt] = c.arr("screen.bands") as Vec2, e = c.p("shell.edge") / 3;
  const ring = (a: number, b: number, lo: number, hi: number) => turned(k, rounded([[a, lo, e], [b, lo, e], [b, hi, e], [a, hi, e]]), SEG);
  const zw = z1 - th!, ro = ri + wt, n = c.p("count.rods"), nb = c.p("count.bands");
  const rod = k.translate(k.box(rd, rw, zw - z0, { bevel: e }), [ro + rd / 2 - e, 0, z0]);
  const bands = Array.from({ length: nb }, (_, i) => { const z = z0 + ((zw - z0) * (i + 1)) / (nb + 1); return ring(ro + rd - e, ro + rd + bt, z - bh / 2, z + bh / 2); });
  return { wire: turned(k, [[ri, z0], [ro, z0], [ro, zw], [ri, zw]], SEG), steel: [ring(ri, ri + lt!, z0 - lh!, z0), ring(ri, ri + tt!, zw, z1), ...Array.from({ length: n }, (_, i) => k.rotate(rod, [0, 0, 1], ((i + 0.5) / n) * TAU)), ...bands] };
}

/** The ring under the screen: rim, four lugs for the studs, three spokes, the hub the bush sits in. */
function supportRing(c: Ctx): Mesh[] {
  const k = c.kit, [od, id, t, z0] = c.arr("ring.size") as number[], [lw, lo] = c.arr("ring.lugs") as Vec2, [hd, hh, hb] = c.arr("ring.hub") as Vec3, e = c.p("shell.edge"), gap = c.p("dome.gap");
  const rb = c.arr("ring_bolts.size")[1]!, stud = c.arr("ring_bolts.size")[0]! / 2 + gap / 2, ro = od! / 2, rin = id! / 2, z1 = z0! + t!;
  const rim = turned(k, rounded([[rin, z0!, e], [ro, z0!, e], [ro, z1, e], [rin, z1, e]]), SEG);
  const lug = eyePlate(k, rounded([[ro - e * 4, -lw / 2], [lo / 2, -lw / 2, lw / 4], [lo / 2, lw / 2, lw / 4], [ro - e * 4, lw / 2]]), [rb, 0], stud, t!, 16, e / 2);
  const lugs = Array.from({ length: c.p("count.ring_lugs") }, (_, i) => k.rotate(k.translate(lug, [0, 0, z0!]), [0, 0, 1], c.p("ring_bolts.start") + (i / c.p("count.ring_lugs")) * TAU));
  const sw = c.p("ring.spokes"), hr = hd / 2, spoke = k.translate(k.box(rin - hr + e * 4, sw, t!, { bevel: e }), [(rin + hr) / 2, 0, z0!]);
  const spokes = Array.from({ length: c.p("count.spokes") }, (_, i) => k.rotate(spoke, [0, 0, 1], (i / c.p("count.spokes") + 1 / 6) * TAU));
  const zb = z0!, hub = turned(k, rounded([[hb / 2, zb, e / 2], [hr, zb, e], [hr, zb + hh, e], [hb / 2, zb + hh, e / 2]]), SEG / 2);
  return [rim, ...lugs, ...spokes, hub];
}

/** The ring's four studs and their locking nuts under the lugs. */
function ringBolts(c: Ctx): Mesh {
  const k = c.kit, [d, rb, flats, thread, nh] = c.arr("ring_bolts.size") as number[], z0 = c.arr("ring.size")[3]!, [bh] = c.arr("dome.blocks") as Vec3, zJ = c.p("stack.joint"), e = c.p("shell.edge");
  const zn = z0 - nh!, one = k.merge(k.translate(hex(k, flats!, nh!), [rb!, 0, zn]), k.translate(k.cylinder(d! / 2, zJ + bh - e - (zn - thread!), { segments: 16, bevel: d! / 10 }), [rb!, 0, zn - thread!]));
  return k.merge(Array.from({ length: c.p("count.ring_lugs") }, (_, i) => k.rotate(one, [0, 0, 1], c.p("ring_bolts.start") + (i / c.p("count.ring_lugs")) * TAU)));
}

export const components: GroupModule["components"] = {
  C_dome: (c) => c.kit.part("paint_body", dome(c)),
  C_vent_valve(c) {
    const k = c.kit, [vr, vd, vh] = c.arr("small.vent") as Vec3, va = c.p("small.vent_angle"), { zKd } = shell(c), z = dished(c, zKd, 1)(vr) + vh, L = c.arr("small.valve")[0]! * vd;
    const v = ballValve(c, k, polar(vr, va, z + L / 2), [0, 0, 1], [-Math.sin(va), Math.cos(va), 0], vd);
    return [k.part("bronze", v.body), k.part("dark_fitting", v.handle)];
  },
  C_drive(c) { const d = drive(c); return [c.kit.part("gear_cast", d.gear), c.kit.part("paint_motor", d.motor), c.kit.part("dark_fitting", d.gland)]; },
  C_shaft_seal: (c) => c.kit.part("bronze", seal(c)),
  C_backwash_arm(c) { const a = arm(c); return [c.kit.part("machined", a.shaft), c.kit.part("stainless", a.wing)]; },
  C_screen(c) { const s = screen(c); return [c.kit.part("screen_wire", s.wire), c.kit.part("stainless", s.steel)]; },
  C_support_ring: (c) => c.kit.part("paint_ring", supportRing(c)),
  C_ring_bolts: (c) => c.kit.part("bolt_steel", ringBolts(c)),
  C_arm_bush(c) {
    const [od, id, h] = c.arr("bush.size") as Vec3;
    return c.kit.part("plastic", c.kit.translate(c.kit.tube(od / 2, id / 2, h, { segments: 32, bevel: c.p("shell.edge") / 3 }), [0, 0, c.arr("ring.size")[3]!]));
  },
};
