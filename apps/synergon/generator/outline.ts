// Large machines in outline: what one recognises from across a hall, and no more. Everything lies along x or stands on z = 0.
import type { Kit, Mesh } from "./kit.ts";
import type { Vec2, Vec3 } from "./math.ts";

/** A body turned round an axis along x: its outline as [x, radius] from one end to the other. */
export const lying = (k: Kit, outline: readonly Vec2[], z: number, segments = 32, [x, y]: Vec2 = [0, 0]): Mesh => {
  const line = [...outline], pts: Vec2[] = [...(line[0]![1] > 0 ? [[0, line[0]![0]] as Vec2] : []), ...line.map(([u, r]): Vec2 => [r, u]), ...(line.at(-1)![1] > 0 ? [[0, line.at(-1)![0]] as Vec2] : [])];
  return k.translate(k.rotate(k.revolve(pts, { segments }), [0, 1, 0], Math.PI / 2), [x, y, z]);
};
/** The outline of a vessel with dished ends, `long` over all. */
export const dished = (long: number, r: number, steps = 6): Vec2[] => {
  const deep = r / 2, end = Array.from({ length: steps + 1 }, (_, i): Vec2 => { const a = i / steps * Math.PI / 2; return [deep * (1 - Math.cos(a)), r * Math.sin(a)]; });
  return [...end.map(([u, v]): Vec2 => [u - long / 2, v]), ...end.reverse().map(([u, v]): Vec2 => [long / 2 - u, v])];
};
/** A block by its middle on the floor plan, its underside, and its size. */
export const crate = (k: Kit, [x, y, z]: Vec3, [l, w, h]: Vec3, bevel = 0): Mesh => k.translate(k.box(l, w, h, { bevel }), [x, y, z]);
/** The upper casing of a low-pressure cylinder: a half round over a box, along x. */
export const hood = (k: Kit, x: number, long: number, half: number, low: number, shoulder: number): Mesh => {
  const n = 18, arch = Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = i / n * Math.PI; return [half * Math.cos(a), shoulder + half * Math.sin(a)]; });
  return k.loft([x - long / 2, x + long / 2].map((u) => [[half, low], ...arch, [-half, low]].map(([y, z]): Vec3 => [u, y!, z!])), { crease: 35 });
};
