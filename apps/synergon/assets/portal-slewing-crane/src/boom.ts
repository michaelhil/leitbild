// The lattice boom of the two slewing cranes, drawn level from its foot at the origin; J_boom raises it. Its chords (three or four) and how wide and deep it is along its
// length are numbers of each crane's params/boom.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { across, lug, rod, slab } from "../../quay-gantry-crane/src/lib/steel.ts";

const mirrored = (s: number, from: number, to: number): Vec2 => s > 0 ? [from, to] : [-to, -from];
/** Where chord `i` runs at `s` (a share of the boom's length). */
export function chordAt(c: Ctx, i: number, s: number): Vec3 {
  const shape = c.arr("boom.shape") as number[][], [y, z] = (c.arr("boom.chords") as Vec2[])[i]!, j = Math.max(1, shape.findIndex((p) => p[0]! >= s)), a = shape[j - 1]!, b = shape[j]!, t = (s - a[0]!) / (b[0]! - a[0]!);
  return [s * c.p("boom.length"), y * (a[1]! + (b[1]! - a[1]!) * t), z * (a[2]! + (b[2]! - a[2]!) * t)];
}
export const components: GroupModule["components"] = {
  C_boom: (c) => {
    const { kit: k } = c, shape = c.arr("boom.shape") as number[][], chords = (c.arr("boom.chords") as Vec2[]).map((_, i) => i), [rc, rl] = c.arr("boom.bar") as Vec2, n = c.p("boom.bays"), long = c.p("boom.length"), s0 = shape[0]![0]!, s1 = shape.at(-1)![0]!, round = c.p("fine.round"), small = c.p("fine.small");
    const steel: Mesh[] = [], dark: Mesh[] = [], at = (i: number, j: number) => chordAt(c, i, s0 + ((s1 - s0) * j) / n);
    for (const i of chords) {
      shape.slice(1).forEach((p, j) => steel.push(rod(k, chordAt(c, i, shape[j]![0]!), chordAt(c, i, p[0]!), rc, round)));
      const next = (i + 1) % chords.length;
      for (let j = 0; j < n; j++) steel.push(rod(k, at(i, j + (j % 2)), at(next, j + 1 - (j % 2)), rl, small));
      if (c.p("fine.detail")) for (let j = 0; j <= n; j++) steel.push(rod(k, at(i, j), at(next, j), rl, small));
    }
    // foot: a plate a side with its eye, joined by a tube; head: two cheeks with the hoist's sheaves and, over them, those the frame's ropes hold
    const [fy, ft, fr, fd] = c.arr("boom.foot_eye") as number[], [pr] = c.arr("boom.pin") as Vec2, [h0, h1, hy, ht, z0, z1] = c.arr("boom.head") as number[], [sr, st, lane] = c.arr("boom.sheave") as number[], [ux, uz] = c.arr("ropes.head") as Vec2, e = c.p("fine.eye");
    for (const s of [1, -1]) {
      steel.push(lug(k, fr!, pr + c.p("boom.gap"), s0 * long + fr!, [-fd!, fd!], s * fy!, ft!, e), slab(k, [h0!, h1!], mirrored(s, hy! - ht!, hy!), [z0!, z1!]));
      for (const [x, z] of [[long, 0], [ux, uz]] as Vec2[]) dark.push(across(k, x, z, [s * lane! - st! / 2, s * lane! + st! / 2], sr!, round));
    }
    steel.push(across(k, s0 * long, 0, [-fy!, fy!], fd!, small), slab(k, [h0!, h0! + ht!], [-hy! + ht!, hy! - ht!], [z0!, uz - sr!]));
    const [lb, lo, lw, lt] = c.arr("boom.light") as number[]; steel.push(slab(k, [h1! - lb!, h1!], [-hy!, hy!], [z1!, z1! + lt!]), slab(k, [h1! - lb!, h1! + lo!], [-lw!, lw!], [z1!, z1! + lt!]));      // the light's arm
    for (const [x, z] of [[long, 0], [ux, uz]] as Vec2[]) dark.push(across(k, x, z, [-hy! + ht!, hy! - ht!], sr! / 5, small));
    return [k.part("boom_yellow", ...steel), k.part("steel_dark", ...dark)];
  },
};
