// Where the cylinders are, and the frames everything on a row is made in. The left row is made in its own frame: x across the row, outward;
// y along the crankshaft; z up the cylinder's axis, from the crankshaft's axis. The right row is the left one mirrored across the middle
// (the two cylinders of a pair stand exactly opposite), except where the facts say otherwise. An injector is made along its own z, its tip
// at the origin. Sizes: params/engine.toml and params/fuel.toml.
import type { GroupModule } from "../../../../generator/assemble.ts";
import { type Mesh, merge, mirrorY, place, rotate } from "../../../../generator/kit.ts";
import type { Vec3 } from "../../../../generator/math.ts";

export type C = Parameters<GroupModule["components"][string]>[0];
export const LEFT = 1, RIGHT = -1;
export const ROWS = [LEFT, RIGHT] as const;
export const range = (n: number) => [...Array(Math.round(n)).keys()];

/** Where the free end of the set is: the opened cylinder stands at y = 0. */
export const freeEnd = (c: C) => -(c.p("place.first") + (c.p("place.opened") - 1) * c.p("place.pitch"));
/** The cylinders of a row along y, from the free end. */
export const cylinders = (c: C): number[] => range(c.p("engine.per_row")).map((i) => (i + 1 - c.p("place.opened")) * c.p("place.pitch"));
/** Which of them is the opened one. */
export const opened = (c: C) => Math.round(c.p("place.opened")) - 1;

/** Mirrored across the middle (x to -x), faces kept outward. */
export const mirrorX = (m: Mesh): Mesh => mirrorY(rotate(m, [0, 0, 1], Math.PI));
/** From the left row's frame at the cylinder at `y` into the model. */
export const leftRow = (c: C, m: Mesh, y: number): Mesh => place(m, [0, y, c.p("place.crank")], [0, c.p("place.bank"), 0]);
/** The same for row `s`: the right one as the mirror of the left. */
export const onRow = (c: C, m: Mesh, y: number, s: number): Mesh => s === LEFT ? leftRow(c, m, y) : mirrorX(leftRow(c, m, y));
/** Every cylinder of a row, or only some. */
export const alongRow = (c: C, m: Mesh, s: number, which: (i: number) => boolean = () => true): Mesh =>
  merge(cylinders(c).flatMap((y, i) => (which(i) ? [onRow(c, m, y, s)] : [])));

/** From an injector's own frame (tip at 0, up its axis) into the left row's frame: its tip in the middle of the roof, leaning toward the free end. */
export const injectorInRow = (c: C, m: Mesh): Mesh => place(m, [0, 0, deckOf(c)], [c.p("injector.tilt"), 0, 0]);
/** A point of an injector's own frame in the model, for the opened cylinder. */
export function injectorPoint(c: C, p: Vec3): Vec3 {
  const t = c.p("injector.tilt"), b = c.p("place.bank"), z = deckOf(c) + p[1] * Math.sin(t) + p[2] * Math.cos(t), y = p[1] * Math.cos(t) - p[2] * Math.sin(t);
  return [p[0] * Math.cos(b) + z * Math.sin(b), y, c.p("place.crank") - p[0] * Math.sin(b) + z * Math.cos(b)];
}
/** A point (across, along, up) of the left row's frame at the opened cylinder in the model. */
export function rowPoint(c: C, [x, y, z]: Vec3): Vec3 {
  const b = c.p("place.bank");
  return [x * Math.cos(b) + z * Math.sin(b), y, c.p("place.crank") - x * Math.sin(b) + z * Math.cos(b)];
}
/** How far the underside of a head stands from the crankshaft's axis, along the cylinder: half the travel, the rod, the piston above its pin, and the air left over it at the top. */
export const deckOf = (c: C) => c.p("engine.stroke") / 2 + c.p("engine.rod") + c.p("piston.crown") + c.p("piston.clearance");
/** A field made in the left row's frame (x across, y along, z up the cylinders from the crankshaft's axis), used in the model's. */
export function inBank(c: C, f: (x: number, y: number, z: number) => number) {
  const b = c.p("place.bank"), cb = Math.cos(b), sb = Math.sin(b), zc = c.p("place.crank");
  return (x: number, y: number, z: number) => f(x * cb - (z - zc) * sb, y, x * sb + (z - zc) * cb);
}
/** Where along y the flywheel begins: right against the coupling, which begins where the facts say. */
export const flywheelAt = (c: C) => freeEnd(c) + (c.arr("coupling.span")[0] as number) - c.arr("crank.flywheel")[1]! - c.p("fits.gap");
/** The block's two end faces along y: half a step and half a bulkhead beyond the first and the last cylinder. */
export const blockEnds = (c: C): [number, number] => { const ys = cylinders(c), o = c.p("place.pitch") / 2 + c.p("block.bulkhead") / 2; return [ys[0]! - o, ys.at(-1)! + o]; };

/** Where the outer end of a left row's pump is, in the model's frame, where its flange sits, and its axis. */
export function pumpAxis(c: C): { from: Vec3; end: Vec3; u: Vec3 } {
  const [r0, r1] = c.arr("pump.reach") as number[], rise = c.p("pump.rise"), top = c.p("pump.outlet"), u: Vec3 = [Math.cos(rise), 0, Math.sin(rise)];
  // its flange stands off the tray's upright side as far as its rise tilts it
  const r = r0 + (c.arr("pump.flange")[0]! / 2) * Math.tan(rise) + c.p("fits.gap"), m = (r1 - r) / Math.cos(rise);
  return { end: [r1, 0, top], from: [r, 0, top - m * u[2]], u };
}
