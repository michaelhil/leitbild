// The air as it is drawn: flat arrows, one step apart, so that a run can move them by one step and begin again. Sizes: params/air.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU } from "../../../generator/skin.ts";
import { arrow, look } from "./lib/shapes.ts";

const UP = TAU / 4, DOWN = -TAU / 4, LEFT = TAU / 2, RIGHT = 0;
/** `n` arrows, each one step farther along `next` than the last, the first at (x, z), standing `y` behind the cut. */
function row(c: Ctx, [x, z, wide, long]: number[], n: number, dir: number, next: Vec2, y: number): Mesh {
  const { k } = look(c), step = c.p("arrows.step"), one = arrow(k, wide!, long!, c.p("arrows.notch"), c.p("arrows.thick"), dir);
  return k.merge(...Array.from({ length: n }, (_, i) => k.translate(one, [x! + i * step * next[0], y, z! + i * step * next[1]] as Vec3)));
}
/** Columns of arrows round the vessel that rise; every other column stands half a step higher. */
function rising(c: Ctx, heights: number[]): Mesh {
  const { k } = look(c), r = c.p("rising.r"), [wide, long] = c.arr("rising.size") as Vec2, [first, each] = c.arr("rising.angles") as Vec2, step = c.p("arrows.step"), one = arrow(k, wide, long, c.p("arrows.notch"), c.p("arrows.thick"), UP);
  return k.merge(...Array.from({ length: c.p("rising.columns") }, (_, i) => heights.map((z) => k.rotate(k.translate(one, [0, -r, z + (i % 2) * step / 2]), [0, 0, 1], first + i * each + TAU / 4))).flat());
}

export const components: GroupModule["components"] = {
  // these two stand in the frame of the first cold duct, in its middle
  C_air_in(c) { const n = c.arr("arrows.inwards_count") as number[]; return c.kit.part("air_cold", ...(c.arr("arrows.inwards") as unknown as number[][]).map((r, i) => row(c, r, n[i]!, LEFT, [1, 0], 0))); },
  C_air_duct(c) { return c.kit.part("air_cold", row(c, c.arr("arrows.duct") as number[], c.p("arrows.duct_count"), DOWN, [0, 1], 0)); },
  C_air_down(c) { const [x, ...rest] = c.arr("arrows.down") as number[], n = c.p("arrows.down_count"), y = c.p("arrows.front"); return c.kit.part("air_cold", row(c, [x!, ...rest], n, DOWN, [0, 1], y), row(c, [-x!, ...rest], n, DOWN, [0, 1], y)); },
  C_air_right(c) { return c.kit.part("air_cold", row(c, c.arr("arrows.under") as number[], c.p("arrows.under_count"), LEFT, [1, 0], c.p("arrows.front"))); },
  C_air_left(c) { const [x, ...rest] = c.arr("arrows.under") as number[]; return c.kit.part("air_cold", row(c, [-x!, ...rest], c.p("arrows.under_count"), RIGHT, [-1, 0], c.p("arrows.front"))); },
  C_air_low(c) { return c.kit.part("air_low", rising(c, c.arr("rising.low") as number[])); },
  C_air_middle(c) { return c.kit.part("air_middle", rising(c, c.arr("rising.middle") as number[])); },
  C_air_high(c) { return c.kit.part("air_high", rising(c, c.arr("rising.high") as number[])); },
  C_air_out(c) { const [x, ...rest] = c.arr("arrows.out") as number[]; return c.kit.part("air_high", row(c, [-x!, ...rest], c.p("arrows.out_count"), LEFT, [-1, 0], c.p("arrows.front"))); },
  C_air_stack(c) { return c.kit.part("air_high", row(c, [c.p("stack.x"), ...(c.arr("arrows.stack") as number[])], c.p("arrows.stack_count"), UP, [0, 1], c.p("arrows.front"))); },
};
