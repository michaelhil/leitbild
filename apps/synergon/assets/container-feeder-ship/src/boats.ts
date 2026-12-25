// The free-fall lifeboat on its ramp, and the rescue boat.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2 } from "../../../generator/math.ts";
import { ahead, at, blocks, pair, posts } from "./lib/plain.ts";

export const components: GroupModule["components"] = {
  C_lifeboat(c) {
    const k = c.kit, [s, z] = c.arr("lifeboat.foot") as number[], slope = c.p("lifeboat.slope"), [long, broad, high, aside, under] = c.arr("lifeboat.rails") as number[];
    const up = (m: Mesh) => k.translate(k.rotate(m, [0, 1, 0], -slope), at(c, s!, 0, z!));
    const boat = up(ahead(k, k.revolve(c.arr("lifeboat.profile") as Vec2[], { segments: c.p("lifeboat.round") })));
    const rails = pair(k, up(k.translate(k.box(long!, broad!, high!), [long! / 2, aside!, -under!])));
    return [k.part("boat_orange", boat), k.part("paint_white", ...rails, ...posts(c, "lifeboat.legs", c.p("lifeboat.round")))];
  },
  C_rescue_boat(c) {
    const k = c.kit, [s, y, z] = c.arr("rescue.at") as number[];
    const boat = k.translate(k.scale(ahead(k, k.revolve(c.arr("rescue.profile") as Vec2[], { segments: c.p("lifeboat.round") })), [1, 1, c.p("rescue.flat")]), at(c, s!, y!, z!));
    return [k.part("boat_orange", boat), k.part("paint_white", ...posts(c, "rescue.davit", c.p("lifeboat.round")), ...blocks(c, "rescue.arm"))];
  },
};
