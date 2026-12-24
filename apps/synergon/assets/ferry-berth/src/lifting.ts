// What lifts the bridge and catches it: two towers with their heads and guide plates, the cylinders hung rod down, the safety beam and the outer tower's stay.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { bar, block, moved, post, section, six, sixes, wide } from "./lib/plain.ts";

/** Heights are told from the deck's level; the berth's origin lies at mean sea level. */
const raised = (c: Ctx, meshes: Mesh[]) => meshes.map((m) => c.kit.translate(m, [0, 0, c.p("levels.quay")]));
const both = (c: Ctx, left: Mesh[]) => [...left, ...left.map((m) => c.kit.mirrorY(m))];

export const components: GroupModule["components"] = {
  C_lifting_tower(c) {
    const k = c.kit, [x, y] = c.arr("tower.at") as Vec2, [r, cone0, cone1, r1, cap0] = c.arr("tower.tube") as number[], [capR, top] = c.arr("tower.cap") as Vec2, toe = c.p("tower.toe") - c.p("levels.quay"), n = c.p("tower.corners"), [px, pz, pr, p0, p1] = c.arr("tower.pin") as number[];
    const tower = [post(k, [x, y], r!, toe, cone0!, n), post(k, [x, y], r!, cone0!, cone1!, n, r1!), post(k, [x, y], r1!, cone1!, cap0!, n), post(k, [x, y], capR, cap0!, top, n), ...sixes(c, "tower.arms").map((b) => block(k, b)), ...sixes(c, "tower.hanger").map((b) => block(k, b)), block(k, six(c, "tower.guide")), bar(k, [px!, pz!], pr!, p0!, p1!, c.p("cylinder.corners"))];
    return k.part("zinc_grey", ...raised(c, [...both(c, tower), block(k, six(c, "stay.tie"))]));
  },
  C_tower_stay(c) { const k = c.kit; return k.part("zinc_grey", ...raised(c, [k.tubePath(c.arr("stay.run") as Vec3[], c.p("stay.tube"), { segments: c.p("cylinder.corners") }), block(k, six(c, "stay.shoe"))])); },
  C_safety_beam(c) {
    const half = c.p("safety.half");
    return c.kit.part("zinc_grey", wide(c.kit, moved(section(c.arr("safety.beam") as number[]), c.p("safety.at"), c.p("safety.top")), -half, half));
  },
  // told from the upper pins: the barrels hang down from them
  C_lifting_cylinder(c) {
    const k = c.kit, y = c.p("cylinder.across"), [r, from, to] = c.arr("cylinder.barrel") as Vec3, [capR, capH, eyeW, eyeR] = c.arr("cylinder.head") as number[], n = c.p("cylinder.corners");
    const one = [post(k, [0, y], r, -to, -from, n), post(k, [0, y], capR!, -to, capH! - to, n), post(k, [0, y], capR!, -from - capH!, -from, n), block(k, [-eyeR!, eyeR!, y - eyeW!, y + eyeW!, -from, 0]), bar(k, [0, 0], eyeR!, y - eyeW!, y + eyeW!, n)];
    return k.part("machine_grey", ...both(c, one));
  },
  // told from the lower pins: the rods stand up from them into the barrels
  C_lifting_rod(c) {
    const k = c.kit, y = c.p("cylinder.across"), [r, long] = c.arr("cylinder.rod") as Vec2, [eyeR, eyeT, shoulder] = c.arr("cylinder.eye") as Vec3, n = c.p("cylinder.corners");
    return [k.part("rod_bright", ...both(c, [post(k, [0, y], r, shoulder, long, n)])), k.part("machine_grey", ...both(c, [bar(k, [0, 0], eyeR, y - eyeT, y + eyeT, n), block(k, [-r, r, y - eyeT, y + eyeT, 0, shoulder])]))];
  },
};
