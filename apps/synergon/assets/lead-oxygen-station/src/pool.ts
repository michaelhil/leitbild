// The whole pool, smaller, so that one sees where the two stations stand and which third of the lead stands still. It is made in its true size, heights from the top of the lid, and then made
// smaller; its node stands where it belongs. Behind the cut, and no part of the station. Sizes: params/pool.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { arc, back, bar, behind, plate, slab, SMALL, smaller, upright, wall, word } from "./lib/shapes.ts";

export const components: GroupModule["components"] = {
  C_pool(c: Ctx) {
    const k = c.kit, n = c.p("pool.scale"), [ri, ro, bend, low] = c.arr("pool.vessel") as number[], [lr, deep, under] = c.arr("pool.lid") as Vec3, [bi, bo, foot] = c.arr("pool.barrel") as Vec3, [cold, hot, still] = c.arr("pool.levels") as Vec3, [f0, f1] = c.arr("pool.core") as Vec2, [y0, y1] = c.arr("pool.sheet") as Vec2;
    const [at, r, end] = c.arr("pool.station") as Vec3, [sr, tip, dot, off] = c.arr("pool.sensor") as number[], [px, pt] = c.arr("pool.plug_sensor") as Vec2, words = c.arr("pool.words") as Vec3, thick = ro! - ri!, g = n * c.p("look.gap");
    // the round bottom, from the middle out: a flat curve
    const curve = (r0: number, z0: number): Vec2[] => Array.from({ length: SMALL + 1 }, (_, i): Vec2 => { const a = i / SMALL * Math.PI / 2; return [r0 * Math.sin(a), bend! - (bend! - z0) * Math.cos(a)]; });
    const vessel = [...curve(ro!, low! - thick), [ro!, under - g] as Vec2, [ri!, under - g] as Vec2, ...curve(ri!, low!).reverse()], sheet = (a: Vec2, b: Vec2): Mesh => slab(k, [a[0], y0, a[1]], [b[0], y1, b[1]]), part = (colour: string, ...m: Mesh[]) => k.part(colour, ...behind(c, ...m.map((x) => smaller(x, n))));
    const inside = ri! - g, both = [-1, 1], side = (s: number, z0: number, z1: number) => sheet([Math.min(s * bo, s * inside), z0], [Math.max(s * bo, s * inside), z1]), size = n * c.p("letters.names");
    const bottom = curve(inside, low! + g), dish = upright(k, [...bottom.slice().reverse().map(([x, z]): Vec2 => [-x, z]), ...bottom.slice(1)], y0, y1);
    const stick = (x: number, q: number, z: number, y: number) => bar(k, q, z, -under / 2, [x, y], SMALL / 2), spot = (x: number, z: number, y: number) => k.translate(k.sphere(dot!, { segments: SMALL }), [x, y, z]), near = y0 - r - 2 * g, front = y0 - dot! - g;
    return [part("lid_steel", plate(k, arc(lr), under, 0)), part("guard_steel", back(k, vessel), wall(k, bi, bo, foot, under - g)), part("lead_warm", ...both.map((s) => side(s, still + g, cold))),
      part("lead_cold", ...both.map((s) => side(s, bend! + g, still)), dish), part("lead_hot", sheet([-bi + g, f1 + g], [bi - g, hot])), part("heater_red", sheet([-bi + g, f0], [bi - g, f1])),
      part("doser_steel", ...both.map((s) => stick(s * at, r, end, near))), part("wire_grey", ...both.map((s) => stick(s * at + off!, sr!, tip!, front)), ...both.map((s) => stick(s * px, sr!, pt, front))), part("pointer_yellow", ...both.flatMap((s) => [spot(s * at + off!, tip!, front), spot(s * px, pt, front)])),
      part("ink", ...both.flatMap((s) => word(c, "STILL", s * (bo + ri!) / 2, y0, words[0], size * 5 / 6)), ...word(c, "PUMPED", 0, y0, words[1], size)), k.part("ink", ...["A THIRD", "STANDS STILL"].flatMap((s, i) => word(c, s, 0, y0 / n, words[2] / n - i * (c.arr("breaks.words") as Vec2)[1], c.p("letters.names"))))];
  },
};
