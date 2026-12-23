// The line round the relief valve, along x: the pipe from the pressurizer, the block valve with its actuator (drawn shut), the flanges and their bolts, the
// start of the tailpipe, and the two that listen and measure on it. Parts of the block valve are drawn about its stem, those behind the relief valve about its axis.
import type { GroupModule } from "../../../generator/assemble.ts";
import { type Vec2, type Vec3, mul } from "../../../generator/math.ts";
import { aim, bends, pipe, ringOf } from "../../../generator/skin.ts";
import { type Field, behind, block, both, cut, join, rod, solidOf, spun, turnedBy, within } from "../../../generator/field.ts";
import { BIG, HAND, SMALL, X, Z, along, boltHoles, flanged, lathe, through } from "./lib/shapes.ts";
import type { Ctx } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";

type Four = [number, number, number, number]; type Five = [number, number, number, number, number]; type Six = [number, number, number, number, number, number];
const look = (c: Ctx) => { const [cell, fine] = c.arr("block.fine") as Vec2, [e, soft, fillet] = c.arr("block.edge") as Vec3; return { cell, fine, e, soft, fillet, gap: c.p("relief.gap") }; };
/** Where the joints of the line lie: the face of the relief valve's inlet and of the flange before it (x), of its outlet and of the flange under it (z). */
const joints = (c: Ctx) => { const at = c.p("relief.at"), inlet = at - c.arr("relief_body.inlet")[1]!, outlet = c.arr("relief_body.outlet")[1]!; return { at, inlet, before: inlet - c.arr("line.gasket")[2]!, outlet, under: outlet - c.arr("tail.gasket")[2]! }; };
/** A closed skin turned inside out: a hollow in what lies round it. */
const inward = (m: Mesh): Mesh => ({ ...m, normals: m.normals.map((x) => -x), indices: m.indices.map((_, i, all) => all[i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i]!) });
/** The direction in which a seat of the block valve looks away from the wedge. */
const lean = (c: Ctx): Vec3 => { const a = c.p("block.lean"); return [Math.cos(a), 0, -Math.sin(a)]; };

export const components: GroupModule["components"] = {
  C_inlet_pipe(c) {
    const k = c.kit, { cell, fine, gap } = look(c), e = c.p("line.edge"), from = c.p("line.from"), [od, id] = c.arr("line.pipe") as Vec2, [hub, hl] = c.arr("line.hub") as Vec2, [fd, ft] = c.arr("relief_body.inlet_flange") as Vec2, [gi, go, gt] = c.arr("line.gasket") as Vec3, { inlet, before } = joints(c);
    const ends = [-1, 1].map((s) => c.p("block.at") + s * (c.p("block.length") / 2 + gap)) as Vec2, long = before - ends[1], [dx, dd, dz, cap, ch] = c.arr("line.drain") as Five;
    const stub = along(k, ringOf(k, id / 2, od / 2, 0, ends[0] - from, BIG), from);
    const spool = along(k, flanged(k, [[id / 2, 0], [od / 2, 0], [od / 2, long - ft - hl], [hub / 2, long - ft], [fd / 2, long - ft, e], [fd / 2, long, e], [id / 2, long]], c.arr("line.bolts"), c.p("line.bolt_count"), e / 2), ends[1]);
    const drain = solidOf(k, cut(rod([dx, 0, dz], [dx, 0, 0], dd / 2), 0, rod([from, 0, 0], [0, 0, 0], od / 2 + gap)), { min: [dx - dd, -dd, dz], max: [dx + dd, dd, 0], cell: cell / 2, fine, crease: 40 });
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
    return [k.part("bright_steel", k.translate(band, [at, 0, z])), k.part("sensor", k.translate(body, [at, 0, z]))];
  },
  C_thermocouple(c) {
    const k = c.kit, { e, gap } = look(c), r = c.arr("tail.pipe")[0]! / 2 + gap, [wide, thick] = c.arr("sensors.clamp") as Vec2, [x, d, long, head, hh] = c.arr("sensors.heat") as Five, z = c.arr("tail.path")[0]!, on = z + r + thick;
    const band = k.translate(along(k, ringOf(k, r, r + thick, -wide / 2, wide / 2, HAND), 0), [x, 0, z]);
    return [k.part("bright_steel", band, k.translate(k.cylinder(d / 2, long, { segments: SMALL }), [x, 0, on])), k.part("sensor", k.translate(k.cylinder(head / 2, hh, { segments: SMALL, bevel: e }), [x, 0, on + long]))];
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
    const k = c.kit, { cell, fine, e, soft, fillet, gap } = look(c), [fd, f1, f2] = c.arr("block.flange") as Vec3, [bd, b1] = c.arr("block.bonnet") as Vec2, [y0, y1, wide, z0, z1, across] = c.arr("block.yoke") as Six, hole = c.arr("block.stem")[0]! / 2 + e;
    const cast = flanged(k, [[hole, f1 + gap], [fd / 2, f1 + gap, e], [fd / 2, f2, e], [bd / 2, f2, soft], [bd / 2, b1, e], [hole, b1]], c.arr("block.studs"), c.p("block.stud_count"), e / 2);
    const yoke = cut(join(fillet, both(block([y0, -wide / 2, f2 + gap], [y1, wide / 2, z1 - fillet], e * 2), 0), rod([0, 0, z0], [0, 0, z1], across / 2, e)), 0, rod([0, 0, z0 - fillet], [0, 0, z1 * 2], c.arr("drive.cover")[0]! / 2));
    return [k.part("cast_steel", cast, solidOf(k, yoke, { min: [-across / 2, -across / 2, f2], max: [across / 2, across / 2, z1], cell, fine, crease: 40 })), k.part("fastener", through(k, c.arr("block.studs"), c.p("block.stud_count"), c.arr("block.neck")[2]!, f2, gap))];
  },
  /** One closed outline: housing, motor, switch box and the tube over the stem. */
  C_block_actuator(c) {
    const k = c.kit, { cell, fine, e, soft, fillet, gap } = look(c), foot = c.arr("block.yoke") as Six, [hd, h0, h1] = c.arr("drive.house") as Vec3, [td, t1] = c.arr("drive.top") as Vec2, [cd, cz, bore] = c.arr("drive.cover") as Vec3, [md, mx, mz] = c.arr("drive.motor") as Vec3, [bw, by, b0, b1] = c.arr("drive.box") as Four;
    const house = cut(join(fillet, rod([0, 0, foot[4] + gap], [0, 0, h1], foot[5] / 2, e), rod([0, 0, h0], [0, 0, h1], hd / 2, soft), rod([0, 0, h0], [0, 0, t1], td / 2, soft), block([-bw / 2, 0, b0], [bw / 2, by, b1], soft), rod([-mx, 0, mz], [0, 0, mz], md / 2, soft)), 0, rod([0, 0, 0], [0, 0, t1 * 2], bore / 2));
    const cover = lathe(k, [[0, cz - e * 2], [bore / 2, cz - e * 2], [bore / 2, t1 + gap], [cd / 2, t1 + gap], [cd / 2, cz, soft], [0, cz]], HAND);
    return k.part("drive_paint", solidOf(k, house, { min: [-mx, -hd / 2, foot[4]], max: [hd / 2, by, t1], cell, fine, crease: 40 }), cover);
  },
};
