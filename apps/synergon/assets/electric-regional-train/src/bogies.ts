// The bogies' frames. The wheels are parts of their own (wheels.ts).
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { block, pair, type Six } from "./lib/plain.ts";

const frame = (n: number) => (c: Ctx) => {
  const k = c.kit, driven = (c.arr("bogie.driven") as number[])[n - 1]! > 0, blocks = (c.arr("bogie.frames") as unknown as Six[][])[driven ? 0 : 1]!, [y, r, low, high] = c.arr("bogie.springs") as [number, number, number, number];
  return k.part("under_dark", ...pair(k, ...blocks.map((b) => block(k, b)), k.translate(k.cylinder(r, high - low, { segments: c.p("bogie.corners") }), [0, y, low])));
};
export const components: GroupModule["components"] = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [`C_bogie_${n}`, frame(n)]));
