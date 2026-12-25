// What a vessel under tow shows at night: sidelights and a sternlight, each a part of its own, on short posts that are one part.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec3 } from "../../../generator/math.ts";

const spot = (c: Ctx, name: string, s: number): Vec3 => { const [x, y] = c.arr("lamps." + name) as Vec3; return [x!, s * y!, c.p("hull.depth") - c.p("hull.draught") + c.p("lamps.up")]; };
const lens = (name: string, s: number, colour: string): GroupModule["components"][string] => (c) => { const [r, high] = c.arr("lamps.lens") as Vec3; return c.kit.part(colour, c.kit.translate(c.kit.cylinder(r!, high!, { segments: c.p("fine.wheel") }), spot(c, name, s))); };
export const components: GroupModule["components"] = {
  C_sidelight_port: lens("side", 1, "lamp_red"),
  C_sidelight_starboard: lens("side", -1, "lamp_green"),
  C_sternlight: lens("stern", 1, "lamp_clear"),
  C_light_posts: (c) => { const { kit } = c, post = (c.arr("lamps.lens") as Vec3)[2]!, up = c.p("lamps.up"); return kit.part("steel_grey", ...[spot(c, "side", 1), spot(c, "side", -1), spot(c, "stern", 1)].map(([x, y, z]) => kit.translate(kit.box(post, post, up), [x, y, z - up]))); },
};
