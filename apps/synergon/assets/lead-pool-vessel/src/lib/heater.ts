// One lead heater, piece by piece, about its own axis. Sizes: params/heaters.toml.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { HAND, heads, lathe, look, place, put, ring, steps } from "./shapes.ts";

/** On its place on the lid. */
export const first = (c: Ctx, parts: Part[]) => parts.map((p) => c.kit.part(p.material, put(c.kit, p.mesh, place(c, "outer", (c.arr("places.heaters") as number[])[0]!))));
export function well(c: Ctx): Mesh[] {
  const { k, e, gap } = look(c), [ro, ri, low] = c.arr("heater.well") as Vec3, floor = c.p("heater.well_floor"), t = c.p("heater.well_flange"), flange = (c.arr("places.outer") as Vec3)[2];
  return [lathe(k, [[0, low], [ro, low, floor * 0.5], [ro, gap], [flange, gap, e], [flange, t, e], [ri, t], [ri, low + floor], [0, low + floor]], HAND)];
}
export const bolt = (c: Ctx, key: string, z: number, start = 0) => { const [r, flats, high] = c.arr(`heater.${key}`) as Vec3; return heads(c.kit, 8, r, flats, high, z, start); };
/** The cartridge from its lower end to its flange: a sheath, pressed magnesia with the wires in it where it heats, an inner tube. */
export function cartridge(c: Ctx): Part[] {
  const { k, e, gap } = look(c), [r0, r1, r2, r3, low] = c.arr("heater.cartridge") as number[], [w0, w1] = c.arr("heater.wire") as Vec2, [z0, z1, z2, z3] = c.arr("heater.zones") as number[], [flange, f0, f1] = c.arr("heater.collar") as Vec3, thin = r0! - r1!, foot = low! + thin * 3;
  const sheath = lathe(k, [[0, low!], [r0!, low!, e], [r0!, f0], [flange, f0, e], [flange, f1, e], [r3!, f1], [r3!, foot], [r2!, foot], [r2!, f0], [r1!, f0], [r1!, low! + thin], [0, low! + thin]], HAND);
  const layer = (ri: number, ro: number, from: number, to: number) => ring(k, ri, ro, from, to, 0, HAND);
  return [k.part("heater_steel", sheath), k.part("magnesia", layer(w0 + gap / 4, r1! - gap / 4, foot, f0 - gap), layer(r2! + gap / 4, w1 - gap / 4, foot, f0 - gap), layer(w1, w0, z1! + gap, z2! - gap), layer(w1, w0, z3! + gap, f0 - gap)), k.part("wire", layer(w1, w0, z0!, z1!), layer(w1, w0, z2!, z3!))];
}
export function box(c: Ctx): Mesh { const { k, e, gap } = look(c), top = (c.arr("heater.collar") as Vec3)[2], [r, high] = c.arr("heater.box") as Vec2, t = c.p("heater.well_floor") / 5; return lathe(k, [[0, high], [r, high, e], [r, top + gap, e], [r - t, top + gap], [r - t, high - t], [0, high - t]], HAND); }
export const plug = (c: Ctx): Mesh => { const { k, e, gap } = look(c), [r, top] = c.arr("heater.plug") as Vec2; return steps(k, (c.arr("heater.box") as Vec2)[1] + gap, [[r, top]], e, HAND); };
