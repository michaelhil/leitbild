// The wires that hold the mast at its sides and from astern, and the mainsheet as three rods that slide in one another. The forestay is the rig's (src/rig.ts).
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { hullOf, mastOf } from "./lib/boat.ts";
import { hull } from "./lib/hull.ts";

/** A block of the mainsheet, its middle this far along the rod. */
const block = (c: Ctx, at: number) => { const [long, wide, thick] = c.arr("sheet.block") as Vec3; return c.kit.part("metal_dark", c.kit.translate(c.kit.roundedBox(wide, thick, long, thick / 3, { segments: 2 }), [0, 0, at - long / 2])); };
/** One rod of the mainsheet along the node's z; each next one a little thinner, so that they do not shimmer where they lie in one another. */
const rod = (thinner: number) => (c: Ctx) => { const [long, r] = c.arr("sheet.part") as Vec2; return c.kit.part("rope_white", c.kit.cylinder(r * (1 - thinner / 8), long, { segments: 6 })); };

export const components: GroupModule["components"] = {
  C_rigging: (c) => {
    const k = c.kit, m = mastOf(c), s = hull(hullOf(c)), r = c.p("stays.wire"), [, wide] = c.arr("mast.section") as Vec2, [low, high] = c.arr("mast.spreaders") as number[][], [upper, lower] = c.arr("stays.chain") as Vec2[], [aft, behind, fork, apart] = c.arr("stays.back") as [number, number, number, number];
    const wire = (line: Vec3[]) => k.tubePath(line, r, { segments: 5 }), deck = ([x, y]: Vec2, side: number): Vec3 => [x, side * y, s.deck(x, y)], stern = (aft * c.p("hull.length")) / 2, hounds = m.along(c.p("mast.hounds")), under = 2 * wide;
    const sides: Mesh[] = [1, -1].flatMap((side) => {
      const tip = ([at, back, out]: number[]) => m.at(at!, back!, side * out!);
      return [wire([deck(upper!, side), tip(low!), tip(high!), m.at(hounds, 0, side * wide)]), wire([deck(lower!, side), m.at(low![0]! - under, 0, side * wide)]), wire([tip(low!), m.at(high![0]! - under, 0, side * wide)])];
    });
    // the backstay forks above the open stern, a leg to the deck on each side
    const head = m.at(m.length, behind, 0), low0 = s.deck(stern, 0), share = (fork - low0) / (head[2] - low0), knot: Vec3 = [stern + (head[0] - stern) * share, 0, fork];
    const [x, z, thick] = c.arr("sheet.foot") as Vec3, [sole] = c.arr("pit.levels") as number[], post = k.translate(k.cylinder(thick, z - sole!, { segments: 10, radiusTop: thick / 2 }), [x, 0, sole!]);
    return k.part("metal_bright", sides, post, wire([head, knot, deck([stern, apart], 1)]), wire([knot, deck([stern, apart], -1)]));
  },
  C_mainsheet_lower: (c) => [rod(0)(c), block(c, (c.arr("sheet.block") as Vec3)[0] / 2)],
  C_mainsheet_middle: rod(1),
  C_mainsheet_upper: (c) => [rod(2)(c), block(c, (c.arr("sheet.part") as Vec2)[0] - (c.arr("sheet.block") as Vec3)[0] / 3)],
};
