// The line round the relief valve, along x: the pipe from the pressurizer, the block valve with its actuator (drawn shut), the flanges and their bolts, the
// start of the tailpipe, and the two that listen and measure on it. Parts of the block valve are drawn about its stem, those behind the relief valve about its axis.
import type { GroupModule } from "../../../generator/assemble.ts";
import { type Vec2, type Vec3, mul } from "../../../generator/math.ts";
import { TAU, aim, bends, hex, pierced, pipe, ringOf } from "../../../generator/skin.ts";
import { boltedCover, handWheel, motorBody, motorInside, roundPlate, toothed, wormThread } from "../../../generator/valve-dress.ts";
import { type Field, behind, block, both, cut, join, rod, solidOf, spun, turnedBy, within } from "../../../generator/field.ts";
import { BIG, HAND, SMALL, X, Y, Z, along, boltHoles, circled, flanged, lathe, nut, through } from "./lib/shapes.ts";
import type { Ctx } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";

type Four = [number, number, number, number]; type Five = [number, number, number, number, number]; type Six = [number, number, number, number, number, number];
const look = (c: Ctx) => { const [cell, fine] = c.arr("block.fine") as Vec2, [e, soft, fillet] = c.arr("block.edge") as Vec3; return { cell, fine, e, soft, fillet, gap: c.p("relief.gap") }; };
/** Where the joints of the line lie: the face of the relief valve's inlet and of the flange before it (x), of its outlet and of the flange under it (z). */
const joints = (c: Ctx) => { const at = c.p("relief.at"), inlet = at - c.arr("relief_body.inlet")[1]!, outlet = c.arr("relief_body.outlet")[1]!; return { at, inlet, before: inlet - c.arr("line.gasket")[2]!, outlet, under: outlet - c.arr("tail.gasket")[2]! }; };
/** A closed skin turned inside out: a hollow in what lies round it. */
const inward = (m: Mesh): Mesh => ({ ...m, normals: m.normals.map((x) => -x), indices: m.indices.map((_, i, all) => all[i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i]!) });
/** The start of a sensor's cable, standing on z = 0: its gland, and the cable. */
const lead = (c: Ctx) => { const k = c.kit, [d, long, flats, high] = c.arr("sensors.cable") as Four; return { gland: hex(k, flats, high), cable: k.translate(k.cylinder(d / 2, long, { segments: SMALL, bevel: d / 8 }), [0, 0, high]) }; };
/** The direction in which a seat of the block valve looks away from the wedge. */
const lean = (c: Ctx): Vec3 => { const a = c.p("block.lean"); return [Math.cos(a), 0, -Math.sin(a)]; };

export const components: GroupModule["components"] = {
  C_inlet_pipe(c) {
    const k = c.kit, { cell, fine, gap } = look(c), e = c.p("line.edge"), from = c.p("line.from"), [od, id] = c.arr("line.pipe") as Vec2, [hub, hl] = c.arr("line.hub") as Vec2, [fd, ft] = c.arr("relief_body.inlet_flange") as Vec2, [gi, go, gt] = c.arr("line.gasket") as Vec3, { inlet, before } = joints(c);
    const ends = [-1, 1].map((s) => c.p("block.at") + s * (c.p("block.length") / 2 + gap)) as Vec2, [dx, dd, dz, cap, ch] = c.arr("line.drain") as Five, [half, hole] = c.arr("line.tee") as Vec2, { soft } = look(c), on = dx + half + gap, rest = before - on;
    const stub = along(k, ringOf(k, id / 2, od / 2, 0, ends[0] - from, BIG), from);
    const spool = along(k, flanged(k, [[id / 2, 0], [od / 2, 0], [od / 2, rest - ft - hl], [hub / 2, rest - ft], [fd / 2, rest - ft, e], [fd / 2, rest, e], [id / 2, rest]], c.arr("line.bolts"), c.p("line.bolt_count"), e / 2), on);
    // the piece with the drain is welded in: its stub is bored through into the pipe
    const drain = solidOf(k, cut(join(soft, rod([ends[1], 0, 0], [dx + half, 0, 0], od / 2), rod([dx, 0, dz], [dx, 0, 0], dd / 2)), 0, rod([from, 0, 0], [0, 0, 0], id / 2), rod([dx, 0, dz * 2], [dx, 0, 0], hole / 2)), { min: [ends[1], -od / 2, dz], max: [dx + half, od / 2, od / 2], cell, fine, crease: 40 });
    return [k.part("stainless", stub, spool, drain), k.part("fastener", k.translate(lathe(k, [[0, dz - gap - ch], [cap / 2, dz - gap - ch, e], [cap / 2, dz - gap, e], [0, dz - gap]], SMALL), [dx, 0, 0])), k.part("gasket", along(k, ringOf(k, gi / 2, go / 2, gap, gt - gap, BIG), inlet - gt))];
  },
  C_flange_bolts(c) {
    const k = c.kit, { gap } = look(c), n = c.p("line.bolt_count"), { at, inlet, before, outlet, under } = joints(c), ft = c.arr("relief_body.inlet_flange")[1]!, gt = c.arr("relief_body.outlet_flange")[1]!;
    return k.part("fastener", along(k, through(k, c.arr("line.bolts"), n, 0, inlet - before + ft * 2, gap), before - ft), k.translate(through(k, c.arr("tail.bolts"), n, under - gt, outlet + gt, gap), [at, 0, 0]));
  },

  C_tailpipe(c) {
    const k = c.kit, { gap } = look(c), e = c.p("line.edge"), [od, id] = c.arr("tail.pipe") as Vec2, [low, bend] = c.arr("tail.path") as Vec2, [hub, hl] = c.arr("tail.hub") as Vec2, [fd, ft] = c.arr("relief_body.outlet_flange") as Vec2, [gi, go, gt] = c.arr("tail.gasket") as Vec3, { at, under, outlet } = joints(c), start = under - ft - hl;
    const flange = flanged(k, [[id / 2, start], [od / 2, start], [hub / 2, start + hl], [fd / 2, start + hl, e], [fd / 2, under, e], [id / 2, under]], c.arr("tail.bolts"), c.p("line.bolt_count"), e / 2);
    const run = pipe(k, bends([[at, 0, start], [at, 0, low], [c.p("line.from") + c.p("line.length"), 0, low]], bend, SMALL / 2), od / 2, id / 2, HAND);
    // in its wall, behind the cut, a hollow in which the arrows wait
    const [x0, step] = c.arr("arrows.at") as Vec2, [long, high, thick] = c.arr("arrows.size") as Vec3, room = e, last = x0 + (c.p("arrows.count") - 1) * step + long, hollow = inward(k.translate(k.box(last - x0 + room, thick + room / 2, high + room / 2), [(x0 + last) / 2, c.p("arrows.wall"), low - (high + room / 2) / 2]));
    return [k.part("stainless", k.translate(flange, [at, 0, 0]), run, hollow), k.part("gasket", k.translate(ringOf(k, gi / 2, go / 2, outlet - gt + gap, outlet - gap, BIG), [at, 0, 0]))];
  },
  C_acoustic_sensor(c) {
    const k = c.kit, { e, gap } = look(c), r = c.arr("tail.pipe")[0]! / 2 + gap, [wide, thick] = c.arr("sensors.clamp") as Vec2, [z, d, long] = c.arr("sensors.noise") as Vec3, { at } = joints(c);
    const band = ringOf(k, r, r + thick, -wide / 2, wide / 2, HAND), body = aim(k, k.cylinder(d / 2, long, { segments: SMALL, bevel: e }), [-r - thick, 0, 0], mul(X, -1));
    const { gland, cable } = lead(c), end = (m: Mesh) => aim(k, m, [at - r - thick - long, 0, z], mul(X, -1));
    return [k.part("bright_steel", k.translate(band, [at, 0, z])), k.part("sensor", k.translate(body, [at, 0, z])), k.part("fastener", end(gland)), k.part("gasket", end(cable))];
  },
  C_thermocouple(c) {
    const k = c.kit, { e, gap } = look(c), r = c.arr("tail.pipe")[0]! / 2 + gap, [wide, thick] = c.arr("sensors.clamp") as Vec2, [x, d, long, head, hh] = c.arr("sensors.heat") as Five, z = c.arr("tail.path")[0]!, on = z + r + thick;
    const band = k.translate(along(k, ringOf(k, r, r + thick, -wide / 2, wide / 2, HAND), 0), [x, 0, z]);
    const { gland, cable } = lead(c), top = (m: Mesh) => k.translate(m, [x, 0, on + long + hh]);
    return [k.part("bright_steel", band, k.translate(k.cylinder(d / 2, long, { segments: SMALL }), [x, 0, on])), k.part("sensor", k.translate(k.cylinder(head / 2, hh, { segments: SMALL, bevel: e }), [x, 0, on + long])), k.part("fastener", top(gland)), k.part("gasket", top(cable))];
  },
  C_steam(c) {
    // flat arrows, drawn inside the wall of the pipe behind the cut: nobody sees them there, and the run moves them into the middle while steam flows
    const k = c.kit, [x0, step] = c.arr("arrows.at") as Vec2, [long, high, thick] = c.arr("arrows.size") as Vec3, y = c.p("arrows.wall"), z = c.arr("tail.path")[0]!, one = k.rotate(k.extrude([[0, -high / 2], [long, 0], [0, high / 2]], thick), X, Math.PI / 2);
    return k.part("steam", ...Array.from({ length: c.p("arrows.count") }, (_, i) => k.translate(one, [x0 + i * step, y + thick / 2, z])));
  },

  C_block_body(c) {
    const k = c.kit, { cell, fine, e, soft, fillet, gap } = look(c), half = c.p("block.length") / 2, [od, id] = c.arr("line.pipe") as Vec2, [run, a, b] = c.arr("block.run") as Vec3, [nd, ni, f0] = c.arr("block.neck") as Vec3, [fd, f1] = c.arr("block.flange") as Vec2, [px, py] = c.arr("block.pocket") as Vec2, [si, so, deep] = c.arr("block.seats") as Vec3, thick = c.arr("block.wedge")[1]!, n = lean(c);
    const laid = (f: Field) => turnedBy(f, 1, Math.PI / 2), tube = both(laid(spun([[0, -a], [run / 2, -a], [run / 2, a], [od / 2, b], [od / 2, half], [0, half]])), 0);
    const outside = join(fillet, tube, rod([0, 0, 0], [0, 0, (f0 + f1) / 2], nd / 2), rod([0, 0, f0], [0, 0, f1], fd / 2, e)), pocket = join(0, rod([-px / 2, 0, 0], [px / 2, 0, 0], py / 2, e), block([-px / 2, -py / 2, 0], [px / 2, py / 2, f0], e), rod([0, 0, py], [0, 0, f1 * 2], ni / 2, soft));
    const seat = both(rod([0, 0, 0], mul(n, thick / 2 + deep + gap * 2), so / 2 + gap), 0), holes = boltHoles(c.arr("block.studs"), c.p("block.stud_count"), f0 - soft, f1 * 2, e / 2);
    const f = cut(outside, 0, rod([-half * 2, 0, 0], [half * 2, 0, 0], id / 2), pocket, seat, holes);
    const ring = aim(k, ringOf(k, si / 2, so / 2, gap, deep, BIG, e), mul(n, thick / 2), n);
    return [k.part("cast_steel", solidOf(k, f, { min: [-half, -fd / 2, -run / 2], max: [half, fd / 2, f1], cell, fine, crease: 40 })), k.part("hard_facing", ring, k.rotate(ring, Z, Math.PI))];
  },
  C_block_wedge(c) {
    const k = c.kit, { cell, fine, e, gap } = look(c), [d, thick, boss, top] = c.arr("block.wedge") as Four, [sd, high] = c.arr("block.stem") as Vec2, n = lean(c), r = d / 2;
    const disc = within(e, rod([-r, 0, 0], [r, 0, 0], r), both(behind(mul(n, thick / 2), n), 0)), f = join(e, disc, block([-boss / 2, -boss / 2, 0], [boss / 2, boss / 2, top], e));
    return [k.part("hard_facing", solidOf(k, f, { min: [-thick, -r, -r], max: [thick, r, top], cell: cell / 2, fine: fine / 2, crease: 40 })), k.part("bright_steel", k.translate(k.cylinder(sd / 2, high - top - gap, { segments: HAND, bevel: e }), [0, 0, top + gap]))];
  },
  C_block_bonnet(c) {
    const k = c.kit, { cell, fine, e, soft, fillet, gap } = look(c), [fd, f1, f2] = c.arr("block.flange") as Vec3, [bd, b1] = c.arr("block.bonnet") as Vec2, [y0, y1, wide, z0, z1, across] = c.arr("block.yoke") as Six, hole = c.arr("block.stem")[0]! / 2 + e, [bw, r0, r1, between] = c.arr("block.packing") as Four, n = c.p("block.packing_count"), h = (r1 - r0) / n, [gd, g0, g1] = c.arr("block.gland") as Vec3, studs = c.arr("block.gland_studs") as Four, m = c.p("block.gland_stud_count"), [bf, bh, bc] = c.arr("block.foot_bolts") as Vec3, nb = c.p("block.foot_bolt_count");
    const cast = flanged(k, [[hole, f1 + gap], [fd / 2, f1 + gap, e], [fd / 2, f2, e], [bd / 2, f2, soft], [bd / 2, b1, e], [bw / 2, b1], [bw / 2, r0 - gap], [hole, r0 - gap]], c.arr("block.studs"), c.p("block.stud_count"), e / 2);
    // each arm stands on a foot with two bolts, between two nuts of the bonnet
    const [u0, u1, uw, uh] = c.arr("block.yoke_feet") as Four, [uf, un, ux, uy] = c.arr("block.yoke_bolts") as Four, held = [-ux, ux].flatMap((x) => [-uy, uy].map((y) => k.translate(hex(k, uf, un), [x, y, f2 + uh + gap * 2])));
    const yoke = cut(join(soft, join(fillet, both(block([y0, -wide / 2, f2 + gap], [y1, wide / 2, z1 - fillet], e * 2), 0), rod([0, 0, z0], [0, 0, z1], across / 2)), both(block([u0, -uw, f2 + gap], [u1, uw, f2 + gap + uh], e), 0)), 0, rod([0, 0, z0 - fillet], [0, 0, z1 * 2], c.arr("drive.cover")[0]! / 2));
    // the packing round the stem, pressed by a gland on two studs; and the heads of the bolts that hold the actuator from below
    const rings = Array.from({ length: n }, (_, i) => ringOf(k, hole, bw / 2 - gap, r0 + i * h, r0 + (i + 1) * h - between, HAND)), [sd, circle, flats, nh] = studs, round = (r: number, x = 0, y = 0, sides = HAND) => Array.from({ length: sides }, (_, i): Vec2 => [x + r * Math.cos(i / sides * TAU), y + r * Math.sin(i / sides * TAU)]);
    const gland = [k.translate(pierced(k, round(gd / 2), [round(hole), ...Array.from({ length: m }, (_, i) => { const a = Math.PI / 2 + i / m * TAU; return round(sd / 2 + gap * 2, circle / 2 * Math.cos(a), circle / 2 * Math.sin(a), SMALL); })], g1 - g0, e), [0, 0, g0]), ringOf(k, hole, bw / 2 - gap, r1, g0 + e, HAND)];
    const stud = k.merge(k.translate(k.cylinder(sd / 2, g1 + nh * 3 / 2 - b1, { segments: SMALL, bevel: e / 2 }), [0, 0, b1]), k.translate(nut(k, flats, nh, sd / 2 + gap), [0, 0, g1 + gap]));
    return [k.part("cast_steel", cast, solidOf(k, yoke, { min: [-across / 2, -across / 2, f2], max: [across / 2, across / 2, z1], cell, fine, crease: 40 })), k.part("gasket", ...rings), k.part("bright_steel", ...gland),
      k.part("fastener", ...held, through(k, c.arr("block.studs"), c.p("block.stud_count"), c.arr("block.neck")[2]!, f2, gap), circled(k, stud, m, circle / 2, Math.PI / 2), circled(k, k.translate(hex(k, bf, bh), [0, 0, z0 - bh]), nb, bc / 2, Math.PI / nb))];
  },
  /** Housing with the switch box and the tube over the stem, motor, hand wheel and the lever that puts it in gear. Inside, the way of the push: motor, a pair of
   *  wheels, the worm behind the stem, the worm wheel on the sleeve that lifts the stem. The switches and the coupling of the hand wheel are left out. */
  C_block_actuator(c) {
    const k = c.kit, { cell, fine, e, soft, fillet, gap } = look(c), foot = c.arr("block.yoke") as Six, [hd, h0, h1] = c.arr("drive.house") as Vec3, [td, t1] = c.arr("drive.top") as Vec2, [cd, cz, bore] = c.arr("drive.cover") as Vec3, [md, mx, mz] = c.arr("drive.motor") as Vec3, [bw, by, b0, b1] = c.arr("drive.box") as Four, from = c.p("drive.flange"), [shaft, wx, bossd, boss] = c.arr("drive.wheel_shaft") as Four;
    const [room, r0, r1, top, r2, r3] = c.arr("drive.room") as Six, [caseY, caseH, g0, g1] = c.arr("drive.gear_case") as Four, [by0, bwall] = c.arr("drive.box_room") as Vec2, [so, s0, s1, collar] = c.arr("drive.sleeve") as Four, play = c.p("drive.play"), [sr, wr] = c.arr("drive.shafts") as Vec2;
    const [wheelR, wormR, up, down] = c.arr("drive.worm_teeth") as Four, [ww, wl, w0, w1] = c.arr("drive.worm") as Four, [pr, gr, gu, gd] = c.arr("drive.pair_teeth") as Four, [nw, np, ng] = c.arr("drive.teeth_count") as Vec3, far = wheelR + wormR, tight = e / 4;
    const inside = [rod([0, 0, r0], [0, 0, r1], room / 2, soft), rod([0, 0, r2], [0, 0, r3], top / 2, soft), rod([0, 0, s0 - gap], [0, 0, s1 + gap], so / 2 + gap), block([-bw / 2 + bwall, by0, b0 + bwall], [bw / 2 - bwall, by - bwall, b1 - bwall], soft),
      rod([w0 + play, far, mz], [w1 - play, far, mz], wormR + up + play), rod([g0, far, mz], [w1, far, mz], wr / 2 + gap), rod([g0, 0, mz], [g1, 0, mz], pr + gu + play), rod([g0, far, mz], [g1, far, mz], gr + gu + play), rod([-from * 2, 0, mz], [g0, 0, mz], sr / 2 + e), rod([0, 0, mz], [boss * 2, 0, mz], shaft / 2 + gap)];
    const house = cut(join(fillet, block([-from, 0, mz - caseH], [-bw / 2, caseY, mz + caseH], soft), rod([0, 0, foot[4] + gap], [0, 0, h1], foot[5] / 2), rod([0, 0, h0], [0, 0, h1], hd / 2, soft), rod([0, 0, h0], [0, 0, t1], td / 2, soft), block([-bw / 2, 0, b0], [bw / 2, by, b1], soft), rod([-from, 0, mz], [0, 0, mz], md / 2, soft), rod([0, 0, mz], [boss, 0, mz], bossd / 2, soft)), 0, rod([0, 0, 0], [0, 0, t1 * 2], bore / 2), ...inside);
    // what turns: the sleeve round the stem with the worm wheel on it, the worm on its shaft, and the pair of wheels between that and the motor
    const hole = c.arr("block.stem")[0]! / 2 + e, sleeve = lathe(k, [[hole, s0], [so / 2, s0, e], [so / 2, mz - ww / 2 - e * 4], [collar / 2, mz - ww / 2 - e * 4, e], [collar / 2, mz - ww / 2 - gap], [so / 2, mz - ww / 2 - gap], [so / 2, s1, e], [hole, s1]], HAND);
    const lying = (m: Mesh, x: number, y: number) => k.translate(k.rotate(m, Y, Math.PI / 2), [x, y, mz]), low = g0 + play / 2, broad = g1 - g0 - play, lead = TAU * wheelR / nw, right90 = Math.PI / 2;
    const wormWheel = k.translate(toothed(k, { r: wheelR, up, down, play: tight * 2, teeth: nw, wide: ww, bore: so / 2 + gap, start: right90 + Math.PI / nw }), [0, 0, mz - ww / 2]);
    const turning = [lying(wormThread(k, { r: wormR, up, down, lead, long: wl, start: -right90 }), 0, far), lying(toothed(k, { r: pr, up: gu, down: gd, play: tight, teeth: np, wide: broad, bore: sr / 2 + gap, start: right90 + Math.PI / np }), low, 0), lying(toothed(k, { r: gr, up: gu, down: gd, play: tight, teeth: ng, wide: broad, bore: wr / 2 + gap, start: -right90 }), low, far)];
    const wormShaft = lying(k.cylinder(wr / 2, w1 - g0 - play, { segments: SMALL, bevel: e / 2 }), low, far);
    const cover = lathe(k, [[0, cz - e * 2], [bore / 2, cz - e * 2], [bore / 2, t1 + gap], [cd / 2, t1 + gap], [cd / 2, cz, soft], [0, cz]], HAND);
    const [mw, coreA, coreB, core, head] = c.arr("drive.motor_inside") as Five, [shield, rib, rt, mf] = c.arr("drive.motor_body") as Four, [nr, nm] = c.arr("drive.motor_count") as Vec2, motor = motorBody(k, { d: md, long: mx - from - gap, shield, high: rib, ribs: nr, rib: rt, rods: nm, flats: mf, inside: { wall: mw, hole: sr / 2 + e } }), left = (m: Mesh) => aim(k, m, [-from - gap, 0, mz], mul(X, -1)), pack = motorInside(k, { shell: md / 2 - rib - mw, bore: core / 2, air: gap * 2, z0: coreA, z1: coreB, head, shaft: sr / 2, s0: -(from + low), s1: mx - from - mw * 2 });
    const [wd, rim, dish, hub, hl] = c.arr("drive.wheel") as Five, [grip, nf, nh] = c.arr("drive.wheel_grip") as Vec3, wheel = handWheel(k, { r: wd / 2, bar: rim, dish, hub: hub / 2, high: hl, bore: shaft / 2 + gap, spokes: c.p("drive.wheel_count"), grip }), right = (m: Mesh, x = wx) => aim(k, m, [x, 0, mz], X);
    const [lh, lw, lr, lt, lc, lf, ly] = c.arr("drive.lid") as number[] as [number, number, number, number, number, number, number], [na, nc] = c.arr("drive.lid_count") as Vec2, lid = boltedCover(k, { wide: lh, deep: lw, rim: lr, high: lt, corner: lc, flats: lf, along: na, across: nc }), side = (m: Mesh) => aim(k, m, [bw / 2 + gap, ly, (b0 + b1) / 2], X);
    const [tf, th, tc] = c.arr("drive.top_bolts") as Vec3, nt = c.p("drive.top_bolt_count"), [ed, et, ef] = c.arr("drive.entry") as Vec3, back = (m: Mesh, y: number) => aim(k, m, [0, y, (b0 + b1) / 2], Y);
    const [vx, vz, v0, v1, vd] = c.arr("drive.lever") as Five, [ax, az, at, knob] = c.arr("drive.lever_arm") as Four, front: Vec3 = [0, -1, 0], y = v1 + at, [pw, ph, pt, pz] = c.arr("drive.plate") as Four, name = roundPlate(k, hd / 2 + gap, -TAU / 4, pw, ph, pt, 3);
    return [k.part("drive_paint", solidOf(k, house, { min: [-from, -hd / 2, foot[4]], max: [boss, by, t1], cell, fine, crease: 40 }), cover, side(lid.body)), k.part("motor_paint", left(motor.body)), k.part("wheel_paint", right(wheel.body)),
      k.part("lever_paint", aim(k, k.cylinder(vd / 2, v0 - v1, { segments: SMALL, bevel: e }), [vx, v0, vz], front), aim(k, k.cylinder(at / 2, Math.hypot(ax, az), { segments: SMALL }), [vx, y, vz], [ax, 0, az]), k.translate(k.sphere(knob / 2, { segments: SMALL }), [vx + ax, y, vz + az])),
      k.part("fastener", left(motor.small), right(wheel.small), right(k.cylinder(shaft / 2, wx + hl + gap - c.p("drive.wheel_reach"), { segments: SMALL, bevel: e }), c.p("drive.wheel_reach")), right(hex(k, nf, nh), wx + hl + gap), side(lid.small), circled(k, k.translate(hex(k, tf, th), [0, 0, h1]), nt, tc / 2), back(k.cylinder(ed / 2, et, { segments: HAND, bevel: et / 4 }), by), back(hex(k, ef, et), by + et)),
      k.part("stainless", k.translate(name.body, [0, 0, pz])), k.part("gasket", k.translate(name.small, [0, 0, pz])),
      k.part("bright_steel", sleeve, wormShaft, left(pack.shaft)), k.part("ring_steel", ...turning, left(pack.rotor)), k.part("brass", wormWheel), k.part("magnet_iron", left(pack.stator)), k.part("copper", left(pack.winding))];
  },
};
