// What stands on the rails: sill beams, four bent legs, the level table in which they meet, the neck with the slewing ring, a round platform under it.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { slab } from "../../quay-gantry-crane/src/lib/steel.ts";

export const components: GroupModule["components"] = {
  C_portal: (c) => {
    const { kit: k } = c, half = c.p("rail.gauge") / 2, [sx, sy, s0, s1] = c.arr("portal.sill") as number[], legs = c.arr("portal.leg") as number[][], [th, t0, t1] = c.arr("portal.table") as Vec3, [nr, n0, n1] = c.arr("portal.neck") as Vec3, [pr, pz, pt] = c.arr("portal.platform") as Vec3, [rr, r0, r1] = c.arr("portal.ring") as Vec3, n = c.p("fine.wheel"), steel: Mesh[] = [];
    for (const x of [1, -1]) {
      steel.push(slab(k, [x * half - sx! / 2, x * half + sx! / 2], [-sy! / 2, sy! / 2], [s0!, s1!]));
      for (const y of [1, -1]) steel.push(k.loft(legs.map(([z, at, w]): Vec3[] => { const h = w! / 2, cx = x * at!, cy = y * at!; return [[cx - h, cy - h, z!], [cx + h, cy - h, z!], [cx + h, cy + h, z!], [cx - h, cy + h, z!]]; })));
    }
    steel.push(slab(k, [-th, th], [-th, th], [t0, t1]), k.translate(k.cylinder(nr, n1 - n0, { segments: n }), [0, 0, n0]));
    return [k.part("steel_pale", ...steel), k.part("grating", k.translate(k.tube(pr, nr, pt, { segments: n }), [0, 0, pz - pt])), k.part("steel_dark", k.translate(k.cylinder(rr, r1 - r0, { segments: n }), [0, 0, r0]))];
  },
};
