// A crane driver's cab: floor (its front part of glass), roof, posts, panes, rear wall, seat and two consoles. The origin is under the middle of its floor, X the way the
// driver looks. The three cranes share it; each states its own numbers under [cab].
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { slab } from "./steel.ts";

const both = [1, -1], mid = (m: number, w: number): Vec2 => [m - w / 2, m + w / 2], side = (s: number, from: number, to: number): Vec2 => s > 0 ? [from, to] : [-to, -from];
export function cabin(c: Ctx): { light: Mesh[]; glass: Mesh[]; dark: Mesh[] } {
  const { kit: k } = c, [lx, ly, lz] = c.arr("cab.size") as Vec3, [floor, roof, post, rear, pane] = c.arr("cab.shell") as number[], [front, sill] = c.arr("cab.window") as Vec2;
  const X: Vec2 = [-lx / 2, lx / 2], Y: Vec2 = [-ly / 2, ly / 2], light: Mesh[] = [], glass: Mesh[] = [], dark: Mesh[] = [], z: Vec2 = [floor!, lz - roof!], inner: Vec2 = [Y[0] + post!, Y[1] - post!];
  light.push(slab(k, [X[0], front], Y, [0, floor!]), slab(k, X, Y, [lz - roof!, lz]), slab(k, [X[0], X[0] + rear!], inner, z), slab(k, [X[1] - post!, X[1]], Y, [0, floor!]));
  glass.push(slab(k, [front, X[1] - post!], inner, [floor! - pane!, floor!]), slab(k, mid(X[1] - post! / 2, pane!), inner, z));
  for (const s of both) {
    const wall = mid(s * (ly / 2 - post! / 2), pane!), y = side(s, ly / 2 - post!, ly / 2);
    light.push(slab(k, [front, X[1] - post!], y, [0, floor!]), slab(k, [X[0] + post!, front], mid(s * (ly / 2 - post! / 2), rear!), [floor!, sill]));
    for (const x of [X[0], front, X[1] - post!]) light.push(slab(k, [x, x + post!], y, z));
    glass.push(slab(k, [X[0] + post!, front], wall, [sill, z[1]]), slab(k, [front + post!, X[1] - post!], wall, z));
  }
  if (c.p("fine.detail")) {
    const [sx, sl, sw, sz, sc, sb] = c.arr("cab.seat") as number[], [cl, cw, ch, cy] = c.arr("cab.console") as number[], seat = floor! + sz!;
    dark.push(slab(k, mid(sx!, sl! / 2), mid(0, sw! / 2), [floor!, seat]), slab(k, mid(sx!, sl!), mid(0, sw!), [seat, seat + sc!]), slab(k, [sx! - sl! / 2, sx! - sl! / 2 + sc!], mid(0, sw!), [seat + sc!, seat + sc! + sb!]));
    for (const s of both) dark.push(slab(k, mid(sx! + sc!, cl!), mid(s * cy!, cw!), [floor!, floor! + ch!]));
  }
  return { light, glass, dark };
}
