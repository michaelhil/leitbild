// What every group needs: halves with their mirror images, and how a flat drawing or a turned part is stood up in the machine.
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2 } from "../../../../generator/math.ts";

/** A whole outline from its left half, seen from above. */
export const both = (half: Vec2[]): Vec2[] => [...half, ...half.map(([x, y]): Vec2 => [x, -y]).reverse()];
/** What stands on the left, and the same on the right. */
export const pair = (k: Kit, ...left: Mesh[]): Mesh[] => [...left, ...left.map((m) => k.mirrorY(m))];
/** What was built upward now points ahead. */
export const lay = (k: Kit, m: Mesh): Mesh => k.rotate(m, [0, 1, 0], Math.PI / 2);
/** Drawn as [to the left, up] and pushed up: now pushed ahead. */
export const ahead = (k: Kit, m: Mesh): Mesh => k.rotate(k.rotate(m, [0, 0, 1], Math.PI / 2), [0, 1, 0], Math.PI / 2);
/** Drawn as [ahead, up] and pushed up: now pushed to the right. */
export const aside = (k: Kit, m: Mesh): Mesh => k.rotate(m, [1, 0, 0], Math.PI / 2);
