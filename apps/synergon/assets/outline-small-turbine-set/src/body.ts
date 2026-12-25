// The turbine set of one unit of LFR-01 in outline. Numbers: params/body.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { crate, hood, lying } from "../../../generator/outline.ts";
export const components: GroupModule["components"] = {
  C_turbine: (c) => { const k = c.kit, [z] = c.arr("body.shaft") as Vec2, [x, long, r] = c.arr("body.turbine") as Vec3; return [k.part("lagging", lying(k, [[-long / 2, r], [-long / 4, r], [long / 2 - r / 3, r * 0.65], [long / 2, r * 0.4]], z, 36, [x, 0])), k.part("dark", crate(k, [x, 0, 0], [long * 0.7, r * 1.2, r / 2]))]; },
  C_exhaust: (c) => { const k = c.kit, [x, long, half, up] = c.arr("body.exhaust") as [number, number, number, number]; return [k.part("casing_blue", hood(k, x, long, half, 0, up)), k.part("dark", k.translate(k.cylinder(half / 5, half / 16, { segments: 20 }), [x, 0, up + half]))]; },
  C_generator: (c) => { const k = c.kit, [z] = c.arr("body.shaft") as Vec2, [x, long, r] = c.arr("body.generator") as Vec3, [ex, el, er] = c.arr("body.exciter") as Vec3; return [k.part("casing_grey", lying(k, [[-long / 2, r * 0.8], [-long / 2 + r / 6, r], [long / 2 - r / 6, r], [long / 2, r * 0.8]], z, 40, [x, 0]), lying(k, [[-el / 2, er], [el / 2, er]], z, 28, [ex, 0])), k.part("dark", crate(k, [x, 0, 0], [long * 0.9, r * 1.7, z - r * 0.8]))]; },
  C_shaft: (c) => { const k = c.kit, [z, r] = c.arr("body.shaft") as Vec2, xs = c.arr("body.bearings"), [l, w, h] = c.arr("body.bearing") as Vec3; return [k.part("lagging", lying(k, [[xs.at(-1)!, r], [xs[0]!, r]], z)), k.part("dark", ...xs.map((x: number) => crate(k, [x, 0, 0], [l, w, h], l / 10)))]; },
};
