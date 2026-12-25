// One of the four coolant pumps of LD-01 in outline: it hangs under a steam generator, its motor in one closed can with it, so that no shaft has to be sealed. Numbers: params/body.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
export const components: GroupModule["components"] = {
  C_casing: (c) => { const k = c.kit, [r, h, neck] = c.arr("body.casing") as Vec3, up = c.p("body.neck"); return k.part("steel", k.revolve([[0, -h], [r * 0.8, -h], [r, -h * 0.75], [r, -h * 0.35], [neck, 0], [neck, up], [0, up]], { segments: 32 })); },
  C_motor: (c) => { const k = c.kit, h = c.arr("body.casing")[1]!, [fr, ft] = c.arr("body.flange") as Vec2, [r, long] = c.arr("body.motor") as Vec2; return [k.part("dark", k.translate(k.cylinder(fr, ft, { segments: 32 }), [0, 0, -h - ft])), k.part("paint", k.translate(k.cylinder(r, long - h - ft, { segments: 32, bevel: 0.12 }), [0, 0, -long]))]; },
  C_cooler: (c) => { const k = c.kit, [r, down, high] = c.arr("body.cooler") as Vec3, inner = c.arr("body.motor")[0]!; return k.part("steel", k.translate(k.tube(r, inner - 0.02, high, { segments: 32 }), [0, 0, -down - high])); },
};
