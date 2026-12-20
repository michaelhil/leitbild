// The cover and all it carries: the dome with its blocks, lugs, stool and the plate under it; the drive (gear and motor); the shaft seal;
// the rinsing arm with its shaft; the screen; the ring under the screen with its bolts and the bush. Sizes from params/cover.toml and the
// shell's from params/body.toml. Every direction round the axis is stated from the inlet's (pipes.inlet). The arm stands at arm.angle:
// a suction channel along the screen, two ducts into the shaft's hollow lower part.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, aim, bends, eyePlate, hex, pipe, polar, rounded, turned } from "../../../generator/skin.ts";
import { type Window, casing, lattice, web } from "../../../generator/lattice.ts";
import { ballValve, boltAngles, dished, ear, inlet, seams, shell } from "./lib/body-shapes.ts";

const SEG = 96, ELL = 16;   // points round the dome, rows over a dished end

/** Heights the parts share: the top of the dome, of the boss, of the stool; the hole the shaft passes through. */
function tops(c: Ctx) {
  const { zKd, D } = shell(c), apex = zKd + D, boss = apex + c.arr("dome.boss")[1]!, stool = apex + c.arr("stool.size")[1]!;
  return { apex, boss, stool, hole: c.arr("shaft.size")[0]! / 2 + c.p("dome.gap") };
}

/** The dome: the painted steel, the lining inside it, and what is fixed inside it (the plate under it, its webs, the ring's blocks). */
function dome(c: Ctx): { steel: Mesh[]; lining: Mesh; inside: Mesh[] } {
  const k = c.kit, { R, Ri, zJ, zKd, e, w, D, t, flange: [fh, fo] } = shell(c), { apex, boss, stool, hole } = tops(c), out = dished(c, zKd, 1), inn = dished(c, zKd, 1, true);
  const L = c.p("shell.lining"), head = (a: number, b: number) => (r: number) => zKd + b * Math.sqrt(Math.max(0, 1 - (r / a) * (r / a))), steel = head(Ri + L, D - t + L);
  const dish = (a: number, f: (r: number) => number): Vec2[] => Array.from({ length: ELL }, (_, i) => { const r = a * Math.cos(((i + 1) / ELL) * Math.acos(hole / a)); return [r, f(r)]; });
  // the shell: flange, wall, dished top with the shaft's hole, in one turned solid
  const profile: Vec2[] = [[Ri + e, zJ], [R + fo - e, zJ], [R + fo, zJ + e], [R + fo, zJ + fh - e], [R + fo - e, zJ + fh], [R + w, zJ + fh], [R, zJ + fh + w], [R, zKd], ...dish(R, out), ...dish(Ri + L, steel).reverse(), [Ri + L, zKd], [Ri + L, zJ + e]];
  const body = turned(k, profile, SEG), lining = turned(k, [[Ri + L, zJ + e], [Ri + L, zKd], ...dish(Ri + L, steel), ...dish(Ri, inn).reverse(), [Ri, zKd], [Ri, zJ + e]], SEG / 2);   // smooth-shaded inside: half the points round
  const [bd] = c.arr("dome.boss") as Vec2, bossM = turned(k, [[hole, out(bd / 2) - e], [bd / 2, out(bd / 2) - e], [bd / 2, boss - e], [bd / 2 - e, boss], [hole, boss]], SEG / 2);
  // the slotted ears on the ring that the swing bolts' nuts bear on
  const one = ear(c, k), ears = boltAngles(c).map((a) => k.rotate(one, [0, 0, 1], a)), turn = inlet(c);
  // three lifting lugs, each a plate standing on the dome with its hole above
  const [lt, lw, lh, ld] = c.arr("lugs.plate") as number[], rl = c.p("lugs.place"), r0 = rl - lw! / 2, r1 = rl + lw! / 2, zc = out(rl) + lh!;
  const foot = Array.from({ length: 9 }, (_, i): Vec2 => { const r = r0 + ((r1 - r0) * i) / 8; return [r, out(r) - e]; });
  const crown = Array.from({ length: 13 }, (_, i): Vec2 => { const a = (i / 12) * Math.PI; return [rl + (lw! / 2) * Math.cos(a), zc + (lw! / 2) * Math.sin(a)]; });
  const lug = k.translate(k.rotate(eyePlate(k, [...foot, ...crown], [rl, zc], ld! / 2, lt!, 20, e), [1, 0, 0], Math.PI / 2), [0, lt! / 2, 0]);
  const lugs = Array.from({ length: c.p("lugs.count") }, (_, i) => k.rotate(lug, [0, 0, 1], turn + c.p("lugs.first") + (i / c.p("lugs.count")) * TAU));
  // four blocks inside the edge that the ring's studs go into
  const [bh, bw, bdp] = c.arr("dome.blocks") as Vec3, rb = c.arr("ring_bolts.size")[1]!, stud = c.arr("ring_bolts.size")[0]! / 2 + c.p("dome.gap") / 2;
  const inner = eyePlate(k, [[Ri - bdp, -bw / 2], [Ri + e, -bw / 2], [Ri + e, bw / 2], [Ri - bdp, bw / 2]], [rb, 0], stud, bh, 16, e / 2);
  const ringBlocks = Array.from({ length: c.p("count.ring_lugs") }, (_, i) => k.rotate(k.translate(inner, [0, 0, zJ]), [0, 0, 1], turn + c.p("ring_bolts.start") + (i / c.p("count.ring_lugs")) * TAU));
  // the plate under the dome, on its webs
  const [pd, pt, pz] = c.arr("plate.size") as Vec3, [wt, w0] = c.arr("plate.webs") as Vec2, pr = pd / 2;
  const plate = turned(k, rounded([[hole, pz], [pr, pz, e], [pr, pz + pt, e], [hole, pz + pt]]), SEG);
  const webLine: Vec2[] = [[w0, pz + pt - e], [pr - wt, pz + pt - e], ...Array.from({ length: 7 }, (_, i): Vec2 => { const r = pr - wt - ((pr - wt - w0) * i) / 6; return [r, inn(r) + e]; })];
  const webs = Array.from({ length: c.p("count.webs") }, (_, i) => k.rotate(web(webLine, wt), [0, 0, 1], turn + (i / c.p("count.webs") + 1 / 12) * TAU));
  // the stool that carries the gear: a round wall with windows to the seal and the shaft's flats, and its top plate
  const [sd, , sw] = c.arr("stool.size") as Vec3, [tt, th] = c.arr("stool.top") as Vec2, [ww, wh] = c.arr("stool.windows") as Vec2, sr = sd / 2, z0 = out(sr) - e, z1 = stool - tt;
  const win = Array.from({ length: c.p("count.windows") }, (_, i): [number, number, number, number] => [turn - Math.PI / 2 + (i / c.p("count.windows")) * TAU, Math.asin(ww / 2 / sr), z1 - e * 3 - wh, z1 - e * 3]);
  const wall = casing(SEG * 2 / 3, 1, [[sr - sw, z0], [sr - sw, z1]], [[sr, z0], [sr, z1]], win);
  const top = turned(k, rounded([[th / 2, z1], [sr, z1], [sr, stool, e], [th / 2, stool, e / 2]]), SEG * 2 / 3);
  // the half coupling the vent valve sits on
  const [vr, vd, vh] = c.arr("small.vent") as Vec3, va = turn + c.p("small.vent_angle"), coupling = k.translate(k.cylinder(vd * c.arr("small.valve_shape")[0]! / 2, vh + e, { segments: 20, bevel: e / 2 }), polar(vr, va, out(vr) - e));
  const zs = zKd - c.arr("shell.seam")[0]!, welds = seams(c, k, zs, zJ + fh + w, zs);
  return { steel: [body, welds, bossM, ...ears, ...lugs, wall, top, coupling], lining, inside: [plate, ...webs, ...ringBlocks] };
}

/** The drive: right-angled gear on the stool, motor lying towards the outlet, terminal box with its gland; the gear's hollow output
 *  reaches down over the shaft, a pin through both. */
function drive(c: Ctx) {
  const k = c.kit, { stool } = tops(c), [fl, fw, fh, hl, hw, hh] = c.arr("drive.gear") as number[], [md, ml, my, mz] = c.arr("drive.motor") as number[], [fd, ft] = c.arr("drive.flange") as Vec2;
  const [rh, rt, corner] = c.arr("drive.ribs") as Vec3, [td, tw] = c.arr("drive.terminal") as Vec2, [gd, gh, gn] = c.arr("drive.gland") as Vec3, [ud, ul, pin] = c.arr("drive.hub") as Vec3, e = c.p("shell.edge");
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
  const gland = k.merge(k.translate(hex(k, gn, gh / 2), [xb, my!, top]), k.translate(k.cylinder(gd / 2 - e, gh, { segments: 16, bevel: e }), [xb, my!, top]));
  return { gear, motor: [...motor, box], gland };
}

/** The shaft seal: a bronze housing on the boss, the shaft through it. */
function seal(c: Ctx): Mesh {
  const k = c.kit, { boss, hole } = tops(c), [sd, sh, fd, ft] = c.arr("seal.size") as number[], e = c.p("shell.edge");
  return turned(k, rounded([[hole, boss], [fd! / 2, boss, e / 2], [fd! / 2, boss + ft!, e / 2], [sd! / 2, boss + ft!, e], [sd! / 2, boss + sh!, e], [hole, boss + sh!, e / 2]]), SEG / 2);
}

/** The arm. Its shaft: hollow below, about as wide inside as the rinsing pipe, its lower end in the bearing housing of the body's cup; a
 *  shoulder, then solid with flats up into the gear. The suction channel as high as the screen and a few millimetres off its wires, the
 *  slot along its face; two ducts from it into the shaft's bore. All in the plane of arm.angle, in plates that touch. */
function arm(c: Ctx): Mesh[] {
  const k = c.kit, { stool } = tops(c), [sD, s0] = c.arr("shaft.size") as Vec2, sr = sD / 2, [hD, hd] = c.arr("shaft.hollow") as Vec2, ho = hD / 2, e = c.p("shell.edge");
  const [ex, ez0, ez1] = c.arr("arm.edge") as Vec3, [cw, cd, slot] = c.arr("arm.channel") as Vec3, p = c.p("arm.plate"), [d0, d1, dh] = c.arr("arm.ducts") as Vec3, az = inlet(c) + c.p("arm.angle");
  const [fa, fz, fl] = c.arr("shaft.flats") as Vec3, zTop = stool - c.arr("drive.hub")[1]! + c.p("shaft.reach"), zh = d1 + dh / 2 + p * 2;
  // the hollow part, open where the ducts come in; the shoulder that closes it; the solid part with its flats
  const win = (z: number): Window => [az, Math.asin((cw / 2 - p) / ho), z - dh / 2 + p, z + dh / 2 - p];
  const hollow = casing(48, 1, [[hd / 2, s0], [hd / 2, zh]], [[ho, s0], [ho, zh]], [win(d0), win(d1)]);
  const shoulder = k.translate(k.cylinder(ho, ho - sr, { segments: 48, radiusTop: sr }), [0, 0, zh]), rod = k.translate(k.cylinder(sr, fz - zh - (ho - sr), { segments: 32 }), [0, 0, zh + ho - sr]);
  const cut = Math.asin(fa / 2 / sr), flat: Vec2[] = [-1, 1].flatMap((s) => Array.from({ length: 9 }, (_, i): Vec2 => { const a = (s < 0 ? 0 : Math.PI) - cut + (2 * cut * i) / 8; return [sr * Math.cos(a), sr * Math.sin(a)]; }));
  const flats = k.translate(k.extrude(flat, fl, { bevel: e / 2 }), [0, 0, fz]), end = k.translate(k.cylinder(sr, zTop - fz - fl, { segments: 32, bevel: e }), [0, 0, fz + fl]);
  // the channel in its own frame (x out along the arm, y across): two sides, the lips either side of the slot, the ends, and the back
  // in three pieces round the ducts' mouths
  const H = ez1 - ez0, x0 = ex - cd, lip = cw / 2 - p - slot / 2, at = (m: Mesh, x: number, y: number, z: number) => k.translate(m, [x, y, z]);
  const plates = [
    ...[-1, 1].map((s) => at(k.box(cd, p, H, { bevel: e / 3 }), ex - cd / 2, s * (cw / 2 - p / 2), ez0)),
    ...[-1, 1].map((s) => at(k.box(p, lip, H - 2 * p, { bevel: e / 3 }), ex - p / 2, s * (slot / 2 + lip / 2), ez0 + p)),
    ...[ez0, ez1 - p].map((z) => at(k.box(cd, cw - 2 * p, p), ex - cd / 2, 0, z)),
    ...([[ez0 + p, d0 - dh / 2], [d0 + dh / 2, d1 - dh / 2], [d1 + dh / 2, ez1 - p]] as const).map(([z0, z1]) => at(k.box(p, cw - 2 * p, z1 - z0), x0 + p / 2, 0, z0)),
  ];
  // a duct: a box section from the shaft's skin out through the back of the channel
  const r0 = Math.sqrt(ho * ho - (cw / 2) * (cw / 2)), duct = (z: number) => lattice(4, 1, (i, j, side) => {
    const a = side ? cw / 2 : cw / 2 - p, b = side ? dh / 2 : dh / 2 - p, [t, h] = ([[a, -b], [a, b], [-a, b], [-a, -b]] as Vec2[])[i]!; return [j ? x0 + p : r0, t, z + h];
  }, { wrap: true });
  const channel = k.rotate(k.merge(...plates, duct(d0), duct(d1)), [0, 0, 1], az);
  return [hollow, shoulder, rod, flats, end, channel];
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
  const lugs = Array.from({ length: c.p("count.ring_lugs") }, (_, i) => k.rotate(k.translate(lug, [0, 0, z0!]), [0, 0, 1], inlet(c) + c.p("ring_bolts.start") + (i / c.p("count.ring_lugs")) * TAU));
  const sw = c.p("ring.spokes"), hr = hd / 2, spoke = k.translate(k.box(rin - hr + e * 4, sw, t!, { bevel: e }), [(rin + hr) / 2, 0, z0!]);
  const spokes = Array.from({ length: c.p("count.spokes") }, (_, i) => k.rotate(spoke, [0, 0, 1], inlet(c) + (i / c.p("count.spokes") + 1 / 6) * TAU));
  const zb = z0!, hub = turned(k, rounded([[hb / 2, zb, e / 2], [hr, zb, e], [hr, zb + hh, e], [hb / 2, zb + hh, e / 2]]), SEG / 2);
  return [rim, ...lugs, ...spokes, hub];
}

/** The ring's four studs and their locking nuts under the lugs. */
function ringBolts(c: Ctx): Mesh {
  const k = c.kit, [d, rb, flats, thread, nh] = c.arr("ring_bolts.size") as number[], z0 = c.arr("ring.size")[3]!, [bh] = c.arr("dome.blocks") as Vec3, zJ = c.p("stack.joint"), e = c.p("shell.edge");
  const zn = z0 - nh!, one = k.merge(k.translate(hex(k, flats!, nh!), [rb!, 0, zn]), k.translate(k.cylinder(d! / 2, zJ + bh - e - (zn - thread!), { segments: 16, bevel: d! / 10 }), [rb!, 0, zn - thread!]));
  return k.merge(Array.from({ length: c.p("count.ring_lugs") }, (_, i) => k.rotate(one, [0, 0, 1], inlet(c) + c.p("ring_bolts.start") + (i / c.p("count.ring_lugs")) * TAU)));
}

export const components: GroupModule["components"] = {
  C_dome(c) { const d = dome(c); return [c.kit.part("paint_body", d.steel), c.kit.part("lining", d.lining), c.kit.part("coating", d.inside)]; },
  C_vent_valve(c) {
    // the vent pipe from its coupling at the top up, out over the dome and down its side, between two swing bolts, to the valve
    const k = c.kit, [vr, vd, vh] = c.arr("small.vent") as Vec3, [vw, rp, zv] = c.arr("small.vent_pipe") as Vec3, va = inlet(c) + c.p("small.vent_angle"), { zKd } = shell(c), z0 = dished(c, zKd, 1)(vr) + vh, L = c.arr("small.valve")[0]! * vd;
    const run = z0 + vd + vd / 2, line = pipe(k, bends([polar(vr, va, z0), polar(vr, va, run), polar(rp, va, run), polar(rp, va, zv + L / 2)], vd), vd / 2, vd / 2 - vw, 16);
    const v = ballValve(c, k, polar(rp, va, zv), [0, 0, -1], [-Math.sin(va), Math.cos(va), 0], vd);
    return [k.part("paint_body", line), k.part("dark_fitting", v.body, v.handle)];
  },
  C_drive(c) { const d = drive(c), turn = (m: Mesh[]) => m.map((x) => c.kit.rotate(x, [0, 0, 1], inlet(c))); return [c.kit.part("gear_cast", turn(d.gear)), c.kit.part("paint_motor", turn(d.motor)), c.kit.part("dark_fitting", turn([d.gland].flat()))]; },
  C_shaft_seal: (c) => c.kit.part("bronze", seal(c)),
  C_backwash_arm: (c) => c.kit.part("machined", arm(c)),
  C_screen(c) { const s = screen(c); return [c.kit.part("screen_wire", s.wire), c.kit.part("stainless", s.steel)]; },
  C_support_ring: (c) => c.kit.part("paint_ring", supportRing(c)),
  C_ring_bolts: (c) => c.kit.part("bolt_steel", ringBolts(c)),
  C_arm_bush(c) {
    const [od, id, h] = c.arr("bush.size") as Vec3;
    return c.kit.part("plastic", c.kit.translate(c.kit.tube(od / 2, id / 2, h, { segments: 32, bevel: c.p("shell.edge") / 3 }), [0, 0, c.arr("ring.size")[3]!]));
  },
};
