// Water as it is drawn: pieces behind the cut that slide over one another as the level sinks, and beads that show which way it runs. Sizes are in params/water.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { arcBlock, web } from "../../../generator/lattice.ts";
import { middle } from "./lib/grid.ts";

const FINE = 48, NARROW = 2, ROUND = 24;
/** A flat sheet of water behind the cut, seen square on: an outline of x and z whose front stands at `y`. */
const sheet = (c: Ctx, outline: Vec2[], y: number, t: number): Mesh => c.kit.translate(web(outline, t), [0, y + t / 2, 0]);
const field = (x0: number, x1: number, z0: number, z1: number): Vec2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
/** The water that never sinks: between the two plates under the fuel, and in the round bottom, in two halves round the plate of the foot. */
function bottom(c: Ctx): Mesh[] {
  const [y, t, z0, z1] = c.arr("water.under") as [number, number, number, number], [gapTop, under, seam, off] = c.arr("water.bowl") as [number, number, number, number], [gap] = c.arr("water.gap") as Vec2, x = (c.arr("water.beside") as Vec3)[2], [rd, d0, d1] = c.arr("foot.disc") as Vec3;
  const r = c.p("shell.inside") / 2 - off, zb = c.p("shell.bowl"), wide = (z: number) => Math.sqrt(r * r - (z - zb) ** 2), side = (from: number, to: number): Vec2[] => Array.from({ length: ROUND + 1 }, (_, i) => { const a = Math.asin((from - zb) / r), b = Math.asin((to - zb) / r), q = a + (b - a) * i / ROUND; return [r * Math.cos(q), zb + r * Math.sin(q)]; });
  const right = side(seam, gapTop), low = side(zb - r, seam), left = (o: Vec2[]): Vec2[] => o.map(([p, z]): Vec2 => [-p, z]).reverse(), n = rd + off, w = wide(seam);
  const upper: Vec2[] = [[n, seam], ...right, [gap, gapTop], [gap, under], [-gap, under], [-gap, gapTop], ...left(right), [-n, seam], [-n, d1 + off], [n, d1 + off]];
  const lower: Vec2[] = [...low, [n, seam], [n, d0 - off], [-n, d0 - off], [-n, seam], [-w, seam], ...left(low).slice(1, -1)];
  return [field(-x, x, z0, z1), upper, lower].map((o) => sheet(c, o, y, t));
}
/** Where the pieces that move end: some up to the middle height, the others up to the highest level; and where the first begins. */
const ends = (c: Ctx): number[] => { const [under, over] = c.arr("water.pieces") as Vec2, low = -c.p("water.low"), mid = c.p("water.middle"), high = c.p("water.full"); return [...Array.from({ length: under + 1 }, (_, i) => low + (mid - low) * i / under), ...Array.from({ length: over }, (_, i) => mid + (high - mid) * (i + 1) / over)]; };
/** Piece `i` from below. The lowest never moves; the highest is drawn under a level of 0, because its joint is the level; the others at their highest place.
 *  Blue on the way down, in the gap between vessel and barrel; paler on the way up: beside the fuel, and on the barrel's inner wall. */
const piece = (i: number) => (c: Ctx) => {
  const k = c.kit, at = ends(c), n = at.length - 1, top = at[i]!, z0 = at[Math.max(0, i - 1)]!, drop = i === n ? top : 0, [ri, ro] = c.arr("water.gap") as Vec2, [left, right, wide, step] = c.arr("water.slices") as [number, number, number, number], foot = (c.arr("water.bowl") as number[])[0]!;
  const down = (a: number, from = i ? z0 : foot, to = top, out = ro) => arcBlock(ri, out, from, to, a, a + wide, NARROW), [r, thin, apart] = c.arr("water.sheet") as Vec3, end = c.p("water.ends"), from = Math.max(z0, c.p("water.above"));
  const [x0, x1, x2] = c.arr("water.beside") as Vec3, [y, t, back] = c.arr("water.layers") as Vec3, inner = top > c.p("water.middle") ? x1 : x0, floor = i ? z0 : (c.arr("baffle.wall") as number[])[2]!, sides = [field(inner, x2, floor, top), field(-x2, -inner, floor, top)].map((o) => sheet(c, o, y + i * back, t));
  // over the middle height on the outlet side the pieces begin behind the sleeve; they reach further out there, up to the step in the vessel, so that the gap is as full as on the other side
  const [beyond, brim] = c.arr("water.beyond") as Vec2, aside = right + (i - (c.arr("water.pieces") as Vec2)[0] - 1) * step, outlet = top > c.p("water.middle") ? [down(aside, z0, Math.min(top, brim), beyond), ...(top > brim ? [down(aside, brim, top)] : [])] : [down(left + i * step)];
  const parts: [string, Mesh[]][] = [["water_down", [down(Math.PI - left - i * step - wide), ...outlet, ...(i ? [] : bottom(c))]], ["water_up", [...sides, ...(top > from ? [arcBlock(r - i * apart - thin, r - i * apart, from, top, end, Math.PI - end, FINE)] : [])]]];
  if (i === n) { const [q0, q1, flat] = c.arr("water.top") as Vec3, [a0, a1] = c.arr("water.top_arc") as Vec2; parts.push(["water_top", [arcBlock(q0, q1, top - flat, top, end, Math.PI - end, FINE), arcBlock(ri, ro, top - flat, top, a0, a1, FINE)]]); }
  return parts.map(([name, m]) => k.part(name, ...m.map((q) => k.translate(q, [0, 0, -drop - (i ? c.p("water.skim") : 0)]))));
};
/** A row of beads from one height upwards. */
const row = (c: Ctx, at: Vec3, n: number) => { const k = c.kit, one = k.sphere(c.p("beads.radius"), { segments: c.p("beads.sides") }); return k.part("bead_white", ...Array.from({ length: n }, (_, i) => k.translate(one, [at[0], at[1], at[2] + i * c.p("beads.apart")]))); };

export const components: GroupModule["components"] = {
  C_water_0: piece(0), C_water_1: piece(1), C_water_2: piece(2), C_water_3: piece(3), C_water_4: piece(4), C_water_5: piece(5),
  C_beads_down: (c) => row(c, c.arr("beads.down") as Vec3, (c.arr("beads.count") as Vec2)[0]),
  C_beads_up: (c) => { const [, y, z] = c.arr("beads.up") as Vec3, [x] = middle(c, c.arr("core.slot") as Vec2); return row(c, [x, y, z], (c.arr("beads.count") as Vec2)[1]); },
};
