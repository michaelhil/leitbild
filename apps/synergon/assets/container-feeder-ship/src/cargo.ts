// The boxes on deck, in two parts that share no box: the lower tiers, which a half-full deck carries, and the tiers a full deck adds on them.
// Both drawn are the full deck, the lower ones alone the half-full one, neither the empty one. A box's colour follows from its place alone.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import { mid } from "./lib/plain.ts";

const COLOURS = ["box_rust", "box_blue", "box_ochre", "box_grey", "box_white"];
/** The boxes of every stack from the tier one list names up to the tier the other names; no list: from the lowest. */
const tiers = (to: string, above?: string) => (c: Ctx) => {
  const k = c.kit, [long, broad, high] = c.arr("cargo.box") as number[], pitch = broad! + c.p("cargo.gap"), pattern = c.arr("cargo.pattern") as number[], [byBay, byRow, byTier] = c.arr("cargo.turn") as number[];
  const of: Mesh[][] = COLOURS.map(() => []), one = k.box(long!, broad!, high! - c.p("cargo.seam")), count = (key: string, bay: number, less: number) => Math.max((c.arr(key) as number[])[bay]! - less, 0);
  (c.arr("cargo.bays") as number[][]).forEach(([s, base, rows, less], bay) => { for (let row = 0; row < rows!; row++) { const lower = row === 0 || row === rows! - 1 ? less! : 0;
    for (let tier = above ? count(above, bay, lower) : 0; tier < count(to, bay, lower); tier++) of[pattern[(bay * byBay! + row * byRow! + tier * byTier!) % pattern.length]!]!.push(k.translate(one, [s! + long! / 2 - mid(c), (row - (rows! - 1) / 2) * pitch, base! + tier * high!])); } });
  return COLOURS.flatMap((m, i) => of[i]!.length ? [k.part(m, ...of[i]!)] : []);
};
export const components: GroupModule["components"] = { C_boxes_lower: tiers("cargo.part"), C_boxes_upper: tiers("cargo.full", "cargo.part") };
