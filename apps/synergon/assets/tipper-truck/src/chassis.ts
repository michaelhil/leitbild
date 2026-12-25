// Wheels, frame with what hangs on it, tank.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { around, turned } from "../../../generator/skin.ts";
import { across, ahead, arc, block, blocks, from, numberPlates, pair, six, wide } from "../../../generator/lorry-cab.ts";

type Vec4 = readonly [number, number, number, number];
type Vec5 = readonly [number, number, number, number, number];
/** One wheel or two side by side, the outside to the left; those on the right are its mirror. The inner one of two has no nuts, no openings and no blocks: nobody sees them. */
function wheel(c: Ctx): Part[] {
  const k = c.kit, n = c.p("wheel.corners"), twin = c.id.includes("driven"), apart = c.p("wheel.apart") / 2, R = c.p("wheel.radius"), half = (c.arr("wheel.tyre") as Vec2[]).map(([r, v]): Vec2 => [R - r, c.p("wheel.width") / 2 - v]), edge = c.arr("wheel.rim") as Vec2[], disc = c.arr("wheel.disc") as Vec2[], deep = (c.arr("wheel.deep") as Vec2)[twin ? 1 : 0]!;
  const close = c.p("wheel.close"), both = (o: Vec2[]): Vec2[] => [...o.map(([r, v]): Vec2 => [r, -v]), ...o.slice().reverse()], plain = turned(k, both([...half.slice(0, 4), half[5]!]), n), tyre = close ? turned(k, both(half), n) : plain;
  const well = edge.at(-1)!, rim = turned(k, [...edge.slice().reverse(), ...edge.map(([r, v]): Vec2 => [r, -v]), [disc[0]![0] - (well[0] - disc[0]![0]), -well[1]]], n), dish = turned(k, [...disc.filter((_, i) => close || i % 3 === 0 || i === disc.length - 1).map(([r, v]): Vec2 => [r, v + deep]), [0, deep - disc[1]![1]], [disc[0]![0], deep - disc[1]![1]]], n);
  const [foot, over, inner, outer, along] = c.arr("wheel.shoulder") as unknown as Vec5, low = R - foot, top = R - over, lugs = c.p("wheel.shoulders"), lug = k.translate(k.rotate(k.box(along, outer - inner, top - low), [0, 1, 0], Math.PI / 2), [low, 0, 0]), row = (v: number, start: number) => k.translate(around(k, k.rotate(lug, [1, 0, 0], Math.PI / 2), lugs, start), [0, 0, v]);
  const middle = (inner + outer) / 2, blocksOf = [row(middle, 0), row(-middle, Math.PI / lugs)], [count, pitch, r, high, sides] = c.arr("wheel.nuts") as unknown as Vec5, nuts = around(k, k.translate(k.cylinder(r, high, { segments: sides }), [pitch, 0, deep + disc[2]![1]]), count);
  const [holes, at, size, thin, corners] = c.arr("wheel.holes") as unknown as Vec5, dark = around(k, k.translate(k.cylinder(size, thin, { segments: corners }), [at, 0, deep + disc[1]![1]]), holes, Math.PI / holes);
  const stand = (y: number, m: Mesh[]) => m.map((x) => k.translate(across(k, x), [0, y, 0])), side = (m: Mesh[]) => c.id.endsWith("right") ? m.map((x) => k.mirrorY(x)) : m;
  return [k.part("tyre_black", ...side([...stand(twin ? apart : 0, close ? [tyre, dark, ...blocksOf] : [tyre]), ...(twin ? stand(-apart, [plain]) : [])])), k.part("rim_grey", ...side([...stand(twin ? apart : 0, close ? [rim, dish, nuts] : [rim, dish]), ...(twin && close ? stand(-apart, [rim]) : [])]))];
}
export const components: GroupModule["components"] = {
  C_frame(c) {
    const k = c.kit, e = c.p("frame.edge"), thin = c.p("frame.bevel"), up: Vec3 = [0, 0, c.p("lean.height")], [, , , rail, low, high] = six(c, "frame.rails"), beams = (c.arr("frame.across") as unknown as Vec2[]).map(([a, b]) => block(k, [a, b, -rail, rail, low, high]));
    const [r0, r1, right, left] = c.arr("frame.guards") as unknown as Vec4, [a0, a1] = c.arr("frame.guard_turn") as Vec2, driven = c.p("axles.driven"), guards = [driven, -driven, c.p("axles.last")].map((x) => wide(k, arc([x, c.p("axles.height")], r0, r1, a0, a1, c.p("frame.guard_steps")), right, left));
    const bottles = (c.arr("frame.bottles") as unknown as Vec5[]).map(([a, b, y, z, r]) => k.translate(ahead(k, k.cylinder(r, b - a, { segments: c.p("axles.corners"), bevel: e })), [a, y, z]));
    return [k.part("frame_dark", ...from(k, up, [...pair(k, ...["rails", "subframe", "hinge", "bar_arms"].map((s) => block(k, six(c, `frame.${s}`))), ...guards, ...blocks(c, "frame.flaps"), ...blocks(c, "frame.dark_pair"), block(k, six(c, "cylinder.cradle"))), ...beams, ...blocks(c, "frame.dark_one", e), ...bottles, block(k, six(c, "frame.bar"), e), block(k, six(c, "frame.box"), e)])),
      k.part("rim_grey", ...from(k, up, pair(k, ...blocks(c, "frame.rails_side", thin))))];
  },
  C_number_plates: (c) => { const p = numberPlates(c); return [c.kit.part("frame_dark", ...p.holders), c.kit.part("plate_white", ...p.fields)]; },
  C_fuel_tank(c) {
    const k = c.kit, [a, b, right, left, low, high] = six(c, "tank.block"), q = c.p("tank.corner"), [first, second, broad, out] = c.arr("tank.straps") as unknown as Vec4, [x, y, r, tall] = c.arr("tank.cap") as unknown as Vec4;
    // drawn across and up, pushed ahead: its long edges are round
    const long = (from: number, to: number, more: number) => k.translate(k.rotate(k.rotate(k.extrude(k.roundedRectOutline(left - right + 2 * more, high - low + 2 * more, q), to - from, { bevel: more ? 0 : q / 4 }), [0, 0, 1], Math.PI / 2), [0, 1, 0], Math.PI / 2), [from, (left + right) / 2, (low + high) / 2]);
    return k.part("rim_grey", long(a, b, 0), ...[first, second].map((s) => long(s, s + broad, out)), k.translate(k.cylinder(r, tall, { segments: c.p("axles.corners"), bevel: out }), [x, y, high - out]));
  },
  ...Object.fromEntries(["front", "driven_1", "driven_2", "last"].flatMap((at) => ["left", "right"].map((side) => [`C_wheel_${at}_${side}`, wheel]))),
};
