// A block of the same thing laid by one statement: a yard of boxes, a row of reels, a run of fence. The same statement always gives the same block.
import { hash } from "./region.ts";

/** `long` m along the part's own x, `wide` along its y; stacks of `tiers` or one or two less, in a share `fill` of the places; m between units along and across, along also a little under nought: a fence whose bays share a post. */
export interface Block { long: number; wide: number; tiers: number; fill: number; seed: number; gap?: readonly [along: number, across: number] }
/** A component's own box about the point it is placed by, m. */
export interface Box { min: readonly [number, number]; max: readonly [number, number]; high: number }
/** Where the point a unit is placed by goes, m from the block's middle, z over the ground; `k`: its own number. */
export interface Laid { x: number; y: number; z: number; k: number }
/** What a seed says of a unit's number, from 0 to 1; `q`: which of its questions. */
const luck = (seed: number, k: number, q: number) => hash(seed * 7919 + 13, k * 31 + 7, q);
/** How many units go along and across: as many as fit; a hundredth of a metre is forgiven. */
export function fits({ min, max }: Box, { long, wide, gap = [0, 0] }: Block): [number, number] { const n = (room: number, one: number, between: number) => Math.floor((room + between + .01) / (one + between)); return [n(long, max[0] - min[0], gap[0]), n(wide, max[1] - min[1], gap[1])]; }
export function laid(box: Box, block: Block): Laid[] {
  const { min, max, high } = box, { tiers, fill, seed, gap = [0, 0] } = block, [across, deep] = [max[0] - min[0] + gap[0], max[1] - min[1] + gap[1]], [n, m] = fits(box, block), slots = Array.from({ length: n * m }, (_, k) => k);
  // the share is kept to the last unit: the places the seed likes best are taken
  const taken = [...slots].sort((a, b) => luck(seed, a, 0) - luck(seed, b, 0) || a - b).slice(0, Math.round(fill * slots.length)).sort((a, b) => a - b), out: Laid[] = [];
  for (const k of taken) { const i = k % n, j = Math.floor(k / n), x = (i - (n - 1) / 2) * across - (min[0] + max[0]) / 2, y = (j - (m - 1) / 2) * deep - (min[1] + max[1]) / 2, stack = Math.max(1, tiers - Math.floor(luck(seed, k, 1) * 3)); for (let t = 0; t < stack; t++) out.push({ x, y, z: t * high, k: k * 16 + t }); }
  return out;
}
/** One of a list for a unit, by the seed. */
export const picked = <T>(list: readonly T[], seed: number, k: number): T => list[Math.min(list.length - 1, Math.floor(luck(seed, k, 2) * list.length))]!;
