// The frame of a damper, which the first one and the three in outline share. Sizes: params/damper.toml.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import type { Vec2 } from "../../../../generator/math.ts";
import { TAU, pierced } from "../../../../generator/skin.ts";
import { HAND, block, look } from "./shapes.ts";

/** Four plates round the opening; with `holes` the two upright ones let the axle through. */
export function frame(c: Ctx, holes: boolean): Mesh {
  const { k, gap } = look(c), [x0, x1] = c.arr("damper.x") as Vec2, [hi, ho] = c.arr("damper.half") as Vec2, [xm, z] = c.arr("damper.axis") as Vec2, r = c.p("damper.hole"), t = ho - hi;
  // the upright plate lies flat first: its height along Y
  const flat = pierced(k, [[x0 - xm, -hi], [x1 - xm, -hi], [x1 - xm, hi], [x0 - xm, hi]], holes ? [Array.from({ length: HAND }, (_, i): Vec2 => [r * Math.cos(i / HAND * TAU), r * Math.sin(i / HAND * TAU)])] : [], t);
  const side = (y: number) => k.translate(k.rotate(flat, [1, 0, 0], TAU / 4), [xm, y + t, z]);
  return k.merge(block(k, x0, x1, -ho, ho, z - ho, z - hi - gap), block(k, x0, x1, -ho, ho, z + hi + gap, z + ho), side(-ho), side(hi));
}
