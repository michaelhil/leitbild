// Round houses: walls, domes and floors turned about an upright axis, half a turn at a time, so that one half can be taken off to look in.
import type { Kit, Mesh } from "./kit.ts";
import type { Vec2, Vec3 } from "./math.ts";

/** A section [radius, height], closed, turned from one angle to another (radians, from x towards y). */
export const turned = (k: Kit, section: readonly Vec2[], from: number, to: number, segments = 48): Mesh =>
  k.loft(Array.from({ length: segments + 1 }, (_, i): Vec3[] => { const a = from + (to - from) * i / segments; return section.map(([r, z]) => [r * Math.cos(a), r * Math.sin(a), z]); }), { capStart: true, capEnd: true, crease: 30 });
/** How thick what the cut shows is laid on the cut, metres: it keeps the two colours from lying in one plane. */
export const SKIN = 0.008;
/** The section as the cut along x shows it, on one side of the axis (1: where x grows), laid on the half where y grows. */
export const shown = (k: Kit, section: readonly Vec2[], side: 1 | -1): Mesh => { const o = section.map(([r, z]): Vec2 => [side * r, z]); return k.rotate(k.extrude(side > 0 ? o : o.reverse(), SKIN), [1, 0, 0], Math.PI / 2); };
/** The radius of a flat dome (half an ellipse) `high` above or below its rim of the radius r, at the height `up` from the rim. */
export const dome = (r: number, high: number, up: number) => r * Math.sqrt(Math.max(0, 1 - (up / high) ** 2));
/** A wall that follows a line [radius, height] on its outside, `thick` inwards. */
export const shell = (line: readonly Vec2[], thick: number): Vec2[] => [...line, ...line.map(([r, z]): Vec2 => [Math.max(r - thick, 0.02), z]).reverse()];
/** Points on a circle from one angle to another. */
export const arc = (r: number, from: number, to: number, n: number): Vec2[] => Array.from({ length: n + 1 }, (_, i) => { const a = from + (to - from) * i / n; return [r * Math.cos(a), r * Math.sin(a)]; });
/** The mirror image of an outline across the x axis, with its sense kept. */
export const across = (o: readonly Vec2[]): Vec2[] => o.map(([x, y]): Vec2 => [x, -y]).reverse();
