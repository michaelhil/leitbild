// Panels and consoles of a control room, drawn from numbers. A face with instruments has a frame of its own: x into the panel, y to the left of the person
// in front, z up the face; what stands out of it stands out along -x. A spec leans that frame, so a wall panel and a sloping desk are drawn alike.
import type { Ctx } from "./assemble.ts";
import type { Kit, Mesh, Part } from "./kit.ts";
import type { Vec2, Vec3 } from "./math.ts";

/** A solid with one outline (x forward, z up) across its whole width, its middle at y = 0. */
export const across = (k: Kit, outline: Vec2[], wide: number, bevel = 0): Mesh => k.translate(k.rotate(k.extrude(outline, wide, { bevel }), [1, 0, 0], Math.PI / 2), [0, wide / 2, 0]);
/** What was drawn standing on z = 0, now standing out of a face. */
export const out = (k: Kit, m: Mesh): Mesh => k.rotate(m, [0, 1, 0], -Math.PI / 2);
/** A plate on a face from (y0, z0) to (y1, z1), from `from` to `to` in front of it. */
export const plate = (k: Kit, [y0, z0]: Vec2, [y1, z1]: Vec2, [from, to]: Vec2, bevel = 0): Mesh => k.translate(k.box(to - from, y1 - y0, z1 - z0, { bevel }), [-(from + to) / 2, (y0 + y1) / 2, z0]);
/** `count` places, `step` apart, their middle at `middle`. */
export const evenly = (count: number, step: number, middle = 0): number[] => Array.from({ length: count }, (_, i) => middle + (i - (count - 1) / 2) * step);
/** The same thing at every place of a grid. */
export const grid = (k: Kit, m: Mesh, ys: number[], zs: number[]): Mesh[] => zs.flatMap((z) => ys.map((y) => k.translate(m, [0, y, z])));
/** The knob of a turn switch: a round foot and a grip across it, `out` far. */
export const knob = (k: Kit, r: number, far: number): Mesh => out(k, k.merge(k.cylinder(r, far / 3, { segments: 20, bevel: far / 20 }), k.translate(k.box(2 * r, r / 2, 2 * far / 3, { bevel: far / 12 }), [0, 0, far / 3])));

/** Body and foot of a panel one stands at: the sloping desk begins at panel.desk (x, z), panel.slope long and `rise` steep, and the face goes up from its far end. */
export function body(c: Ctx): Part[] {
  const k = c.kit, wide = c.p("panel.width"), [x, z] = c.arr("panel.desk") as Vec2, long = c.p("panel.slope"), rise = c.p("panel.rise"), tall = c.p("panel.face"), lean = c.p("panel.lean"), [front, back, kick, high] = c.arr("panel.cabinet") as [number, number, number, number], [edge, bevel] = c.arr("panel.edge") as Vec2;
  const far: Vec2 = [x + long * Math.cos(rise), z + long * Math.sin(rise)], top: Vec2 = [far[0] + tall * Math.sin(lean), far[1] + tall * Math.cos(lean)];
  return [k.part("plinth_dark", k.translate(k.box(back - front - kick, wide - kick, high), [(front + kick + back) / 2, 0, 0])),
    k.part("cabinet", across(k, [[front, high], [back, high], [back, top[1]], top, far, [x, z], [x, z - edge], [front, z - 3 * edge]], wide, bevel))];
}
/** The doors of a cabinet on its front below the desk, or on its back: `y` and `z` from and to, standing out of the plane at `x` by `thick` towards `way`. */
export function doors(k: Kit, count: number, [y0, y1]: Vec2, [z0, z1]: Vec2, x: number, way: 1 | -1, { thick, gap, bevel }: { thick: number; gap: number; bevel: number }): Mesh[] {
  const step = (y1 - y0) / count;
  return Array.from({ length: count }, (_, i) => k.translate(k.box(thick, step - gap, z1 - z0, { bevel }), [x + way * thick / 2, y0 + (i + 1 / 2) * step, z0]));
}
/** A screen's housing: its face is the plane x = 0, the picture's middle the origin. */
export const housing = (k: Kit, [wide, high]: Vec2, [side, foot]: Vec2, deep: number, bevel: number): Mesh => k.translate(k.box(deep, wide + 2 * side, high + side + foot, { bevel }), [deep / 2, 0, -high / 2 - foot]);

/** How high the straight line from an eye to a point stands above the floor where it passes a given place, seen from above; undefined where the place is not between them. */
export function lineAt([ex, ey, ez]: Vec3, [px, py, pz]: Vec3, [ax, ay]: Vec2, [bx, by]: Vec2): number | undefined {
  const dx = px - ex, dy = py - ey, ux = bx - ax, uy = by - ay, d = dx * uy - dy * ux; if (Math.abs(d) < Number.EPSILON) return;
  const t = ((ax - ex) * uy - (ay - ey) * ux) / d, s = ((ax - ex) * dy - (ay - ey) * dx) / d;
  return t > 0 && t < 1 && s >= 0 && s <= 1 ? ez + t * (pz - ez) : undefined;
}
