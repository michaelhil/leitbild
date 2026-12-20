// The badge: a metal rim, dark enamel in it, stones of bare metal standing out of the enamel, two eyes. It lies on z = 0, upright along y.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../shared/math.ts";
import { round } from "./plain.ts";

/** So many metres high and thick. `stones` and `eyes` alone make a relief in the stuff they stand on. */
export function badge(c: Ctx, high: number, thick: number): { rim: Mesh[]; enamel: Mesh[]; stones: Mesh[]; eyes: Mesh[] } {
  const k = c.kit, half = c.arr("badge.stones") as Vec2[][], eye = c.arr("badge.eye") as Vec2[], [rim, plate] = c.arr("badge.grown") as Vec2, [low, mid, top] = c.arr("badge.raised") as Vec3, ys = half.flat().map((p) => p[1]);
  const s = high / (Math.max(...ys) - Math.min(...ys) + 2 * rim), still = (Math.max(...ys) + Math.min(...ys)) / 2, other = (o: Vec2[]): Vec2[] => o.map(([x, y]): Vec2 => [-x, y]).reverse();
  // a stone on the middle line is one stone, not two halves
  const both = (o: Vec2[]): Vec2[][] => o.filter((p) => !p[0]).length > 1 ? [[...o, ...other(o.filter((p) => p[0]))]] : [o, other(o)], sized = (o: Vec2[]): Vec2[] => o.map(([x, y]): Vec2 => [x * s, (y - still) * s]);
  const stones = half.flatMap(both).map(sized), eyes = both(eye).map(sized), all = [...stones, ...eyes], grown = (o: Vec2[], by: number) => round(o.map(([x, y]): Vec3 => [x, y, by * s]), 16), solid = (o: Vec2[], h: number, bevel = 0) => k.extrude(o, h * thick, { bevelTop: bevel });
  return { rim: all.map((o) => solid(grown(o, rim), low)), enamel: all.map((o) => solid(grown(o, plate), mid)), stones: stones.map((o) => solid(o, top, (top - mid) * thick / 2)), eyes: eyes.map((o) => solid(o, (mid + top) / 2)) };
}
/** Sets what lies on z = 0 on a face that looks the way `out`, upright, its middle at a point of it. */
export const faced = (c: Ctx, at: Vec3, out: Vec3) => (m: Mesh): Mesh => c.kit.translate(c.kit.rotate(c.kit.rotate(m, [1, 0, 0], Math.PI / 2 - Math.atan2(out[2], Math.hypot(out[0], out[1]))), [0, 0, 1], Math.atan2(out[1], out[0]) + Math.PI / 2), at);
