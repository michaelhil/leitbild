// What turns, but for boom and cab: the deck with the machinery house, the counterweight behind it, and the frame that carries the sheaves of the boom's ropes.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { across, lug, rod, slab, stand } from "../../quay-gantry-crane/src/lib/steel.ts";

const both = [1, -1], mid = (w: number): Vec2 => [-w / 2, w / 2];
/** The two plates that hold the boom's foot, with their pins, standing on `floor`. The boom's own plates turn inside them. */
export function footPlates(c: Ctx, floor: number): { plates: Mesh[]; pins: Mesh[] } {
  const { kit: k } = c, [fx, fz] = c.arr("boom.foot") as Vec2, [fy, ft, fr] = c.arr("boom.foot_eye") as number[], [pr, pt] = c.arr("boom.pin") as Vec2, e = c.p("fine.eye"), plates: Mesh[] = [], pins: Mesh[] = [];
  for (const s of both) {
    const y = fy! + ft! / 2 + pt; plates.push(k.translate(k.rotate(lug(k, fr!, pr, fz - floor, [-2 * fr!, 2 * fr!], s * y, pt, e), [0, 1, 0], Math.PI / 2), [fx, 0, fz]));
    pins.push(across(k, fx, fz, s > 0 ? [fy! - ft! / 2 - pt / 2, y + pt] : [-y - pt, -fy! + ft! / 2 + pt / 2], pr, e));
  }
  return { plates, pins };
}
/** A block with its upright edges cut off. */
export const chamfered = (c: Ctx, [x0, x1, half, z0, z1, cut]: number[]): Mesh => { const a = cut!, o: Vec2[] = [[x0! + a, -half!], [x1! - a, -half!], [x1!, -half! + a], [x1!, half! - a], [x1! - a, half!], [x0! + a, half!], [x0!, half! - a], [x0!, -half! + a]]; return c.kit.translate(c.kit.extrude(o, z1! - z0!), [0, 0, z0!]); };

export const components: GroupModule["components"] = {
  C_house: (c) => {
    const { kit: k } = c, [d0, d1, dy, dz0, dz1] = c.arr("upper.deck") as number[], h = c.arr("upper.house") as number[], roof = c.arr("upper.roof") as Vec2, { plates, pins } = footPlates(c, dz1!), dark: Mesh[] = [], [oy, ow, of, oh, ot] = c.arr("upper.door") as number[];
    dark.push(slab(k, [h[1]!, h[1]! + ot!], [oy! - ow! / 2, oy! + ow! / 2], [dz1! + of!, dz1! + of! + oh!]));
    if (c.p("fine.detail")) for (const [x, z, w, high, t] of c.arr("upper.windows") as number[][]) for (const s of both) dark.push(slab(k, [x! - w! / 2, x! + w! / 2], s > 0 ? [h[2]!, h[2]! + t!] : [-h[2]! - t!, -h[2]!], [z!, z! + high!]));
    return [k.part("steel_pale", slab(k, [d0!, d1!], mid(2 * dy!), [dz0!, dz1!]), chamfered(c, [h[0]! - roof[0], h[1]! + roof[0], h[2]! + roof[0], h[4]!, h[4]! + roof[1], h[5]!]), ...plates), k.part("paint_house", chamfered(c, h)), k.part("steel_dark", ...pins, ...dark)];
  },
  C_counterweight: (c) => c.kit.part("rail_orange", chamfered(c, c.arr("upper.counterweight") as number[])),
  C_frame: (c) => {
    const { kit: k } = c, feet = c.arr("frame.feet") as Vec2, [half, top, r, lace] = c.arr("frame.post") as number[], [fx, fz] = c.arr("ropes.frame") as Vec2, base = (c.arr("upper.house") as number[])[4]! + (c.arr("upper.roof") as Vec2)[1], n = c.p("fine.small"), [sr, st, lane] = c.arr("boom.sheave") as number[], [hx, hz] = c.arr("frame.head") as Vec2, steel: Mesh[] = [], dark: Mesh[] = [], high = fz - sr! - hz;
    const at = (x: number, s: number, u: number): Vec3 => [x + (fx - x) * u, s * (half! + (top! - half!) * u), base + (high - base) * u], bays = c.arr("frame.bays") as number[];
    for (const s of both) {
      for (const x of feet) steel.push(stand(k, at(x, s, 0), at(x, s, 1), r!, c.p("fine.round")));
      bays.forEach((u, i) => { const [a, b] = feet; steel.push(rod(k, at(a, s, u), at(b, s, u), lace!, n)); if (i) steel.push(rod(k, at(i % 2 ? a : b, s, bays[i - 1]!), at(i % 2 ? b : a, s, u), lace!, n)); });
      steel.push(slab(k, [fx - hx / 2, fx + hx / 2], s > 0 ? [lane! + st!, lane! + 2 * st!] : [-lane! - 2 * st!, -lane! - st!], [high - hz, fz + sr!]));
      dark.push(across(k, fx, fz, [s * lane! - st! / 2, s * lane! + st! / 2], sr!, c.p("fine.round")), stand(k, [c.p("frame.winch"), s * lane!, base], [fx - sr! - st!, s * lane!, fz], (c.arr("ropes.wire") as Vec3)[0], n));
    }
    for (const u of bays) for (const x of feet) steel.push(rod(k, at(x, 1, u), at(x, -1, u), lace!, n));
    steel.push(slab(k, [fx - hx / 2, fx + hx / 2], mid(2 * top! + 2 * r!), [high - hz, high])); dark.push(across(k, fx, fz, [-lane! - st!, lane! + st!], sr! / 5, n));
    return [k.part("steel_pale", ...steel), k.part("steel_dark", ...dark)];
  },
};
