// The passive cooler of LD-01 in outline: a bundle of tubes in the water tank that takes the heat of the shut-down reactor away without a pump. A few of its 689 tubes are drawn. Numbers: params/body.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
export const components: GroupModule["components"] = {
  C_heads: (c) => { const k = c.kit, [low, high, r, long] = c.arr("body.heads") as [number, number, number, number]; return k.part("steel", ...[low, high].map((z) => k.translate(k.rotate(k.cylinder(r, long, { segments: 24, bevel: r / 4 }), [1, 0, 0], Math.PI / 2), [-1.3, long / 2, z]))); },
  C_tubes: (c) => { const k = c.kit, [low, high] = c.arr("body.heads") as Vec2, [r, step, layers] = c.arr("body.tube") as Vec3, n = c.p("body.row"), reach = c.p("body.reach"), b = 0.3; return k.part("warm", ...Array.from({ length: layers }, (_, j) => { const x = -1.3 + reach - j * step, up = high - j * step * 0.15, down = low + j * step * 0.15; return Array.from({ length: n }, (_, i) => { const y = (i - (n - 1) / 2) * step; return k.tubePath([[-1.3, y, up], [x - b, y, up], [x, y, up - b], [x, y, down + b], [x - b, y, down], [-1.3, y, down]], r, { segments: 6 }); }); }).flat()); },
  C_frame: (c) => { const k = c.kit, [w, h] = c.arr("body.frame") as Vec2, y = c.arr("body.heads")[3]! / 2 + 0.15; return k.part("dark", ...[-1.3, 1.35].flatMap((x) => [-y, y].map((v) => k.translate(k.box(w, w, h), [x, v, 0]))), ...[-y, y].map((v) => k.translate(k.box(2.65 + w, w, w), [0.025, v, h - w]))); },
};
