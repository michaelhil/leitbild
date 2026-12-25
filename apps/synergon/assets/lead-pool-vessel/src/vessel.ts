// The vessel that holds the lead, and the guard vessel round it. Sizes: params/vessel.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Corner } from "../../../generator/skin.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { BIG, SMALL, WIDE, between, dish, eight, floorAt, lathe, look, plain, rest, ring } from "./lib/shapes.ts";

/** The cold lead of the light version where the vessel is open for good. Machines stand there, so only what lies behind or under all of them is drawn: a strip of its surface, from
 *  the barrel out to the steam generators, and what lies under the foot of the barrel. */
function coldInOpening(c: Ctx, foot: number, side: number, top: number): Mesh[] {
  const [a, b] = c.arr("scene.open") as Vec2, thin = c.p("lead.surface"), [G, hole] = c.arr("places.generator") as Vec3, far = G - hole, low = top - 4 * thin, bed = dish(c, -c.p("lead.off"));
  const n = bed.findIndex(([, z]) => z > foot - thin), [r0, z0] = bed[n - 1]!, [r1, z1] = bed[n]!, under: Vec2[] = [[c.p("look.gap"), bed[0]![1]], ...bed.slice(1, n), [r0 + (r1 - r0) * (foot - thin - z0) / (z1 - z0), foot - thin]];
  return [between([[side, low], [side, top]], [[far, low], [far, top]], a, b, BIG / 2), between(under.map(([r]): Vec2 => [r, foot]), under, a, b, BIG / 2)];
}

export const components: GroupModule["components"] = {
  C_vessel(c) {
    const { k, e, fillet, gap } = look(c), r = c.p("vessel.r"), wall = c.p("vessel.wall"), [out, z0, z1] = c.arr("vessel.rim") as Vec3;
    if (plain(c)) {
      const off = c.p("lead.off"), foot = (c.arr("barrel.z") as Vec2)[0] - off, side = (c.arr("barrel.r") as number[])[3]! + off, [top] = c.arr("lead.levels") as Vec2;
      return [k.part("vessel_steel", rest(c, [...dish(c, wall), [r + wall, z0 - gap], [r, z0 - gap], ...dish(c, 0).reverse()]), ring(k, r, out, z0, z1, e, WIDE)), k.part("lead_cold", rest(c, [[0, foot], [side, foot], [side, top], [r - off, top], ...dish(c, -off).reverse()]), ...coldInOpening(c, foot, side, top))];
    }
    const outer: Corner[] = [...dish(c, wall), [r + wall, z0, fillet], [out, z0, e], [out, z1, e], [r, z1, e]];
    // eight blocks on the bottom, close round the foot of the barrel: it can grow downwards between them, and not swing
    const [r0, r1, top] = c.arr("vessel.guide") as Vec3, half = c.p("vessel.guide_half"), floor = (x: number) => floorAt(c, -gap, x)[1];
    const block = between([[r0, floor(r0)], [r0, top]], [[r1, floor(r1)], [r1, top]], -half, half, SMALL / 6);
    return k.part("vessel_steel", lathe(k, [...outer, ...dish(c, 0).reverse()], WIDE), ...eight.map((i) => k.rotate(block, [0, 0, 1], 2 * i * c.p("places.half"))));
  },
  C_guard_vessel(c) {
    const { k, e, fillet, gap } = look(c), ri = c.p("vessel.wall") + c.p("guard.gap"), ro = ri + c.p("guard.wall"), r = c.p("vessel.r"), [out, z0, z1] = c.arr("guard.rim") as Vec3;
    if (plain(c)) return k.part("guard_steel", rest(c, [...dish(c, ro), [r + ro, z0 - gap], [r + ri, z0 - gap], ...dish(c, ri).reverse()]), ring(k, r + ri, out, z0, z1, e, WIDE));
    return k.part("guard_steel", lathe(k, [...dish(c, ro), [r + ro, z0, fillet], [out, z0, e], [out, z1, e], [r + ri, z1, e], ...dish(c, ri).reverse()], WIDE));
  },
};
