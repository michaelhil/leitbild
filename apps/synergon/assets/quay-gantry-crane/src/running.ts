// One corner's bogie set: two trucks of so many wheels under a balance beam, a drive motor on each, an end buffer. The origin is on the rail under the leg.
// The portal slewing crane stands on the same, with its own numbers under [bogie].
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2 } from "../../../generator/math.ts";
import { across, along, slab } from "./lib/steel.ts";

export const corner = (outer: 1 | -1, water: 1 | -1): GroupModule["components"][string] => (c) => {
  const { kit: k } = c, [r, rim, wide, flange] = c.arr("bogie.wheel") as number[], [pitch, off] = c.arr("bogie.pitch") as Vec2, n = c.p("fine.wheel"), steel: Mesh[] = [], dark: Mesh[] = [];
  const mid = (v: number): Vec2 => [-v / 2, v / 2], [fl, fx, ft, f0, f1] = c.arr("bogie.frame") as number[], [tw, t0, t1] = c.arr("bogie.top") as number[], [ly, lx, l0, l1] = c.arr("bogie.link") as number[], [by, bx, b0, b1] = c.arr("bogie.balance") as number[], [sy, sx, s0, s1] = c.arr("bogie.seat") as number[], [mr, ml, mx, mz] = c.arr("bogie.motor") as number[];
  for (const s of [1, -1]) {
    const y = s * off, about = (v: number): Vec2 => [y - v / 2, y + v / 2];
    for (let i = 0; i < c.p("bogie.wheels"); i++) { const at = y + (i - (c.p("bogie.wheels") - 1) / 2) * pitch; dark.push(along(k, mid(wide!), at, r!, r!, n)); for (const e of [1, -1]) dark.push(along(k, e > 0 ? [wide! / 2, wide! / 2 + flange!] : [-wide! / 2 - flange!, -wide! / 2], at, r!, rim!, n)); dark.push(along(k, mid(2 * fx!), at, r!, r! / 4, c.p("fine.small"))); }
    for (const e of [1, -1]) steel.push(slab(k, e > 0 ? [fx! - ft! / 2, fx! + ft! / 2] : [-fx! - ft! / 2, -fx! + ft! / 2], about(fl!), [f0!, f1!]));
    steel.push(slab(k, mid(tw!), about(fl!), [t0!, t1!]), slab(k, mid(lx!), about(ly!), [l0!, l1!]));
    dark.push(along(k, water > 0 ? [-mx! - ml!, -mx!] : [mx!, mx! + ml!], y, mz!, mr!, c.p("fine.round")));
  }
  const [pr, p0, p1, pz, plate] = c.arr("bogie.buffer") as number[], y = (from: number, to: number): Vec2 => outer > 0 ? [from, to] : [-to, -from];
  steel.push(slab(k, mid(bx!), mid(by!), [b0!, b1!]), slab(k, mid(sx!), mid(sy!), [s0!, s1!]), slab(k, mid(tw!), y(off + fl! / 2, p0! + plate! / 4), [pz! - plate! / 2, pz! + plate! / 2]));
  dark.push(across(k, 0, pz!, y(p0! + plate! / 4, p1!), pr!, c.p("fine.round")));
  return [k.part("rail_orange", ...steel), k.part("steel_dark", ...dark)];
};
export const components: GroupModule["components"] = {
  C_bogie_set_waterside_left: corner(1, 1), C_bogie_set_waterside_right: corner(-1, 1),
  C_bogie_set_landside_left: corner(1, -1), C_bogie_set_landside_right: corner(-1, -1),
};
