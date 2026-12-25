// The floor: plywood on steel cross members between the bottom side rails.
import type { GroupModule } from "../../../generator/assemble.ts";
import { block, outline } from "./box.ts";

export const components: GroupModule["components"] = {
  C_floor: (c) => {
    const { hx, hy, fl, side, under } = outline(c), { kit } = c, [lw, lh] = c.arr("box.bottom_rail") as number[], [wide, tall, pitch] = c.arr("floor.member") as number[], thick = c.p("floor.board"), [apart, open] = c.arr("pocket.size") as number[];
    const y = hy - side - lw!, x = hx - fl, high = lh! - thick, n = Math.floor((2 * x - wide!) / pitch!), from = -(n * pitch!) / 2;
    // no member stands where a fork goes through
    const clear = (m: number) => !c.p("pocket.count") || Math.abs(Math.abs(m) - apart! / 2) > (open! + wide!) / 2, places = Array.from({ length: n + 1 }, (_, i) => from + i * pitch!).filter(clear);
    const members = places.map((m) => block(c, [m - wide! / 2, -y, Math.max(under, high - tall!)], [m + wide! / 2, y, high]));
    return [kit.part("floor_wood", block(c, [-x, -y, high], [x, y, lh!])), kit.part("under_steel", ...members)];
  },
};
