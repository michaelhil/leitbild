// What is seen only from near: the frames and rails in the openings of the ship's side, the sockets the boxes are locked into, vents, life rafts, and the stairs, doors and ladders.
// The light version leaves this group out (spec/rig.toml [light]).
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2 } from "../../../generator/math.ts";
import { lines } from "./lib/lines.ts";
import { across, along, at, block, laid, pair, posts, railing, sixes } from "./lib/plain.ts";

/** A frame and its bars in each opening of the side, laid on the dark plate that stands for the passage behind it. */
function openings(c: Ctx): Mesh[] {
  const k = c.kit, l = lines(c), [from, to, n, long, high, z] = c.arr("side.openings") as number[], [edge, bar, out, upright] = c.arr("side.frame") as number[], w = long! + edge!, h = high! + edge!;
  const bars: Mesh[] = [...[-1, 1].flatMap((d) => [k.translate(k.box(w + edge!, edge!, out!), [0, d * h / 2, 0]), k.translate(k.box(edge!, h - edge!, out!), [d * w / 2, 0, 0])]), ...[-1, 1].map((d) => k.translate(k.box(long!, bar!, out!), [0, d * high! / 6, 0])), ...Array.from({ length: upright! }, (_, i) => k.translate(k.box(bar!, high!, out!), [long! * ((i + 1) / (upright! + 1) - .5), 0, 0]))];
  return pair(k, ...Array.from({ length: n! }, (_, i) => from! + (to! - from!) * i / (n! - 1)).flatMap((s) => bars.map((m) => laid(c, l, m, s, z!))));
}
/** A socket under each corner of a lowest box, wherever a cover or a beam carries it. */
function sockets(c: Ctx): Mesh[] {
  const [long, broad, high] = c.arr("socket.size") as number[], [len, wide] = c.arr("cargo.box") as number[], pitch = wide! + c.p("cargo.gap"), under = [...sixes(c, "hatch.covers"), ...sixes(c, "deck.stools")];
  return (c.arr("cargo.bays") as number[][]).flatMap(([s, base, rows]) => [s! + long! / 2, s! + len! - long! / 2].flatMap((x) => Array.from({ length: rows! }, (_, r) => (r - (rows! - 1) / 2) * pitch).flatMap((y) => [y - wide! / 2 + broad! / 2, y + wide! / 2 - broad! / 2])
    .filter((y) => under.some(([a, b, p, q, , top]) => Math.abs(top - base!) < .01 && x >= a && x <= b && y - broad! / 2 >= p && y + broad! / 2 <= q)).map((y) => block(c, [x - long! / 2, x + long! / 2, y - broad! / 2, y + broad! / 2, base!, base! + high!]))));
}
/** The stair behind the tower, to port: from the poop to the wheelhouse's floor, one flight a tier, to and fro between two landings, with a door at each. */
function stairs(c: Ctx): { white: Mesh[]; doors: Mesh[] } {
  const [aft, fore, inner, foot, head, outer] = c.arr("stairs.plan") as number[], [thick, side, n] = c.arr("stairs.build") as number[], [broad, tall, proud] = c.arr("stairs.door") as number[], [low] = [sixes(c, "house.blocks")[0]![4]], levels = [low, ...(c.arr("house.tiers") as number[]), c.arr("wheel.levels").at(0) as number], mid = (aft! + fore!) / 2, high = (c.arr("rails.size") as number[])[0]!, bar = (c.arr("rails.size") as number[])[1]!;
  const white: Mesh[] = [], doors: Mesh[] = [], door = (y: number, z: number) => doors.push(block(c, [fore! - proud!, fore!, y - broad! / 2, y + broad! / 2, z + .15, z + tall!]));
  door((foot! + inner!) / 2, low);
  levels.slice(1).forEach((z, i) => {
    const below = levels[i]!, out = i % 2 === 0, [y0, y1] = out ? [foot!, head!] : [head!, foot!], [a, b] = out ? [mid, fore!] : [aft!, mid], way = Math.sign(y1 - y0), lean = (z - below) / (y1 - y0);
    /** A bar that goes up with the flight, so far over its steps. */ const sloped = (over: number, deep: number, s: number, t: number) => { const line = [[y0, below + over], [y1, z + over], [y1, z + over + deep], [y0, below + over + deep]] as Vec2[]; return along(c, way > 0 ? line : line.reverse(), s, s + t); };
    white.push(sloped(-side!, side!, a, thick!), sloped(-side!, side!, b - thick!, thick!), ...Array.from({ length: n! }, (_, j) => { const y = y0 + (y1 - y0) * (j + .5) / n!; return block(c, [a + thick!, b - thick!, y - .11, y + .11, below + (y - y0) * lean - thick!, below + (y - y0) * lean]); }));
    white.push(sloped(high - bar, bar, out ? a : a, bar), sloped(high / 2, bar, a, bar));
    const [p, q] = out ? [head!, outer!] : [inner!, foot!]; white.push(block(c, [aft!, fore!, p, q, z - thick!, z]));
    white.push(...railing(c, out ? [[aft! + bar / 2, p, z], [aft! + bar / 2, q - bar / 2, z], [fore! - bar, q - bar / 2, z]] : [[aft! + bar / 2, q, z], [aft! + bar / 2, p, z]], "rails.size")); if (i < levels.length - 2) door((p + q) / 2, z);
  });
  return { white, doors };
}
/** A ladder on a mast: two uprights and the rungs between them. */
const ladder = (c: Ctx, [s, foot, head]: number[]): Mesh[] => { const [half, bar, step] = c.arr("ladder.build") as number[]; return [...[-1, 1].map((d) => block(c, [s! - bar!, s!, d * half! - bar! / 2, d * half! + bar! / 2, foot!, head!])), ...Array.from({ length: Math.floor((head! - foot!) / step!) }, (_, i) => block(c, [s! - bar!, s!, -half!, half!, foot! + (i + 1) * step! - bar!, foot! + (i + 1) * step!]))]; };

export const components: GroupModule["components"] = {
  C_side_frames: (c) => c.kit.part("hatch_grey", ...openings(c)),
  C_box_sockets: (c) => c.kit.part("deck_green", ...sockets(c), ...pair(c.kit, ...posts(c, "vents.posts", c.p("vents.round")), ...railing(c, c.arr("rails.gap") as number[][], "rails.size"), ...railing(c, c.arr("rails.well") as number[][], "rails.size"))),
  C_stairs(c) {
    const k = c.kit, { white, doors } = stairs(c), [r, long] = c.arr("rafts.size") as number[];
    const rafts = (c.arr("rafts.at") as number[][]).flatMap(([s, y, z]) => [k.translate(across(k, k.cylinder(r!, long!, { segments: c.p("rafts.round") })), at(c, s!, y! - long! / 2, z! + r! + .25)), ...[-1, 1].map((d) => block(c, [s! - r!, s! + r!, y! + d * long! / 4 - .04, y! + d * long! / 4 + .04, z!, z! + r! * .8]))]);
    return [k.part("paint_white", ...pair(k, ...white), ...rafts, ...(c.arr("ladder.at") as number[][]).flatMap((p) => ladder(c, p))), k.part("hatch_grey", ...pair(k, ...doors))];
  },
};
