// What lights up, each lamp a part of its own, and the mast that carries the white one.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2 } from "../../../generator/math.ts";
import { softBox } from "../../../generator/panels.ts";
import { form } from "./lib/form.ts";

const half = (s: number, colour: string): GroupModule["components"][string] => (c) => {
  const f = form(c), { kit } = c, [long, wide, high, e] = c.arr("lantern.size") as number[], x = c.p("lantern.at");
  return kit.part(colour, f.stand(softBox(long!, wide!, high!, e!), x, (s * wide!) / 2));
};
export const components: GroupModule["components"] = {
  C_sidelight_port: half(1, "lamp_red"),
  C_sidelight_starboard: half(-1, "lamp_green"),
  C_light_mast: (c) => {
    const f = form(c), { kit } = c, [x, y] = c.arr("mast.at") as Vec2, [r, foot] = c.arr("mast.tube") as Vec2, lamp = (c.arr("mast.lamp") as Vec2)[1], n = c.p("fine.round"), at = f.on(x, y);
    return kit.part("steel_bright", f.stand(kit.cylinder(foot, foot, { segments: n }), x, y), kit.translate(kit.cylinder(r, c.p("mast.top") - lamp - at[2], { segments: n }), at));
  },
  C_all_round_light: (c) => { const f = form(c), { kit } = c, [x, y] = c.arr("mast.at") as Vec2, [r, high] = c.arr("mast.lamp") as Vec2, at = f.on(x, y); return kit.part("lamp_clear", kit.translate(kit.cylinder(r, high, { segments: c.p("fine.round"), bevel: high / 6 }), [at[0], at[1], c.p("mast.top") - high])); },
};
