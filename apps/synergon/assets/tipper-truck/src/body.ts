// The body on its hinge, the tailgate, and the cylinder with its tubes one in the other.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { across, block, from, pair, six, type Six } from "./lib/plain.ts";

/** The nth tube, from its lower end up: each ends a little lower than the one round it, but the innermost reaches the upper pin. */
function tube(c: Ctx, nth: number): Part {
  const k = c.kit, radii = c.arr("cylinder.radii") as number[], [less, more] = c.arr("cylinder.collar") as Vec2, closed = c.p("cylinder.closed"), n = c.p("cylinder.corners"), last = radii.length - 1, [r, half] = c.arr("cylinder.pin") as Vec2, pin = (z: number) => k.translate(across(k, k.cylinder(r, 2 * half, { segments: n })), [0, -half, z]);
  const top = nth === last ? closed : closed - (last - nth) * less - more, foot = (nth + 1) * more, body = k.translate(k.cylinder(radii[nth]!, top - foot, { segments: n }), [0, 0, foot]);
  return k.part(nth ? "rod_bright" : "frame_dark", body, ...(nth ? [] : [pin(0)]), ...(nth === last ? [pin(closed)] : []));
}
export const components: GroupModule["components"] = {
  C_tipper_body(c) {
    const k = c.kit, [hx, hz] = c.arr("tip.hinge") as Vec2, long = c.p("body.length"), front = c.p("body.front"), floor = c.p("body.floor"), e = c.p("body.edge"), [thick, high] = c.arr("body.wall") as Vec2, half = c.p("body.width") / 2, [along, a, b, low, top] = c.arr("body.post") as unknown as [number, number, number, number, number];
    // the section is drawn [to the left, up]; pushed up, then laid down so that it runs ahead
    const shell = k.translate(k.rotate(k.rotate(k.extrude(c.arr("body.section") as unknown as Vec2[], long), [0, 0, 1], Math.PI / 2), [0, 1, 0], Math.PI / 2), [front - long, 0, floor]);
    const posts = (c.arr("body.posts") as number[]).map((x) => block(k, [x - along / 2, x + along / 2, a, b, floor + low, floor + top] as Six));
    return k.part("body_steel", ...from(k, [hx, 0, hz], [shell, block(k, [front, front + thick, -half - thick / 2, half + thick / 2, floor - thick / 2, floor + high], e), ...pair(k, ...posts, block(k, six(c, "body.beam")), block(k, six(c, "body.ear")))]));
  },
  C_tailgate(c) { const [thick, high, half] = c.arr("gate.size") as unknown as Vec3; return c.kit.part("body_steel", block(c.kit, [-thick, 0, -half, half, 0, high], c.p("body.edge"))); },
  C_tipping_cylinder: (c) => tube(c, 0),
  ...Object.fromEntries([1, 2, 3, 4].map((n) => [`C_tipping_cylinder_tube_${n}`, (c: Ctx) => tube(c, n)])),
};
