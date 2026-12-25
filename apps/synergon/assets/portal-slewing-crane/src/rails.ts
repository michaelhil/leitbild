// The handrails of table, platform, deck and roof, and the ladders from the quay to the deck.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU } from "../../../generator/skin.ts";
import { handrail, ladder } from "../../quay-gantry-crane/src/lib/steel.ts";

export const components: GroupModule["components"] = {
  C_platform_rails: (c) => {
    const size = c.arr("handrail.size") as number[], [r, z] = c.arr("portal.platform") as Vec3, n = c.p("handrail.sides"), open = c.p("handrail.open"), at = (i: number): Vec3 => { const a = Math.PI + open + ((TAU - 2 * open) * i) / n; return [(r - c.p("handrail.inset")) * Math.cos(a), (r - c.p("handrail.inset")) * Math.sin(a), z]; };
    const [th, , top] = c.arr("portal.table") as Vec3, [half, gap] = c.arr("handrail.table") as Vec2, e = th - c.p("handrail.inset"), edge = (...line: Vec2[]) => handrail(c.kit, line.map(([x, y]): Vec3 => [x, y, top]), size);
    return c.kit.part("rail_orange", ...handrail(c.kit, Array.from({ length: n + 1 }, (_, i) => at(i)), size), ...edge([e, -half], [e, half]), ...[1, -1].flatMap((s) => [...edge([-half, s * e], [half, s * e]), ...edge([-e, s * gap], [-e, s * half])]));
  },
  C_roof_rails: (c) => {
    const [x0, x1, half, , z1, cut] = c.arr("upper.house") as number[], z = z1! + (c.arr("upper.roof") as Vec2)[1], a = cut!;
    const [lx, ly, l0, l1] = c.arr("ladder.deck") as number[], [, d1, dy] = c.arr("upper.deck") as number[], [from, to] = c.arr("handrail.deck") as Vec2, i = c.p("handrail.inset");      // and on the deck beside the boom's foot, with the ladder to it
    return c.kit.part("rail_orange", ...ladder(c.kit, [lx!, ly!, l0!], [lx!, ly!, l1!], "x", c.arr("ladder.size") as number[]), ...handrail(c.kit, [[from, dy! - i, l1!], [d1! - i, dy! - i, l1!], [d1! - i, to, l1!]], c.arr("handrail.size") as number[]), ...handrail(c.kit, ([[x1!, half! - a], [x1! - a, half!], [x0! + a, half!], [x0!, half! - a], [x0!, -half! + a], [x0! + a, -half!], [x1! - a, -half!], [x1!, -half! + a]] as Vec2[]).map(([x, y]): Vec3 => [x, y, z]), c.arr("handrail.size") as number[]));
  },
  C_ladder: (c) => c.kit.part("rail_orange", ...(c.arr("ladder.runs") as number[][]).flatMap(([x0, z0, x1, z1]) => ladder(c.kit, [x0!, 0, z0!], [x1!, 0, z1!], "y", c.arr("ladder.size") as number[]))),
};
