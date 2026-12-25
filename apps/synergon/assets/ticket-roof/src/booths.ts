// The two booths, alike: a base, posts with glass between them, a flat roof, a sliding window with a counter to either side, a door at the landward end, a desk inside.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { block, blocks } from "./lib/plain.ts";

/** What is told in one booth's own frame (from its middle, on the island), set on both islands. */
const both = (c: Ctx, meshes: Mesh[]) => { const z = (c.arr("islands.size") as Vec3)[2], x = c.p("booth.along"); return (c.arr("islands.at") as number[]).flatMap((y) => meshes.map((m) => c.kit.translate(m, [x, y, z]))); };

export const components: GroupModule["components"] = {
  C_booths(c) {
    const k = c.kit, [x, y] = c.arr("booth.half") as Vec2, [sill, head, top] = c.arr("booth.levels") as Vec3, [post, wall] = c.arr("booth.wall") as Vec2, [over, thick] = c.arr("booth.roof") as Vec2, mid = c.arr("booth.posts") as number[];
    const ring = (a: number, b: number) => [block(k, [-x, x, -y, wall - y, a, b]), block(k, [-x, x, y - wall, y, a, b]), block(k, [-x, wall - x, wall - y, y - wall, a, b])], posts = [...mid.flatMap((p) => [-1, 1].map((s) => block(k, [p - post / 2, p + post / 2, s > 0 ? y - post : -y, s > 0 ? y : post - y, sill, head]))), ...[-1, 1].flatMap((s) => [-1, 1].map((t) => block(k, [s > 0 ? x - post : -x, s > 0 ? x : post - x, t > 0 ? y - post : -y, t > 0 ? y : post - y, sill, head])))];
    const dw = c.p("booth.door"), landward = [-1, 1].map((t) => block(k, [x - wall, x, t > 0 ? dw / 2 : wall - y, t > 0 ? y - wall : -dw / 2, 0, sill]));
    return [k.part("paint", ...both(c, [...ring(0, sill), ...landward, ...posts])), k.part("wall_grey", ...both(c, [...ring(head, top - thick), block(k, [x - wall, x, wall - y, y - wall, head, top - thick])])), k.part("roof_dark", ...both(c, [block(k, [-x - over, x + over, -y - over, y + over, top - thick, top]), block(k, [wall - x, x - wall, wall - y, y - wall, 0, wall])]))];
  },
  C_booth_glass(c) {
    const k = c.kit, [x, y] = c.arr("booth.half") as Vec2, [sill, head] = c.arr("booth.levels") as Vec3, post = (c.arr("booth.wall") as Vec2)[0], [t, back] = c.arr("booth.glass") as Vec2, edges = [-x + post, ...(c.arr("booth.posts") as number[]).flatMap((p) => [p - post / 2, p + post / 2]), x - post], dw = c.p("booth.door");
    const panes = Array.from({ length: edges.length / 2 }, (_, i): Vec2 => [edges[2 * i]!, edges[2 * i + 1]!]).flatMap(([a, b]) => [-1, 1].map((s) => block(k, [a, b, s > 0 ? y - back - t : back - y, s > 0 ? y - back : back + t - y, sill, head])));
    return k.part("glass_clear", ...both(c, [...panes, block(k, [back - x, back + t - x, post - y, y - post, sill, head]), ...[-1, 1].map((s) => block(k, [x - back - t, x - back, s > 0 ? dw / 2 : post - y, s > 0 ? y - post : -dw / 2, sill, head]))]));
  },
  C_booth_doors(c) {
    const k = c.kit, x = (c.arr("booth.half") as Vec2)[0], [, head] = c.arr("booth.levels") as Vec3, half = c.p("booth.door") / 2, [frame, t, gap, floor] = c.arr("booth.leaf") as number[], [hw, hh, hz, ho] = c.arr("booth.handle") as number[], sill = (c.arr("booth.levels") as Vec3)[0], a = half - gap!, pane = (c.arr("booth.glass") as Vec2)[0];
    const leaf = [block(k, [x - t!, x, -a, a, floor!, sill]), block(k, [x - t!, x, -a, a, head - gap! - frame!, head - gap!]), ...[-1, 1].map((s) => block(k, [x - t!, x, s > 0 ? a - frame! : -a, s > 0 ? a : frame! - a, sill, head - gap! - frame!]))];
    return [k.part("paint", ...both(c, leaf)), k.part("zinc_grey", ...both(c, [block(k, [x, x + ho!, frame! / 2 - a - hw! / 2, frame! / 2 - a + hw! / 2, hz!, hz! + hh!])])), k.part("glass_clear", ...both(c, [block(k, [x - t! / 2 - pane / 2, x - t! / 2 + pane / 2, frame! - a, a - frame!, sill, head - gap! - frame!])]))];
  },
  C_booth_counters(c) { return c.kit.part("zinc_grey", ...both(c, blocks(c, "booth.counters"))); },
  C_booth_desks(c) { const k = c.kit; return [k.part("wall_grey", ...both(c, blocks(c, "booth.desk"))), k.part("roof_dark", ...both(c, blocks(c, "booth.screens")))]; },
};
