// The valve itself, drawn shut, about its stem: body, seat ring, cage with its windows, plug with its stem, bonnet with the packing, studs. The water comes in from -x above
// the seat, goes in through the windows and down through the seat, and out to +x under it.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU } from "../../../generator/skin.ts";
import { type Field, block, both, cut, join, limb, rod, solidOf, spun, within } from "../../../generator/field.ts";
import { casing } from "../../../generator/lattice.ts";
import { BIG, HAND, SMALL, circled, flanged, lathe, nut } from "./lib/shapes.ts";

type Four = [number, number, number, number]; type Six = [number, number, number, number, number, number];
const look = (c: Ctx) => { const [cell, fine] = c.arr("valve.fine") as Vec2, [e, soft, fillet] = c.arr("valve.edge") as Vec3; return { cell, fine, e, soft, fillet, gap: c.p("valve.gap") }; };
/** A way through the body from its end to a room inside: round at the end, widening to both sides as it gets flatter. `thick` all round it. */
const way = ([x, z, r, wide]: Four, end: number, from: number, thick: number): Field => both(limb([end, 0, 0], [x, wide, z], from + thick, r + thick), 1);

export const components: GroupModule["components"] = {
  C_valve_body(c) {
    const k = c.kit, { cell, fine, e, soft, fillet, gap } = look(c), half = c.p("valve.length") / 2, [ro, ri, thin] = c.arr("body.ends") as Vec3, wall = c.p("body.wall"), [ur, u0] = c.arr("body.upper") as Vec2, [lr, l1, l0] = c.arr("body.lower") as Vec3, inlet = c.arr("body.inlet") as Four, outlet = c.arr("body.outlet") as Four, bore = c.p("body.bore"), [tr, t0, t1] = c.arr("body.top") as Vec3;
    const across = rod([-half, 0, 0], [half, 0, 0], ro), slab = block([-thin, -half, -half], [thin, half, half]);
    const outside = join(fillet, across, within(soft, join(fillet, way(inlet, -half, ri, wall), way(outlet, half, ri, wall)), slab), rod([0, 0, l0 - wall], [0, 0, 0], lr + wall, fillet), rod([0, 0, u0 - wall], [0, 0, t0 + soft], ur + wall, soft), rod([0, 0, t0], [0, 0, t1], tr, e));
    const inside = join(0, join(soft, way(inlet, -half, ri, 0), rod([0, 0, u0], [0, 0, t0], ur, soft)), rod([0, 0, u0 + soft], [0, 0, t1 * 2], ur), join(soft, way(outlet, half, ri, 0), rod([0, 0, l0], [0, 0, l1], lr, soft)), rod([0, 0, l1 - soft], [0, 0, u0 + soft], bore));
    const [d, circle, foot] = c.arr("bonnet.studs") as Vec3, n = c.p("bonnet.stud_count"), studs = Array.from({ length: n }, (_, i) => { const a = i / n * TAU, x = circle / 2 * Math.cos(a), y = circle / 2 * Math.sin(a); return rod([x, y, foot - e], [x, y, t1 * 2], d / 2 + gap * 2); });
    return k.part("cast_steel", solidOf(k, within(0, cut(outside, 0, inside, ...studs), block([-half, -half, -half], [half, half, half])), { min: [-half, -tr, l0 - wall], max: [half, tr, t1], cell, fine, crease: 40 }));
  },
  C_seat_ring(c) {
    const k = c.kit, { e } = look(c), [ri, r1, r2, z0, z1, z2] = c.arr("seat.ring") as Six;
    return k.part("hard_facing", lathe(k, [[ri, z0, e], [r1, z0, e], [r1, z1], [r2, z1, e], [r2, z2], [ri, z2, e]], BIG));
  },
  C_cage(c) {
    const k = c.kit, [ri, ro, z0, z1] = c.arr("cage.ring") as Four, [w, w0, w1] = c.arr("cage.window") as Vec3, half = Math.asin(w / (ri + ro));
    return k.part("cage_steel", casing(BIG + HAND / 3, 1, [[ri, z0], [ri, z1]], [[ro, z0], [ro, z1]], [0, 1, 2, 3].map((i) => [i / 4 * TAU, half, w0, w1])));
  },
  C_plug(c) {
    const k = c.kit, { e, soft, gap } = look(c), [r, z0, z1, t] = c.arr("plug.head") as Four, [on, hr] = c.arr("plug.holes") as Vec2, sr = c.p("plug.stem"), top = c.p("plug.stem_top"), n = c.p("plug.hole_count");
    // the roof of the plug, with the holes that let the water through, and its stem
    const f = cut(spun([[0, z1 - t * 2], [r - t, z1 - t * 2], [r - t, z0], [r, z0], [r, z1], [0, z1]]), 0, ...Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * TAU; return rod([on * Math.cos(a), on * Math.sin(a), z0], [on * Math.cos(a), on * Math.sin(a), z1 * 2], hr); })), [cell, fine] = c.arr("yoke.cell") as Vec2;
    return [k.part("plug_steel", solidOf(k, f, { min: [-r, -r, z0], max: [r, r, z1], cell, fine, crease: 40 })), k.part("bright_steel", lathe(k, [[0, z1 + gap], [sr, z1 + gap], [sr, top, e], [0, top]], HAND), lathe(k, [[sr + gap, z1 + gap], [sr * 2, z1 + gap], [sr + soft / 2, z1 + sr], [sr + gap, z1 + sr]], HAND))];
  },
  C_bonnet(c) {
    const k = c.kit, { e, soft, fillet } = look(c), [r, z0, z1] = c.arr("bonnet.flange") as Vec3, [pi, po, pz] = c.arr("bonnet.spigot") as Vec3, [r1, n1, r2, n2] = c.arr("bonnet.neck") as Four, [box, bz, hole] = c.arr("bonnet.box") as Vec3, [d, circle] = c.arr("bonnet.studs") as Vec2;
    return k.part("forged_steel", flanged(k, [[hole, z0 + soft], [pi, z0 + soft], [pi, pz, e], [po, pz, e], [po, z0], [r, z0, e], [r, z1, e], [r1, z1, fillet / 2], [r1, n1, e], [r2, n1], [r2, n2, e], [box, n2], [box, bz], [hole, bz]], [d, circle], c.p("bonnet.stud_count"), e, 0));
  },
  C_packing(c) {
    const k = c.kit, { e, gap } = look(c), [ri, ro, z0, h] = c.arr("packing.rings") as Four, n = c.p("packing.ring_count"), four = c.p("packing.bolt_count"), [r, g0, g1] = c.arr("packing.gland") as Vec3, bolts = c.arr("packing.bolts") as Four, [d, circle, flats, nh] = bolts, neck = c.arr("bonnet.neck")[3]! + gap, on = z0 + n * h + gap;
    const rings = Array.from({ length: n }, (_, i) => lathe(k, [[ri, z0 + i * h, e / 2], [ro, z0 + i * h, e / 2], [ro, z0 + (i + 1) * h - gap, e / 2], [ri, z0 + (i + 1) * h - gap, e / 2]], HAND));
    const gland = flanged(k, [[ri, on], [ro, on], [ro, g0], [r, g0, e], [r, g1, e], [ri, g1]], [d, circle], four, e / 2, 0), stud = k.translate(k.cylinder(d / 2, g1 + nh * 2 - neck, { segments: SMALL, bevel: e / 2 }), [0, 0, neck]);
    return [k.part("gasket", ...rings), k.part("bright_steel", gland), k.part("fastener", circled(k, k.merge(stud, k.translate(nut(k, flats, nh, d / 2 + gap), [0, 0, g1 + gap])), four, circle / 2))];
  },
  C_bonnet_studs(c) {
    const k = c.kit, { e, gap } = look(c), [d, circle, z0, z1] = c.arr("bonnet.studs") as Four, [flats, h] = c.arr("bonnet.nut") as Vec2;
    return k.part("fastener", circled(k, k.merge(k.translate(k.cylinder(d / 2, z1 - z0, { segments: SMALL, bevel: e }), [0, 0, z0]), k.translate(nut(k, flats, h, d / 2 + gap), [0, 0, c.arr("bonnet.flange")[2]! + gap])), c.p("bonnet.stud_count"), circle / 2));
  },
};
