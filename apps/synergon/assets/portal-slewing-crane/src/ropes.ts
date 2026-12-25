// The ropes between the frame's top and the boom's head, and the hook. The way between the two changes by some metres as the boom luffs, and nothing here can grow: so the ropes
// are drawn as two sets that lie side by side, one leaving the frame's sheaves, one coming from the head, each longer than half the way. With the boom out they pass each other
// by a little, with it in by more; seen from anywhere they are one bundle.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { across, along, rod, slab } from "../../quay-gantry-crane/src/lib/steel.ts";

function set(c: Ctx, y: number): Mesh[] {
  const [r, start, reach] = c.arr("ropes.wire") as Vec3;
  return [1, -1].map((s) => along(c.kit, [start, reach], s * y, 0, r, c.p("fine.small")));
}
export const components: GroupModule["components"] = {
  C_rope_falls: (c) => c.kit.part("steel_dark", ...set(c, (c.arr("ropes.lane") as Vec2)[0])),
  C_rope_pendants: (c) => c.kit.part("steel_dark", ...set(c, (c.arr("ropes.lane") as Vec2)[1])),
  C_hook: (c) => {
    const { kit: k } = c, [r] = c.arr("ropes.wire") as Vec3, [sr, , lane] = c.arr("boom.sheave") as number[], [drop, long, wide, high] = c.arr("hook.block") as number[], [hr, ht] = c.arr("hook.bow") as Vec2, x = sr! + r, n = c.p("fine.bow"), low = -drop! - high!, mid = (w: number): Vec2 => [-w / 2, w / 2];
    const bow = Array.from({ length: n + 1 }, (_, i): Vec3 => { const a = Math.PI / 2 - (Math.PI * 3 * i) / (2 * n); return [x + hr * Math.cos(a), 0, low - 2 * hr + hr * Math.sin(a)]; });
    return [
      k.part("steel_dark", ...[1, -1].map((s) => rod(k, [x, s * lane!, -drop!], [x, s * lane!, 0], r, c.p("fine.small"))), k.tubePath([[x, 0, low], ...bow], ht, { segments: c.p("fine.small") }), across(k, x, -drop! - high! / 2, mid(wide! + 2 * ht), high! / 4, c.p("fine.round"))),
      k.part("rail_orange", slab(k, [x - long! / 2, x + long! / 2], mid(wide!), [low, -drop!])),
    ];
  },
};
