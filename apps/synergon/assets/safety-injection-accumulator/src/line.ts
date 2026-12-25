// The line from the tank to the loop: pipe, isolation valve (an outline of its inside: wedge and seats), the check valve that is opened, the same again at the loop, and
// the water in it. Every valve is drawn about its own axis on the pipe. Sizes are in params/line.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Part } from "../../../generator/kit.ts";
import { type Vec2, type Vec3, mul } from "../../../generator/math.ts";
import { type Corner, TAU, aim, bends, bolts, hex, pipe, pierced, polar, ringOf } from "../../../generator/skin.ts";
import { type Field, behind, block, both, cut, join, rod, solidOf, spun, turnedBy, within } from "../../../generator/field.ts";
import { gland, weldBead } from "../../../generator/machine-dress.ts";
import { handWheel } from "../../../generator/valve-dress.ts";
import { saddle, weldEnd } from "../../../generator/vessel-dress.ts";
import { HAND, SMALL, X, Z, along, flanged, half, lathe, studHoles, studs } from "./lib/shapes.ts";

type Four = [number, number, number, number]; type Five = [number, number, number, number, number]; type Six = [number, number, number, number, number, number];
const look = (c: Ctx) => { const [cell, fine] = c.arr("block.fine") as Vec2, [e, soft, fillet] = c.arr("block.edge") as Vec3; return { cell, fine, e, soft, fillet, gap: c.p("line.gap") }; };
/** The direction in which a seat of the isolation valve looks away from the wedge. */
const lean = (c: Ctx): Vec3 => { const a = c.p("block.lean"); return [Math.cos(a), 0, -Math.sin(a)]; };
/** A body drawn about z laid along x. */
const laid = (f: Field) => turnedBy(f, 1, Math.PI / 2);

function checkBody(c: Ctx): Part[] {
  const k = c.kit, { cell, fine, e, soft, fillet, gap } = look(c), L = c.p("check.length") / 2, [od, id] = c.arr("line.pipe") as Vec2, [run, a, b, nd, dx] = c.arr("check.body") as Five, [fd, f0, f1] = c.arr("check.flange") as Vec3, [rx, rz, far] = c.arr("check.room") as Vec3, [si, so, s0, s1] = c.arr("check.seat") as Four, [px, pz, pr] = c.arr("check.pin") as Vec3, [sw, sy] = c.arr("check.slot") as Vec2;
  const tube = laid(spun([[0, -L], [od / 2, -L], [od / 2, -a - soft * 2], [run / 2, -a + soft * 2], [run / 2, b - soft * 2], [od / 2, b + soft * 2], [od / 2, L], [0, L]])), outside = join(fillet, tube, rod([dx, 0, 0], [dx, 0, (f0 + f1) / 2], nd / 2), rod([dx, 0, f0], [dx, 0, f1], fd / 2, e));
  const holes = studHoles(c.arr("check.studs"), c.p("check.stud_count"), f0 - soft, f1 * 2, e / 2), shifted: Field = (x, y, z) => holes(x - dx, y, z);
  const f = cut(outside, 0, rod([-L * 2, 0, 0], [L * 2, 0, 0], id / 2), rod([s0, 0, 0], [far, 0, 0], rx / 2, e), rod([s0, 0, 0], [s1, 0, 0], so / 2 + gap), rod([dx, 0, 0], [dx, 0, f1 * 2], rz / 2), block([px - sw, -sy, pz - pr - gap], [px + sw, sy, f1 * 2]), shifted);
  return [k.part("cast_steel", solidOf(k, f, { min: [-L, -fd / 2, -run / 2], max: [L, fd / 2, f1], cell, fine, crease: 40 })), k.part("hard_facing", along(k, ringOf(k, si / 2, so / 2, gap, s1 - s0, HAND, e / 2), s0))];
}
/** Shut, and drawn about the pin it swings on, which goes through its arm and lifts out with it. A stud with a nut holds the flap to the foot of the arm. */
function flap(c: Ctx): Part[] {
  const k = c.kit, { gap, e } = look(c), [d, x0, x1] = c.arr("check.disc") as Vec3, [a0, a1, wide, r] = c.arr("check.arm") as Four, [px, pz, pr, long] = c.arr("check.pin") as Four, [rs, flats, high, foot, step] = c.arr("check.hold") as Five, af = a0 + foot, disc = along(k, k.cylinder(d / 2, x1 - x0, { segments: HAND, bevel: e }), x0), eye = Array.from({ length: SMALL }, (_, i): Vec2 => { const [x, z] = polar(pr + gap / 2, i / SMALL * TAU, 0); return [px + x, pz + z]; }), arm = k.translate(k.rotate(pierced(k, [[a0, -r], [af, -r], [af, step], [a1, step + a1 - af], [a1, pz + r], [a0, pz + r]], [eye], wide, e / 2), X, Math.PI / 2), [0, wide / 2, 0]);
  const stud = along(k, k.cylinder(rs, af - x1 + high + e * 2, { segments: SMALL, bevel: e / 2 }), x1 - e), nut = along(k, hex(k, flats, high), af), pin = aim(k, k.cylinder(pr, long * 2, { segments: SMALL }), [px, -long, pz], [0, 1, 0]), at = (m: Parameters<typeof k.translate>[0]) => k.translate(m, [-px, 0, -pz]);
  return [k.part("flap_steel", at(k.merge(disc, arm))), k.part("bright_steel", at(k.merge(pin, stud, nut)))];
}
const gasket = (c: Ctx) => { const k = c.kit, g = c.p("line.gap"), [gi, go, t] = c.arr("check.gasket") as Vec3, f1 = c.arr("check.flange")[2]!; return k.part("gasket", k.translate(ringOf(k, gi / 2, go / 2, f1 + g, f1 + t, HAND), [c.arr("check.body")[4]!, 0, 0])); };
/** Underside of the cover, on its gasket. */
const lid = (c: Ctx) => c.arr("check.flange")[2]! + c.arr("check.gasket")[2]! + c.p("line.gap");
function cover(c: Ctx): Part {
  const k = c.kit, { e } = look(c), [fd, , , t] = c.arr("check.flange") as Four, [ki, ko, low] = c.arr("check.keeper") as Vec3, z = lid(c), n = c.p("check.stud_count");
  const plate: Corner[] = [[0, z], [ki / 2, z], [ki / 2, low], [ko / 2, low], [ko / 2, z], [fd / 2, z, e], [fd / 2, z + t, e], [ki / 2, z + t], [0, z + t]];
  return k.part("cover_steel", k.translate(flanged(k, plate, c.arr("check.studs"), n, e / 2), [c.arr("check.body")[4]!, 0, 0]));
}
const nuts = (c: Ctx) => { const k = c.kit, { soft, gap } = look(c); return k.part("fastener", k.translate(studs(k, c.arr("check.studs"), c.p("check.stud_count"), c.arr("check.flange")[1]! - soft + gap * 2, lid(c) + c.arr("check.flange")[3]!, gap), [c.arr("check.body")[4]!, 0, 0])); };

export const components: GroupModule["components"] = {
  /** Four pieces: from the tank round the bend, and between the valves. */
  C_outlet_pipe(c) {
    const k = c.kit, { gap } = look(c), [od, id] = c.arr("line.pipe") as Vec2, below = c.p("line.below"), top = c.arr("shell.outlet")[1]! + below - gap, bend = c.p("line.bend"), b = c.p("block.at"), bl = c.p("block.length") / 2, [c1, c2] = c.arr("check.at") as Vec2, cl = c.p("check.length") / 2, end = c.p("loop.at") - c.arr("loop.pipe")[0]! / 2 - c.arr("loop.neck")[0]!;
    const straight = (from: number, to: number) => along(k, ringOf(k, id / 2, od / 2, gap, to - from - gap, HAND), from);
    // a weld at each end of a piece, beside the joint: on the pipe, not in its neighbour
    const [wide, proud] = c.arr("line.weld") as Vec2, bead = weldBead(k, od / 2, wide, proud, HAND), inset = wide / 2 + gap, joints = [b - bl - gap - inset, b + bl + inset + gap, c1 - cl - inset, c1 + cl + inset + gap, c2 - cl - inset, c2 + cl + inset + gap, end - gap - inset].map((x) => along(k, bead, x));
    const [at, long, thick] = c.arr("line.rest") as Vec3, rest = k.translate(k.rotate(saddle(k, { r: od / 2, half: c.p("line.rest_half"), wide: long, floor: -(c.p("ground.below") - below) + gap, thick, gap: gap / 2, seg: SMALL }), Z, Math.PI / 2), [at, 0, 0]);
    return [k.part("stainless", pipe(k, bends([[0, 0, top], [0, 0, 0], [b - bl - gap, 0, 0]], bend, SMALL), od / 2, id / 2, HAND), straight(b + bl, c1 - cl), straight(c1 + cl, c2 - cl), straight(c2 + cl, end - gap), k.translate(bead, [0, 0, top - inset]), ...joints), k.part("skirt_paint", rest)];
  },
  C_test_connections(c) {
    const k = c.kit, { gap, e } = look(c), [r, deep, cap, high] = c.arr("tests.size") as Four, od = c.arr("line.pipe")[0]! / 2, from = od;
    return (c.arr("tests.at") as number[]).flatMap((x) => [k.part("stainless", k.translate(k.cylinder(r, deep - from, { segments: SMALL }), [x, 0, -deep])), k.part("valve_paint", k.translate(k.cylinder(cap, high, { segments: SMALL, bevel: e }), [x, 0, -deep - high - gap]))]);
  },

  C_isolation_body(c) {
    const k = c.kit, { cell, fine, e, soft, fillet, gap } = look(c), L = c.p("block.length") / 2, [od, id] = c.arr("line.pipe") as Vec2, [run, a, b] = c.arr("block.run") as Vec3, [nd, ni, f0] = c.arr("block.neck") as Vec3, [fd, f1] = c.arr("block.flange") as Vec2, [px, py] = c.arr("block.pocket") as Vec2, [si, so, deep] = c.arr("block.seats") as Vec3, thick = c.arr("block.wedge")[1]!, n = lean(c);
    const tube = both(laid(spun([[0, -a], [run / 2, -a], [run / 2, a], [od / 2, b], [od / 2, L], [0, L]])), 0), outside = join(fillet, tube, rod([0, 0, 0], [0, 0, (f0 + f1) / 2], nd / 2), rod([0, 0, f0], [0, 0, f1], fd / 2, e)), pocket = join(0, rod([-px / 2, 0, 0], [px / 2, 0, 0], py / 2, e), block([-px / 2, -py / 2, 0], [px / 2, py / 2, f0], e), rod([0, 0, py], [0, 0, f1 * 2], ni / 2, soft));
    const seat = both(rod([0, 0, 0], mul(n, thick / 2 + deep + gap * 2), so / 2 + gap), 0), f = cut(outside, 0, rod([-L * 2, 0, 0], [L * 2, 0, 0], id / 2), pocket, seat, studHoles(c.arr("block.studs"), c.p("block.stud_count"), f0 - soft, f1 * 2, e / 2));
    const ring = aim(k, ringOf(k, si / 2, so / 2, gap, deep, HAND, e), mul(n, thick / 2), n);
    return [k.part("cast_steel", solidOf(k, f, { min: [-L, -fd / 2, -run / 2], max: [L, fd / 2, f1], cell, fine, crease: 40 })), k.part("hard_facing", ring, k.rotate(ring, Z, Math.PI))];
  },
  C_isolation_wedge(c) {
    const k = c.kit, { cell, fine, e, gap } = look(c), [d, thick, boss, top] = c.arr("block.wedge") as Four, [sd, high] = c.arr("block.stem") as Vec2, n = lean(c), r = d / 2, disc = within(e, rod([-r, 0, 0], [r, 0, 0], r), both(behind(mul(n, thick / 2), n), 0)), f = join(e, disc, block([-boss / 2, -boss / 2, 0], [boss / 2, boss / 2, top], e));
    return [k.part("hard_facing", solidOf(k, f, { min: [-thick, -r, -r], max: [thick, r, top], cell: cell / 2, fine: fine / 2, crease: 40 })), k.part("bright_steel", k.translate(k.cylinder(sd / 2, high - top - gap, { segments: SMALL * 2, bevel: e }), [0, 0, top + gap]))];
  },
  C_isolation_bonnet(c) {
    const k = c.kit, { cell, fine, e, soft, fillet, gap } = look(c), [fd, f1, f2] = c.arr("block.flange") as Vec3, [bd, b1] = c.arr("block.bonnet") as Vec2, [y0, y1, wide, z0, z1, across] = c.arr("block.yoke") as Six, hole = c.arr("block.stem")[0]! / 2 + e;
    const cast = flanged(k, [[hole, f1 + gap], [fd / 2, f1 + gap, e], [fd / 2, f2, e], [bd / 2, f2, soft], [bd / 2, b1, e], [hole, b1]], c.arr("block.studs"), c.p("block.stud_count"), e / 2);
    const yoke = cut(join(fillet, both(block([y0, -wide / 2, f2 + gap], [y1, wide / 2, z1 - fillet], e * 2), 0), rod([0, 0, z0], [0, 0, z1], across / 2, e)), 0, rod([0, 0, z0 - fillet], [0, 0, z1 * 2], c.arr("drive.cover")[0]! / 2));
    return [k.part("cast_steel", cast, solidOf(k, yoke, { min: [-y1, -across / 2, f2], max: [y1, across / 2, z1], cell, fine, crease: 40 })), k.part("fastener", studs(k, c.arr("block.studs"), c.p("block.stud_count"), c.arr("block.neck")[2]!, f2, gap, true))];
  },
  /** One closed outline: housing, motor, switch box and the tube over the stem. */
  C_isolation_actuator(c) {
    const k = c.kit, { cell, fine, e, soft, fillet, gap } = look(c), foot = c.arr("block.yoke") as Six, [hd, h0, h1] = c.arr("drive.house") as Vec3, [td, t1] = c.arr("drive.top") as Vec2, [cd, cz, bore] = c.arr("drive.cover") as Vec3, [md, mx, mz] = c.arr("drive.motor") as Vec3, [bw, by, b0, b1] = c.arr("drive.box") as Four;
    const house = cut(join(fillet, rod([0, 0, foot[4] + gap], [0, 0, h1], foot[5] / 2, e), rod([0, 0, h0], [0, 0, h1], hd / 2, soft), rod([0, 0, h0], [0, 0, t1], td / 2, soft), block([-bw / 2, 0, b0], [bw / 2, by, b1], soft), rod([0, 0, mz], [mx, 0, mz], md / 2, soft)), 0, rod([0, 0, 0], [0, 0, t1 * 2], bore / 2));
    const tube = lathe(k, [[0, cz - e * 2], [bore / 2, cz - e * 2], [bore / 2, t1 + gap], [cd / 2, t1 + gap], [cd / 2, cz, soft], [0, cz]], SMALL * 2);
    // the hand wheel on the side of the tank, the bolts of the cover on top, two glands at the back of the box
    const [r, bar, dish, hub, high, grip] = c.arr("drive.wheel") as Six, [rs, far] = c.arr("drive.shaft") as Vec2, hand = handWheel(k, { r, bar, dish, hub, high, bore: rs / 3, spokes: 4, grip }), left = (m: Parameters<typeof k.merge>[0], x: number) => aim(k, k.merge(m), [x, 0, mz], [-1, 0, 0]), boss = left(k.merge(k.cylinder(rs, far - hd / 2 + fillet, { segments: SMALL * 2, bevel: e }), k.cylinder(rs / 3, far - hd / 2 + fillet + high + e, { segments: SMALL })), -hd / 2 + fillet);
    const [pitch, flats, tall] = c.arr("drive.bolts") as Vec3, [across, long, apart] = c.arr("drive.gland") as Vec3, glands = [-1, 1].map((s) => aim(k, gland(k, across, long), [s * apart, by - gap, (b0 + b1) / 2], [0, 1, 0]));
    return [k.part("drive_paint", solidOf(k, house, { min: [-hd / 2, -hd / 2, foot[4]], max: [mx, by, t1], cell, fine, crease: 40 }), tube, boss, left(hand.body, -far - e)), k.part("fastener", left(hand.small, -far - e), k.translate(bolts(k, c.p("drive.bolt_count"), pitch, 0, flats, tall), [0, 0, h1 - gap]), ...glands)];
  },

  C_check_body: checkBody, C_check_disc: flap, C_check_gasket: gasket, C_check_cover: cover, C_check_studs: nuts,
  C_loop_check_valve(c) { return [...checkBody(c), gasket(c), cover(c), nuts(c)]; },
  C_loop_check_disc: flap,

  /** A pipe across the picture, with the neck where the line comes in. */
  C_cold_leg(c) {
    const k = c.kit, { cell, fine, fillet, gap } = look(c), [od, id, whole] = c.arr("loop.pipe") as Vec3, [out, r] = c.arr("loop.neck") as Vec2, [prep, land] = c.arr("loop.ends") as Vec2, long = whole - prep, x0 = -od / 2 - out, y = (r: number, l: number) => rod([0, -l, 0], [0, l, 0], r);
    // each end as a welder finds it, and the two saddles it rests on
    const end = weldEnd(k, { bore: id / 2, pipe: od / 2, long: prep, land, slope: c.p("loop.slope"), seg: HAND * 2 }), [far, wide, thick] = c.arr("loop.saddles") as Vec3, rest = saddle(k, { r: od / 2, half: c.p("line.rest_half"), wide, floor: -(c.p("ground.below") - c.p("line.below")) + gap, thick, gap, seg: SMALL });
    return [k.part("skirt_paint", ...[-far, far].map((q) => k.translate(rest, [0, q, 0]))), k.part("loop_steel", ...[-1, 1].map((s) => aim(k, end, [0, s * long, 0], [0, s, 0])), solidOf(k, cut(join(fillet, y(od / 2, long), rod([x0, 0, 0], [0, 0, 0], r)), 0, y(id / 2, long * 2), rod([-od, 0, 0], [0, 0, 0], c.arr("line.pipe")[1]! / 2)), { min: [x0, -long, -od / 2], max: [od / 2, long, od / 2], cell: cell * 2, fine, crease: 40 }))];
  },
  C_loop_water(c) { const k = c.kit, g = c.p("line.gap") * 4, [, id, long] = c.arr("loop.pipe") as Vec3, back = c.arr("water.inset")[1]!; return k.part("water_hot", k.translate(k.rotate(k.cylinder(id / 2 - g, long - back, { segments: HAND }), X, -Math.PI / 2), [c.p("loop.at"), back, 0])); },
  /** Behind the beads, in the pipe and through the isolation valve; the rooms of the check valves stay free for the flaps. */
  C_pipe_water(c) {
    const k = c.kit, r = c.arr("line.pipe")[1]! / 2 - c.arr("water.inset")[0]!, back = c.arr("beads.size")[2]!, [c1, c2] = c.arr("check.at") as Vec2, seat = c.arr("check.seat")[2]!, far = c.arr("check.room")[2]!, end = c.p("loop.at") - c.arr("loop.pipe")[1]! / 2, piece = (a: number, b: number) => half(k, [[[a, 0, 0], Z, r], [[b, 0, 0], Z, r]], back);
    return k.part("water_blue", piece(c.p("line.bend") + c.p("line.gap"), c1 + seat), piece(c1 + far, c2 + seat), piece(c2 + far, end));
  },
  C_beads(c) { const k = c.kit, [x, step] = c.arr("beads.at") as Vec2, [r, y] = c.arr("beads.size") as Vec2; return k.part("bead_white", ...Array.from({ length: c.p("beads.count") }, (_, i) => k.translate(k.sphere(r, { segments: SMALL / 2 }), [x + i * step, y, 0]))); },
};
