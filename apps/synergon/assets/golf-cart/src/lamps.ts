// The lamps, laid on the skins of nose and tail: two headlamps, each three small bright bowls on dark ground under one clear cover, and at the corners of the tail a red one with the brake lamp over it, in one dark housing.
// A lamp's own part is only what shines, because all of it is lit when the lamp is on; what holds it belongs to the body (`housed`).
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import { lattice } from "../../../generator/lattice.ts";
import type { Vec2 } from "../../../generator/math.ts";
import { dense, panel, ribbon, softRect } from "../../../generator/panels.ts";
import { TAU } from "../../../generator/skin.ts";
import { behind, shell } from "./lib/shell.ts";

type Field = [from: number, to: number, low: number, high: number, round: number];
const outline = (c: Ctx, [a, b, z0, z1, r]: Field, by = 0) => dense(softRect(a + by, z0 + by, b - by, z1 - by, r - by, c.p("fine.turn")), c.p("fine.line"));
const lens = (c: Ctx, key: string) => { const [d0, d1] = c.arr("lamps.red_out") as Vec2; return panel(outline(c, c.arr(key) as Field), behind(shell(c, "tail")), -d0, d1, { rings: 2, bevel: d1 / 3 }); };
const pair = (c: Ctx, ...m: Mesh[]) => m.flatMap((q) => [q, c.kit.mirrorY(q)]);
const eye = (c: Ctx) => { const field = c.arr("lamps.head") as Field, n = 3 * c.p("fine.turn"), z = (field[2] + field[3]) / 2; return { at: shell(c, "nose").skin, field, n, z, round: (s: number, r: number, i: number): Vec2 => [s + r * Math.cos(i / n * TAU), z + r * Math.sin(i / n * TAU)], each: c.arr("lamps.eyes") as number[], one: c.arr("lamps.eye") as [wide: number, low: number, high: number, glows: number], out: c.arr("lamps.head_out") as [deep: number, ground: number, under: number, over: number, rimOut: number, rim: number] }; };
/** What holds the lamps, on both sides: dark ground and housing, bright rims and bowls, clear covers. */
export function housed(c: Ctx): { dark: Mesh[]; bright: Mesh[]; covers: Mesh[] } {
  const { at, field, n, round, each, one: [wide, low, high], out: [deep, ground, under, over, rimOut, rim] } = eye(c), inner = outline(c, field, rim / 2), stands = c.p("lamps.frame_out");
  const bowl = (s: number) => lattice(n, 1, (i, j, side) => { const [a, b] = round(s, (j ? wide : low) + (side ? 0 : wide - low) / 3, i); return at(a, b, j ? high : ground / 2); }, { wrap: true, crease: c.p("fine.crease") });
  return {
    dark: pair(c, panel(inner, at, -deep, ground, { rings: 3 }), panel(outline(c, c.arr("lamps.frame") as Field), behind(shell(c, "tail")), -c.p("skin.sheet") / 2, stands, { rings: 3, bevel: stands / 3 })),
    bright: pair(c, ribbon(inner, rim / 2, at, -deep, rimOut, { closed: true }), ...each.map(bowl)), covers: pair(c, panel(inner, at, under, over, { rings: 3 })),
  };
}
export const components: GroupModule["components"] = {
  C_lamp_head: (c) => {
    const { at, n, z, round, each, one: [, low, , glows], out: [, ground] } = eye(c);
    const bulb = (s: number) => panel(Array.from({ length: n }, (_, i) => round(s, low, i)), (a, b, d) => at(a, b, d > ground ? d + glows * Math.max(0, 1 - ((a - s) ** 2 + (b - z) ** 2) / low ** 2) : d), ground / 2, ground + glows / 4, { rings: 3 });
    return [c.kit.part("lamp_clear", ...pair(c, ...each.map(bulb)))];
  },
  C_lamp_tail: (c) => [c.kit.part("lamp_red", ...pair(c, lens(c, "lamps.tail")))],
  C_lamp_brake: (c) => [c.kit.part("lamp_red", ...pair(c, lens(c, "lamps.brake")))],
};
