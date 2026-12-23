// The bogies' frames. The wheels are parts of their own (wheels.ts).
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { across, block, pair, type Six, type Vec2, type Vec3 } from "./lib/plain.ts";

const frame = (n: number) => (c: Ctx) => {
  const k = c.kit, driven = (c.arr("bogie.driven") as number[])[n - 1]! > 0, blocks = (c.arr("bogie.frames") as unknown as Six[][])[driven ? 0 : 1]!, [y, r, low, high] = c.arr("bogie.springs") as [number, number, number, number];
  // the caps of the axles on the outside of the frame, red where a motor drives them
  const [cap, inner, outer] = c.arr("bogie.cap") as Vec3, segments = c.p("bogie.corners"), base = (c.arr("bogie.wheelbase") as Vec2)[driven ? 0 : 1], detail = c.p("draw.detail") > 0, axle = c.p("wheel.across") / 2, caps = detail ? [1, -1].flatMap((way) => pair(k, k.translate(across(k, k.cylinder(cap, outer - inner, { segments, bevel: c.p("bogie.cap_edge") })), [way * base / 2, inner, axle]))) : [];
  // without them the block that holds the axle reaches as far out as they do
  const held = ([a, b, y0, y1, z0, z1]: Six): Six => [a, b, y0, !detail && Math.abs(a + b) / 2 > base / 2 - cap && a * b > 0 && z0 < axle && z1 > axle ? outer : y1, z0, z1];
  const dark = k.part("under_dark", ...pair(k, ...blocks.map((b) => block(k, held(b))), k.translate(k.cylinder(r, high - low, { segments: c.p("bogie.corners") }), [0, y, low])), ...(driven ? [] : caps));
  return driven && caps.length ? [dark, k.part("lamp_red", ...caps)] : dark;
};
export const components: GroupModule["components"] = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [`C_bogie_${n}`, frame(n)]));
