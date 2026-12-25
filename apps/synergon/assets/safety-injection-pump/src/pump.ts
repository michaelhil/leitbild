// The pump: a barrel that stays in the pipes, and all that comes out of it in one piece: the outer cover, the inner casing in two halves, the rotor with eleven
// impellers, the bearings with their seals. All about the shaft, which is the x axis. The water in it is drawn too, so that a run can colour it.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { type Corner, TAU, polar, rounded, turned } from "../../../generator/skin.ts";
import { block, both, cut, join, rod, solidOf, spun, turnedBy, type Field } from "../../../generator/field.ts";
import { BIG, HAND, SMALL, X, Y, Z, along, half, heads, look, piece, spindle, lathe } from "./lib/shapes.ts";
import type { Kit, Mesh } from "../../../generator/kit.ts";

type Many = number[];
/** A weld seam: a bar of three corners [u, v], `long`. Laid, it runs along x from nought and u is y, v is z; else it stands along z and u is x, v is y. */
const seam = (k: Kit, corners: Vec2[], long: number, lay: boolean): Mesh => { const m = k.extrude(corners, long); return lay ? k.rotate(k.rotate(m, Z, Math.PI / 2), Y, Math.PI / 2) : m; };
const laid = (f: Field) => turnedBy(f, 1, Math.PI / 2);
/** Where each stage begins. */
const stages = (c: Ctx): Many => Array.from({ length: c.p("stage.count") }, (_, i) => c.p("stage.first") + i * c.p("stage.pitch"));
/** A ring of one thickness from `z0` to `z1`, half of it. */
const band = (k: Kit, up: boolean, ri: number, ro: number, z0: number, z1: number, gap: number) => half(k, up, [[ri, z0], [ri, z1]], [[ro, z0], [ro, z1]], gap);

/** Half of the inner casing: a shell, in every stage a wall before the impeller and one behind it, and a wall at the end. */
const casing = (up: boolean) => (c: Ctx) => {
  const { k, gap } = look(c), [ri, ro, guide] = c.arr("inner.r") as Vec3, [w0, w1] = c.arr("stage.wall") as Vec2, [g0, g1] = c.arr("stage.guide") as Vec2, eye = c.arr("stage.eye")[2]!, hub = c.arr("stage.hub")[1]!, [e0, e1, drum] = c.arr("inner.end") as Vec3, at = stages(c), last = at.at(-1)! + w1, wide = c.p("inner.rib"), ribs = (c.arr("inner.ribs") as unknown as Vec2[])[up ? 0 : 1]!;
  const rings = at.flatMap((s) => [band(k, up, eye, ri, s + w0, s + w1, gap), band(k, up, hub, guide, s + g0, s + g1, gap)]);
  // laid along the shaft the angle 0 looks down, so an angle counted from the side is a quarter turn on
  const across = ribs.map((a) => along(k, piece(k, [[ri, last - gap * 2], [ri, e0 + gap * 2]], [[ro, last - gap * 2], [ro, e0 + gap * 2]], a + TAU / 4 - wide / 2, a + TAU / 4 + wide / 2, BIG)));
  return k.part("cast_steel", band(k, up, ri, ro, at[0]!, last, gap), band(k, up, drum, ro, e0, e1, gap), ...rings, ...across);
};
/** The water in the stages of that half: out of the rim of each impeller, over the wall behind it, and inwards to the next. */
const passage = (up: boolean) => (c: Ctx) => {
  const { k, gap } = look(c), [ri, ro, guide, rim] = c.arr("inner.r") as [number, number, number, number], w1 = c.arr("stage.wall")[1]!, [g0, g1] = c.arr("stage.guide") as Vec2, hub = c.arr("stage.hub")[1]!, end = c.arr("inner.end")[0]!, pitch = c.p("stage.pitch"), at = stages(c), t = gap * 2, r = ri - gap;
  return k.part("water_pump", ...at.map((s, i) => {
    const last = i === at.length - 1, z = [s + w1 + gap, s + g0 - t, s + g0 - gap, s + g1 + gap, s + g1 + t], over = guide + gap;
    if (last) return half(k, up, [[rim, z[0]!], [rim, z[1]!], [over, z[2]!], [over, end - gap]], [z[0]!, z[1]!, z[2]!, end - gap].map((x) => [r, x] as Vec2), gap * 2);
    return half(k, up, [[rim, z[0]!], [rim, z[1]!], [over, z[2]!], [over, z[3]!], [hub, z[4]!], [hub, s + pitch - gap]], [...z, s + pitch - gap].map((x) => [r, x] as Vec2), gap * 2);
  }));
};

/** One impeller about z, its eye looking down: front disc with the eye, blades that lean back, rear disc. */
function impeller(c: Ctx): Mesh {
  const { k, e } = look(c), [z0, f0, f1, b0, b1] = c.arr("stage.impeller") as [number, number, number, number, number], r = c.p("stage.impeller_diameter") / 2, [ri, ro] = c.arr("stage.eye") as Vec2, hub = c.arr("stage.hub")[0]!, [thick, from] = c.arr("stage.blade") as Vec2, n = c.p("stage.blades"), sweep = c.p("stage.blade_sweep"), m = SMALL / 4;
  const side = (s: number) => Array.from({ length: m + 1 }, (_, i) => { const u = i / m, q = from + (r - e - from) * u; return polar(q, -sweep * u + s * thick / 2 / q, 0).slice(0, 2) as Vec2; });
  const blade = k.extrude([...side(-1), ...side(1).reverse()], b0 - f1);
  return k.merge(lathe(k, [[ri, z0], [ro, z0], [ro, f0], [r, f0], [r, f1], [ri, f1]], HAND), lathe(k, [[hub - e, b0], [r, b0], [r, b1], [hub - e, b1]], HAND), ...Array.from({ length: n }, (_, i) => k.translate(k.rotate(blade, Z, i / n * TAU), [0, 0, f1])));
}

/** A bearing housing with its shell and the shaft seal, on the side `side` (-1: the motor's). */
function bearing(c: Ctx, side: 1 | -1) {
  const { k, e, soft, gap } = look(c), [a, b, s0, s1, w, f0, f1] = c.arr("bearing.x") as [number, number, number, number, number, number, number], [hole, shell, room, out, flange] = c.arr("bearing.r") as [number, number, number, number, number], [q0, q1, sr] = c.arr("bearing.seal") as Vec3;
  const at = (m: Mesh) => along(k, side < 0 ? m : k.rotate(m, X, Math.PI)), closed = lathe(k, [[hole, a, e], [out, a, soft], [out, f0], [flange, f0, e], [flange, f1 - gap], [sr + gap, f1 - gap], [sr + gap, w], [room, w], [room, s1], [shell, s1], [shell, s0], [room, s0], [room, b], [hole, b]]);
  const inside = lathe(k, [[c.arr("rotor.shaft").flat()[3]! + gap, s0], [shell - gap, s0], [shell - gap, s1], [c.arr("rotor.shaft").flat()[3]! + gap, s1]], HAND);
  const ring = lathe(k, [[hole, q0], [sr, q0], [sr, q1, e], [hole, q1]], HAND);
  return [k.part("housing_paint", at(closed)), k.part("bronze", at(inside)), k.part("bright_steel", at(ring)), k.part("fastener", at(k.rotate(heads(k, 6, c.arr("bearing.bolts"), -f0, TAU / 24), X, Math.PI)))];
}

export const components: GroupModule["components"] = {
  C_barrel(c) {
    const { k, cell, fine, soft, fillet, gap, e } = look(c), [x0, x1, x2, x3, x4, x5] = c.arr("barrel.x") as [number, number, number, number, number, number], [out, ins, ring, hole, fl] = c.arr("barrel.r") as [number, number, number, number, number], [sx, so, si] = c.arr("barrel.suction") as Vec3, [ox, oo, oi] = c.arr("barrel.outlet") as Vec3, top = c.p("barrel.nozzle_top"), [ly, l0, l1] = c.arr("barrel.lug") as Vec3;
    const feet = c.arr("barrel.lugs") as unknown as Vec2[], lugs = feet.map(([a, b]) => both(block([a, 0, l0], [b, ly, l1], e), 1));
    // the closed end is turned: one clean edge. The nozzles run into the barrel in a fillet; the feet are plates welded on, so they meet it in a sharp line under a seam
    const outside = join(0, join(fillet, rod([x0, 0, 0], [(x4 + x5) / 2, 0, 0], out, e), rod([x4, 0, 0], [x5, 0, 0], fl, e), rod([sx, 0, 0], [sx, 0, top], so), rod([ox, 0, 0], [ox, 0, top], oo)), ...lugs);
    // the seam round each foot: along its upper and lower edge, and up its two ends
    const leg = c.p("barrel.weld"), on = (z: number) => Math.sqrt(out * out - z * z), seams = feet.flatMap(([a, b]) => [1, -1].flatMap((s) => [
      k.translate(seam(k, [[s * (on(l1) + leg), l1], [s * on(l1 + leg), l1 + leg], [s * (on(l1) - e), l1 - e]], b - a, true), [a, 0, 0]),
      k.translate(seam(k, [[s * (on(l0) + leg), l0], [s * on(l0 - leg), l0 - leg], [s * (on(l0) - e), l0 + e]], b - a, true), [a, 0, 0]),
      ...([[a, -1], [b, 1]] as Vec2[]).map(([x, d]) => k.translate(seam(k, [[x, s * (out + leg)], [x + d * leg, s * (out - e)], [x - d * e, s * (out - e * 2)]], l1 - l0, false), [0, 0, l0])),
    ]));
    const inside = laid(spun([[0, x0 * 2], [hole, x0 * 2], [hole, x1], [ins, x1], [ins, x2], [ring, x2], [ring, x3], [ins, x3], [ins, x5 * 2], [0, x5 * 2]]));
    const [d, circle] = c.arr("cover.bolts") as Vec2, n = c.p("cover.bolt_count"), holes = Array.from({ length: n }, (_, i) => polar(circle / 2, (i + 1 / 2) / n * TAU, 0)).map(([y, z]) => rod([x4 - soft, y, z], [x5 * 2, y, z], d / 2 + e));
    return k.part("barrel_steel", solidOf(k, cut(outside, 0, inside, rod([sx, 0, ring], [sx, 0, top * 2], si), rod([ox, 0, ring], [ox, 0, top * 2], oi), ...holes), { min: [x0, -ly, -fl], max: [x5, ly, top], cell, fine, crease: 40 }), ...seams);
  },
  C_outlet_cover(c) {
    const { k, e, gap } = look(c), [hole, sits, fl, mid] = c.arr("cover.r") as [number, number, number, number], [x0, x1, x2, x3] = c.arr("cover.x") as [number, number, number, number], [g0, g1, deep] = c.arr("cover.groove") as Vec3, [d, circle] = c.arr("cover.bolts") as Vec2, n = c.p("cover.bolt_count"), j = x1 + gap;
    const profile: Corner[] = [[hole, x0], [sits, x0, e], [sits, j], [g0, j], [g0, j + deep], [g1, j + deep], [g1, j], [fl, j, e], [fl, x2, e], [mid, x2], [mid, x3, e], [hole, x3]];
    return k.part("barrel_steel", along(k, k.rotate(turned(k, rounded(profile), n * 4, { holes: { count: n, pitch: circle / 2, radius: d / 2 + gap, sides: SMALL } }), Z, Math.PI / n)));
  },
  C_cover_gasket(c) { const { k, gap } = look(c), [a, b, t] = c.arr("cover.gasket") as Vec3, x = c.arr("cover.x")[1]! + gap / 2; return k.part("gasket", spindle(k, [[a, x], [b, x], [b, x + t], [a, x + t]])); },
  C_cover_bolts(c) {
    const { k, e, gap } = look(c), [d, circle, flats, h] = c.arr("cover.bolts") as [number, number, number, number], n = c.p("cover.bolt_count"), [a, b] = c.arr("cover.bolt_x") as Vec2, on = c.arr("cover.x")[2]! + gap;
    const pins = Array.from({ length: n }, (_, i) => k.translate(k.cylinder(d / 2, b - a, { segments: SMALL, bevel: e }), polar(circle / 2, (i + 1 / 2) / n * TAU, a)));
    return k.part("fastener", along(k, k.merge(...pins, heads(k, n, [circle / 2, flats, h], on, Math.PI / n))));
  },
  C_inner_casing_upper: casing(true), C_inner_casing_lower: casing(false), C_stage_water_upper: passage(true), C_stage_water_lower: passage(false),
  C_rotor(c) {
    const { k, e } = look(c), line = c.arr("rotor.shaft") as unknown as Vec2[], one = impeller(c), profile: Corner[] = [[0, line[0]![0]]];
    line.slice(0, -1).forEach(([x, r], i) => { profile.push([r, x, i ? 0 : e], [r, line[i + 1]![0], i === line.length - 2 ? e : 0]); }); profile.push([0, line.at(-1)![0]]);
    return [k.part("bright_steel", spindle(k, profile, HAND)), k.part("impeller_steel", ...stages(c).map((s) => along(k, k.translate(one, [0, 0, s]))))];
  },
  C_bearing_drive_end: (c) => bearing(c, -1),
  C_bearing_outer_end(c) {
    const { k, e } = look(c), [a, b, r, hole] = c.arr("bearing.collar") as [number, number, number, number], [n0, n1, flats] = c.arr("bearing.locknut") as Vec3;
    const nut = turned(k, [[hole, n0], [flats / 2, n0], [flats / 2, n1], [hole, n1]], SMALL);
    return [...bearing(c, 1), k.part("collar_steel", spindle(k, [[hole, a], [r, a, e], [r, b, e], [hole, b]], HAND)), k.part("fastener", along(k, nut))];
  },
  /** The water that stands in the barrel: before the first stage, and round the inner casing behind the last. */
  C_water(c) {
    const { k, gap } = look(c), [, x1, x2, x3] = c.arr("barrel.x") as Many as [number, number, number, number], [, ins] = c.arr("barrel.r") as Vec2, ro = c.arr("inner.r")[1]!, shaft = c.arr("bearing.r")[0]!, end = c.arr("cover.x")[0]!, t = gap * 2, r = ins - t, seal = c.arr("bearing.seal")[2]!;
    return k.part("water_pump", spindle(k, [[seal, x1 + t], [r, x1 + t], [r, x2 - t], [shaft, x2 - t], [shaft, x1 + t + t * SMALL], [seal, x1 + t + t * SMALL]]), spindle(k, [[ro + t, x3 + t], [r, x3 + t], [r, end - t], [ro + t, end - t]]));
  },
};
