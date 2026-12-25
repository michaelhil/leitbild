// The handrails of platform, landing, house roof and cab platform, and the ladder to the landing.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { handrail, ladder } from "../../quay-gantry-crane/src/lib/steel.ts";

export const components: GroupModule["components"] = {
  C_platform_rails: (c) => {
    const { kit: k } = c, size = c.arr("handrail.size") as number[], i = c.p("handrail.inset"), [, x1, half, , z] = c.arr("platform.deck") as number[], h = c.arr("house.box") as number[], from = h[1]! + (c.arr("house.roof") as Vec2)[0] + i, roof = h[4]! + (c.arr("house.roof") as Vec2)[1], a = h[5]!, [gap0, gap1] = c.arr("handrail.gap") as Vec2;
    const [l0, , l1, ly, li] = c.arr("platform.landing") as number[], [dx, dy, dz] = c.arr("platform.ladder") as Vec3, gap = c.p("handrail.ladder"), at = (x: number, y: number): Vec3 => [x, y, z!];      // the landing at the right side with its ladder
    const landing = [...handrail(k, [at(l0! + i, li! - i), at(l0! + i, ly! + i), at(l1! - i, ly! + i), at(l1! - i, dy - gap)], size), ...handrail(k, [at(l1! - i, dy + gap), at(l1! - i, -half! + i)], size), ...ladder(k, [dx, dy, dz], [dx, dy, z!], "y", c.arr("ladder.size") as number[])];
    const line = (s: number): Vec3[] => [[s > 0 ? from : l1! + i, s * (half! - i), z!], [x1! - i, s * (half! - i), z!], [x1! - i, s * gap0, z!]];
    const top = ([[h[1]! - i, h[2]! - a], [h[1]! - a, h[2]! - i], [h[0]! + a, h[2]! - i], [h[0]! + i, h[2]! - a], [h[0]! + i, -h[2]! + a], [h[0]! + a, -h[2]! + i], [h[1]! - a, -h[2]! + i], [h[1]! - i, -h[2]! + a]] as Vec2[]).map(([x, y]): Vec3 => [x, y, roof]);
    const [ax0, , ay, , az] = c.arr("tower.arms") as number[], [cx, cy] = c.arr("cab.at") as Vec3, [, , b0, b1] = c.arr("cab.bracket") as number[], [bx0] = c.arr("cab.bracket") as number[], back = cx + bx0! + i;
    return k.part("rail_orange", ...landing, ...[1, -1].flatMap((s) => handrail(k, line(s), size)), ...handrail(k, top, size), ...handrail(k, [[ax0! + i, ay! - gap1, az!], [ax0! + i, ay!, az!]], size), ...handrail(k, [[back, cy + b0! + i, az!], [back, cy + b1! - i, az!]], size));
  },
};
