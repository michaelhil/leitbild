// Where the pieces of the relief system stand to each other, worked out once from the parameters: metres, heights from the feet of the tank.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { TAU, turned } from "../../../../generator/skin.ts";

/** Points round, as `look.round` has them: a large body, one a hand spans, a small one. */
export const rounds = (c: Ctx) => c.arr("look.round") as Vec3;
/** Whether what lies inside is drawn. */
export const inside = (c: Ctx) => c.p("look.inside") > 0;
export const tube = (c: Ctx) => ({ ro: c.p("pipe.outside") / 2, ri: c.p("pipe.inside") / 2, bend: c.p("pipe.bend"), steps: c.p("pipe.bend_steps") });
/** A height above the lid, as drawn. */
export const lid = (c: Ctx, above = 0) => c.p("lid.top") + above;

/** The tank's wall as [radius, height] from the top down, `by` outside its inner face. */
export function profile(c: Ctx, by: number): Vec2[] {
  const r = c.p("tank.across") / 2, [low, high] = c.arr("tank.straight") as Vec2, dome = c.p("tank.dome"), [ends, straight] = c.arr("tank.rows") as Vec2;
  const end = Array.from({ length: ends + 1 }, (_, i): Vec2 => { const a = i / ends * TAU / 4; return [i ? (r + by) * Math.sin(a) : 0, (dome + by) * Math.cos(a)]; });
  return [...end.map(([q, z]): Vec2 => [q, high + z]), ...Array.from({ length: straight - 1 }, (_, i): Vec2 => [r + by, high - (high - low) * (i + 1) / straight]), ...end.toReversed().map(([q, z]): Vec2 => [q, low - z])];
}
/** Height of the tank's end at a distance from its axis, `by` outside its inner face: above, or below. */
export const domed = (c: Ctx, by: number, x: number, y: number, up: 1 | -1) => { const r = c.p("tank.across") / 2 + by, [low, high] = c.arr("tank.straight") as Vec2, z = (c.p("tank.dome") + by) * Math.sqrt(Math.max(0, 1 - (x * x + y * y) / (r * r))); return up > 0 ? high + z : low - z; };
/** A flat ring with hexagon heads on it, about z, standing on 0 and `t` thick; `side`: the heads stand on its upper or its lower face. */
export function flange(c: Ctx, k: Kit, ri: number, ro: number, t: number, side: 1 | -1, n: number): Mesh {
  const [high, flats, circle] = c.arr("tank.bolt") as Vec3, count = c.p("tank.bolt_count"), plate = turned(k, [[ri, 0], [ro, 0], [ro, t], [ri, t]], n);
  if (!inside(c)) return plate;
  const head = k.extrude(Array.from({ length: 6 }, (_, j): Vec2 => [flats / Math.sqrt(3) * Math.cos(j / 6 * TAU), flats / Math.sqrt(3) * Math.sin(j / 6 * TAU)]), high);
  return k.merge([plate, ...Array.from({ length: count }, (_, i) => { const a = (i + 1 / 2) / count * TAU; return k.translate(head, [circle * Math.cos(a), circle * Math.sin(a), side > 0 ? t : -high]); })]);
}
