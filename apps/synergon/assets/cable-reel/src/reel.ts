// What turns: two spoked flanges on a barrel, built about Z and laid along Y. Every size follows from the few in params/reel.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { around } from "../../../generator/skin.ts";
import { hoop } from "../../../generator/lattice.ts";

const lay = (c: Ctx, m: Mesh) => c.kit.rotate(m, [1, 0, 0], Math.PI / 2);
/** One flange between z = 0, its inner face, and its thickness: rim, hub ring, a ring where the barrel ends, spokes, and a web at each spoke's foot. */
function flange(c: Ctx): Mesh[] {
  const { kit } = c, r = c.p("reel.flange") / 2, t = c.p("reel.thick"), [deep, edge] = c.arr("rim.size") as Vec2, [hub, bore] = c.arr("hub.radii") as Vec2, [n, wide, thin, web] = c.arr("spokes.size") as number[], barrel = c.p("reel.barrel") / 2, wall = c.p("reel.wall"), round = c.p("fine.round");
  const inner = hub! - edge!, outer = r - deep! + edge!, spoke = kit.translate(kit.box(outer - inner, wide!, t - 2 * thin!), [(inner + outer) / 2, 0, thin!]);
  const gusset = kit.translate(kit.rotate(kit.extrude([[inner, 0], [hub! + web!, 0], [hub!, t], [inner, t]], thin!), [1, 0, 0], Math.PI / 2), [0, thin! / 2, 0]);
  return [hoop(r - deep!, r, 0, t, round, edge), hoop(bore!, hub!, -edge!, t + edge!, round, edge), hoop(barrel - 2 * wall, barrel + 2 * wall, 0, thin!, round), around(kit, spoke, n!), around(kit, gusset, n!, Math.PI / n!)];
}
export const components: GroupModule["components"] = {
  C_flanges: (c) => { const { kit } = c, half = c.p("reel.between") / 2, one = kit.merge(flange(c)); return kit.part("reel_white", ...[0, Math.PI].map((a) => lay(c, kit.rotate(kit.translate(one, [0, 0, half]), [1, 0, 0], a)))); },
  // the barrel that the cable is wound on, and the tube through the hub; the first layers lie on battens
  C_barrel: (c) => {
    const { kit } = c, half = c.p("reel.between") / 2, r = c.p("reel.barrel") / 2, wall = c.p("reel.wall"), [, bore] = c.arr("hub.radii") as Vec3, [, edge] = c.arr("rim.size") as Vec2, round = c.p("fine.round"), [n, wide, high] = c.arr("barrel.battens") as Vec3;
    const batten = kit.translate(kit.box(high!, wide!, 2 * half), [r + high! / 2 - wall / 2, 0, -half]);
    return kit.part("reel_white", lay(c, hoop(r - wall, r, -half, half, round)), lay(c, hoop(bore!, bore! + wall, edge! - half, half - edge!, round)), lay(c, around(kit, batten, n!)));
  },
};
