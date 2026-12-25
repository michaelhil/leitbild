// The body on its hinge, the tailgate, and the cylinder with its tubes one in the other.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { across, block, blocks, from, pair, six, sixes, wide, type Six } from "../../../generator/lorry-cab.ts";

/** The nth tube, from its lower end up: each ends a little lower than the one round it, but the innermost reaches the upper pin. */
function tube(c: Ctx, nth: number): Part {
  const k = c.kit, radii = c.arr("cylinder.radii") as number[], [less, more] = c.arr("cylinder.collar") as Vec2, closed = c.p("cylinder.closed"), n = c.p("cylinder.corners"), last = radii.length - 1, [r, half] = c.arr("cylinder.pin") as Vec2, pin = (z: number) => k.translate(across(k, k.cylinder(r, 2 * half, { segments: n })), [0, -half, z]);
  const top = nth === last ? closed : closed - (last - nth) * less - more, foot = (nth + 1) * more, body = k.translate(k.cylinder(radii[nth]!, top - foot, { segments: n }), [0, 0, foot]), [out, high] = c.arr("cylinder.gland") as Vec2;
  return k.part(nth ? "rod_bright" : "frame_dark", body, ...(nth ? [] : [pin(0), k.translate(k.cylinder(radii[0]! + out, high, { segments: n, bevel: out / 2 }), [0, 0, top - high]), k.translate(k.cylinder(radii[0]! + out, high, { segments: n, bevel: out / 2 }), [0, 0, foot])]), ...(nth === last ? [pin(closed)] : []));
}
export const components: GroupModule["components"] = {
  C_tipper_body(c) {
    const k = c.kit, [hx, hz] = c.arr("tip.hinge") as Vec2, long = c.p("body.length"), front = c.p("body.front"), floor = c.p("body.floor"), e = c.p("body.edge"), [thick, high] = c.arr("body.wall") as Vec2, half = c.p("body.width") / 2, up = (key: string) => sixes(c, key).map(([a, b, r, l, low, top]): Six => [a, b, r, l, floor + low, floor + top]);
    const one = (key: string) => { const [a, b, p, q, low, top] = six(c, key); return block(k, [a, b, p, q, floor + low, floor + top]); };
    // a section is drawn [to the left, up]; pushed up, then laid down so that it runs ahead
    const run = (o: Vec2[], length: number): Mesh => k.translate(k.rotate(k.rotate(k.extrude(o, length), [0, 0, 1], Math.PI / 2), [0, 1, 0], Math.PI / 2), [front - long, 0, floor]), raised = (key: string) => (c.arr(key) as Vec2[]).map(([x, z]): Vec2 => [x, floor + z]);
    const section = c.arr("body.section") as Vec2[], t = c.p("body.lining"), [wing0, wing1] = c.arr("body.wing_wide") as Vec2, [rib, rib0, rib1] = c.arr("body.rib") as Vec3, lip = c.p("body.lip_wide"), [r, wideAll] = c.arr("body.pin") as Vec2;
    const inner = section.filter(([y, z]) => Math.abs(y) <= half && z >= 0), left = inner.filter(([y]) => y > 0).sort((p, q) => q[1] - p[1]), lining = [...left, ...left.map(([y, z]): Vec2 => [-y, z]).reverse()], within = lining.map(([y, z]): Vec2 => [y - Math.sign(y) * t, z + (z < half ? t : 0)]).reverse();
    return [k.part("body_steel", ...from(k, [hx, 0, hz], [run(section, long), block(k, [front, front + thick, -half - thick / 2, half + thick / 2, floor - thick / 2, floor + high], e), wide(k, raised("body.lip"), -lip, lip),
        ...(c.arr("body.ribs") as unknown as Vec2[]).map(([a, b]) => block(k, [a, b, -rib, rib, floor + rib0, floor + rib1])), k.translate(across(k, k.cylinder(r, 2 * wideAll, { segments: c.p("cylinder.corners") })), [hx, -wideAll, hz]),
        ...pair(k, ...up("body.plates").map((b) => block(k, b, e)), ...up("body.tail").map((b) => block(k, b)), ...up("body.wall_ribs").map((b) => block(k, b)), wide(k, raised("body.wing"), wing0, wing1), block(k, six(c, "body.beam")), block(k, six(c, "body.ear")))])),
      k.part("cab_yellow", ...from(k, [hx, 0, hz], pair(k, one("body.panel")))),
      k.part("edge_steel", ...from(k, [hx, 0, hz], [run([...lining, ...within], long), block(k, [front - t, front, -half, half, floor, floor + high]), ...pair(k, one("body.sill")), ...up("body.ladder").map((b) => block(k, b))]))];
  },
  C_tailgate(c) { const [thick, high, half] = c.arr("gate.size") as Vec3; return [c.kit.part("body_steel", block(c.kit, [-thick, 0, -half, half, 0, high], c.p("body.edge")), ...blocks(c, "gate.ribs", c.p("cab.close") * c.p("body.edge"))), c.kit.part("cab_yellow", ...blocks(c, "gate.fields"))]; },
  C_tipping_cylinder: (c) => tube(c, 0),
  ...Object.fromEntries([1, 2, 3, 4].map((n) => [`C_tipping_cylinder_tube_${n}`, (c: Ctx) => tube(c, n)])),
};
