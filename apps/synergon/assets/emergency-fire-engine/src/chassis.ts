// Wheels, and the frame with what hangs on it. All that stands on the springs turns about one line (lean.height), from which its places are told.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../shared/math.ts";
import { around, turned } from "../../../generator/skin.ts";
import { across, arc, block, blocks, from, pair, six, wide } from "../../../generator/lorry-cab.ts";

type Vec5 = readonly [number, number, number, number, number];
/** One wheel, or two side by side behind, the outside to the left; those on the right are its mirror. The inner one of two is plain: nobody sees it. */
function wheel(c: Ctx): Part[] {
  const k = c.kit, n = c.p("wheel.corners"), twin = c.id.includes("rear"), apart = twin ? c.p("wheel.apart") / 2 : 0, R = c.p("wheel.radius"), less = twin ? (c.p("wheel.width") - c.p("wheel.rear_width")) / 2 : 0, half = (c.arr("wheel.tyre") as Vec2[]).map(([r, v]): Vec2 => [R - r, c.p("wheel.width") / 2 - less - v]), disc = c.arr("wheel.disc") as Vec2[], deep = (c.arr("wheel.deep") as Vec2)[twin ? 1 : 0]! + (twin ? 0 : less), edge = (c.arr("wheel.rim") as Vec2[]).map(([r, v]): Vec2 => [r, v - less / 2]);
  const close = c.p("wheel.close"), both = (o: Vec2[]): Vec2[] => [...o.map(([r, v]): Vec2 => [r, -v]), ...o.slice().reverse()], plain = turned(k, both([...half.slice(0, 4), half[5]!]), n), tyre = close ? turned(k, both(half), n) : plain;
  const well = edge.at(-1)!, rim = turned(k, [...edge.slice().reverse(), ...edge.map(([r, v]): Vec2 => [r, -v]), [disc[0]![0] - (well[0] - disc[0]![0]), -well[1]]], n), dish = turned(k, [...disc.filter((_, i) => close || i % 3 === 0 || i === disc.length - 1).map(([r, v]): Vec2 => [r, v + deep]), [0, deep - disc[1]![1]], [disc[0]![0], deep - disc[1]![1]]], n);
  const [count, pitch, r, high, sides] = c.arr("wheel.nuts") as unknown as Vec5, nuts = around(k, k.translate(k.cylinder(r, high, { segments: sides }), [pitch, 0, deep + disc[2]![1]]), count), [holes, at, size, thin, corners] = c.arr("wheel.holes") as unknown as Vec5, dark = around(k, k.translate(k.cylinder(size, thin, { segments: corners }), [at, 0, deep + disc[1]![1]]), holes, Math.PI / holes);
  const stand = (y: number, m: Mesh[]) => m.map((x) => k.translate(across(k, x), [0, y, 0])), side = (m: Mesh[]) => c.id.endsWith("right") ? m.map((x) => k.mirrorY(x)) : m;
  return [k.part("tyre_black", ...side([...stand(apart, close ? [tyre, dark] : [tyre]), ...(twin ? stand(-apart, [plain]) : [])])), k.part("rim_grey", ...side([...stand(apart, close ? [rim, dish, nuts] : [rim, dish]), ...(twin && close ? stand(-apart, [rim]) : [])]))];
}
export const components: GroupModule["components"] = {
  C_frame(c) {
    const k = c.kit, e = c.p("frame.edge"), up: Vec3 = [0, 0, c.p("lean.height")], [, , , rail, low, high] = six(c, "frame.rails"), beams = (c.arr("frame.across") as unknown as Vec2[]).map(([a, b]) => block(k, [a, b, -rail, rail, low, high])), [r0, r1, right, left] = c.arr("frame.guards") as unknown as [number, number, number, number], [a0, a1] = c.arr("frame.guard_turn") as Vec2;
    const [ta, tb, tc, td, te, tf] = six(c, "frame.tank");
    return [k.part("frame_dark", ...from(k, up, [...pair(k, ...["rails", "subframe", "arms", "arm_ends"].map((s) => block(k, six(c, `frame.${s}`))), wide(k, arc([0, c.p("axles.height")], r0, r1, a0, a1, c.p("frame.guard_steps")), right, left), ...blocks(c, "frame.flaps")), ...beams, block(k, [ta, tb, -td, -tc, te, tf], e)])),
      k.part("rim_grey", ...from(k, up, [block(k, [ta, tb, tc, td, te, tf], 4 * e), ...blocks(c, "frame.bumper", e)]))];
  },
  ...Object.fromEntries(["front", "rear"].flatMap((at) => ["left", "right"].map((side) => [`C_wheel_${at}_${side}`, wheel]))),
};
