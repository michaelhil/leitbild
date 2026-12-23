// What the steam meets, along x: the pipe, the body with its two seats, the gate of two discs (drawn shut), its stem, the bonnet with the packing.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { ringOf } from "../../../generator/skin.ts";
import { block, both, cut, join, rod, slab, solidOf, spun, turnedBy } from "../../../generator/field.ts";
import { BIG, HAND, SMALL, along, boltHoles, circled, flanged, lathe, nut } from "./lib/shapes.ts";

type Four = [number, number, number, number];
export const look = (c: Ctx) => { const [cell, fine] = c.arr("look.fine") as Vec2, [cellSmall, fineSmall] = c.arr("look.small") as Vec2, [e, soft, fillet] = c.arr("look.edge") as Vec3; return { cell, fine, small: { cell: cellSmall, fine: fineSmall, crease: 40 }, e, soft, fillet, gap: c.p("look.gap") }; };
/** The end of the stem or of the piston rod: a round bar with a groove, in which the coupling holds it. */
export const headed = (c: Ctx, d: number, lo: number, hi: number, [neck, n0, n1]: Vec3) => { const { e } = look(c); return lathe(c.kit, [[0, lo], [d / 2, lo, e], [d / 2, n0], [neck / 2, n0], [neck / 2, n1], [d / 2, n1], [d / 2, hi, e], [0, hi]], HAND); };

export const components: GroupModule["components"] = {
  C_steam_pipe(c) {
    const k = c.kit, { gap } = look(c), [od, id] = c.arr("line.pipe") as Vec2, from = c.p("body.half") + gap, half = c.p("line.half");
    return k.part("pipe_steel", along(k, ringOf(k, id / 2, od / 2, from, half, BIG), 0), along(k, ringOf(k, id / 2, od / 2, -half, -from, BIG), 0));
  },
  C_body(c) {
    const k = c.kit, { cell, fine, e, soft, fillet, gap } = look(c), half = c.p("body.half"), [od, id] = c.arr("line.pipe") as Vec2, [hub, a, b] = c.arr("body.hub") as Vec3, [nx, ny, nr] = c.arr("body.neck") as Vec3, [fd, f0, f1] = c.arr("body.flange") as Vec3, [sx, sy] = c.arr("body.slot") as Vec2, [si, so, s0, s1] = c.arr("body.seat") as Four;
    const tube = both(turnedBy(spun([[0, -a], [hub / 2, -a], [hub / 2, a], [od / 2, b], [od / 2, half], [0, half]]), 1, Math.PI / 2), 0), outside = join(fillet, tube, slab(k.roundedRectOutline(nx * 2, ny * 2, nr), 2, 0, (f0 + f1) / 2), rod([0, 0, f0], [0, 0, f1], fd / 2, e));
    const slot = join(0, rod([-sx, 0, 0], [sx, 0, 0], sy, e), block([-sx, -sy, 0], [sx, sy, f1 * 2], e)), seat = rod([-s1 - gap, 0, 0], [s1 + gap, 0, 0], so / 2 + gap);
    const f = cut(outside, 0, rod([-half * 2, 0, 0], [half * 2, 0, 0], id / 2), slot, seat, boltHoles(c.arr("body.studs"), c.p("body.stud_count"), c.arr("body.studs")[2]! - soft, f1 * 2, e));
    const ring = (s: number) => along(k, ringOf(k, si / 2, so / 2, Math.min(s * s0, s * s1), Math.max(s * s0, s * s1), BIG, e), 0);
    return [k.part("cast_steel", solidOf(k, f, { min: [-half, -fd / 2, -hub / 2], max: [half, fd / 2, f1], cell, fine, crease: 40 })), k.part("hard_facing", ring(1), ring(-1))];
  },
  C_gate(c) {
    const k = c.kit, { small, e } = look(c), [d, x0, x1] = c.arr("gate.disc") as Vec3, [cd, t, wide] = c.arr("gate.carrier") as Vec3, [hx, h0, h1] = c.arr("gate.head") as Vec3;
    const plate = (lo: number, hi: number) => along(k, k.translate(k.cylinder(d / 2, hi - lo, { segments: BIG, bevel: e }), [0, 0, lo]), 0);
    const carrier = join(e, rod([-t, 0, 0], [t, 0, 0], cd / 2), block([-t, -wide, 0], [t, wide, h1]), block([-hx, -wide, h0], [hx, wide, h1], e));
    return [k.part("hard_facing", plate(x0, x1), plate(-x1, -x0)), k.part("cast_steel", solidOf(k, carrier, { min: [-hx, -cd / 2, -cd / 2], max: [hx, cd / 2, h1], ...small, cell: small.cell * 2 }))];
  },
  C_stem(c) { const [d, lo, hi] = c.arr("stem.rod") as Vec3; return c.kit.part("bright_steel", headed(c, d, lo, hi, c.arr("stem.notch") as Vec3)); },
  C_bonnet(c) {
    const k = c.kit, { e, soft, gap } = look(c), [fd, top] = c.arr("bonnet.flange") as Vec2, f1 = c.arr("body.flange")[2]! + c.arr("body.gasket")[2]! + gap, [bd, b1] = c.arr("bonnet.boss") as Vec2, hole = c.p("bonnet.hole") / 2, [box, floor] = c.arr("bonnet.box") as Vec2;
    return k.part("forged_steel", flanged(k, [[hole, f1], [fd / 2, f1, e], [fd / 2, top, soft], [bd / 2, top, soft], [bd / 2, b1, e], [box / 2, b1], [box / 2, floor], [hole, floor]], c.arr("body.studs"), c.p("body.stud_count"), gap * 2));
  },
  C_bonnet_studs(c) {
    const k = c.kit, { e, gap } = look(c), [d, circle, z0, z1] = c.arr("body.studs") as Four, [flats, h] = c.arr("body.nut") as Vec2, n = c.p("body.stud_count"), on = c.arr("bonnet.flange")[1]! + gap;
    return k.part("fastener", circled(k, k.merge(k.translate(k.cylinder(d / 2, z1 - z0, { segments: SMALL, bevel: e }), [0, 0, z0]), k.translate(nut(k, flats, h, d / 2 + gap), [0, 0, on])), n, circle / 2, Math.PI / n));
  },
  C_bonnet_gasket(c) { const [ri, ro, h] = c.arr("body.gasket") as Vec3, { gap } = look(c), z = c.arr("body.flange")[2]! + gap / 2; return c.kit.part("gasket", ringOf(c.kit, ri / 2, ro / 2, z, z + h, BIG)); },
  C_packing(c) {
    const k = c.kit, { e, gap } = look(c), hole = c.p("bonnet.hole") / 2, box = c.arr("bonnet.box")[0]! / 2 - gap, [z0, z1, between] = c.arr("bonnet.rings") as Vec3, n = c.p("bonnet.ring_count"), h = (z1 - z0) / n, [gd, g0, g1] = c.arr("bonnet.gland") as Vec3, [bd, circle, flats, bh] = c.arr("bonnet.bolt") as Four, top = c.arr("bonnet.boss")[1]! + gap, m = c.p("bonnet.bolt_count");
    const gland = flanged(k, [[hole, z1 + gap], [box, z1 + gap], [box, g0], [gd / 2, g0, e], [gd / 2, g1, e], [hole, g1]], [bd, circle], m, gap);
    const bolt = k.merge(k.translate(k.cylinder(bd / 2, g1 + bh + bd / 2 - top, { segments: SMALL }), [0, 0, top]), k.translate(nut(k, flats, bh, bd / 2 + gap), [0, 0, g1 + gap]));
    return [k.part("graphite", ...Array.from({ length: n }, (_, i) => ringOf(k, hole, box, z0 + i * h, z0 + (i + 1) * h - between, HAND))), k.part("bright_steel", gland), k.part("fastener", circled(k, bolt, m, circle / 2, Math.PI / m))];
  },
};
