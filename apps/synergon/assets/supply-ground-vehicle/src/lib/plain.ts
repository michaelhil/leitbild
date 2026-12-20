// What every group needs: the other side, and how a flat drawing or a turned part is stood up in the machine.
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2 } from "../../../../generator/math.ts";

/** What stands on the left, and the same on the right. */
export const pair = (k: Kit, ...left: Mesh[]): Mesh[] => [...left, ...left.map((m) => k.mirrorY(m))];
/** What was built upward now points ahead. */
export const lay = (k: Kit, m: Mesh): Mesh => k.rotate(m, [0, 1, 0], Math.PI / 2);
/** Drawn as [ahead, up] and pushed up: now pushed to the right, from y down to y less its height. */
export const aside = (k: Kit, m: Mesh, y = 0): Mesh => k.translate(k.rotate(m, [1, 0, 0], Math.PI / 2), [0, y, 0]);
/** A drawing [ahead, up] made solid between two places across the machine. */
export const wide = (k: Kit, outline: Vec2[], from: number, to: number, bevel = 0): Mesh => aside(k, k.extrude(outline, to - from, { bevel }), to);
/** A block from one place to another: [from, to] ahead, across and up. */
export const block = (k: Kit, x: Vec2, y: Vec2, z: Vec2, bevel = 0): Mesh => k.translate(k.box(x[1] - x[0], y[1] - y[0], z[1] - z[0], { bevel }), [(x[0] + x[1]) / 2, (y[0] + y[1]) / 2, z[0]]);
/** The same about a middle: where it is, and how long, wide and high. */
export const about = (k: Kit, [x, y, z]: readonly [number, number, number], [l, w, h]: readonly [number, number, number], bevel = 0): Mesh => k.translate(k.box(l, w, h, { bevel }), [x, y, z - h / 2]);
/** Drawn as [to the left, up] and pushed up: now pushed ahead. */
export const ahead = (k: Kit, m: Mesh): Mesh => k.rotate(k.rotate(m, [0, 0, 1], Math.PI / 2), [0, 1, 0], Math.PI / 2);
