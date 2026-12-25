// Shapes the groups of this station share. Sizes come in as arguments, in metres; none is written here.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { TAU, polar, rounded, turned, type Corner } from "../../../../generator/skin.ts";

/** Points round: a tube, a hand-sized part, a pin. */
export const BIG = 48, HAND = 32, SMALL = 16;
/** A turned part about z from [radius, height, corner] points. */
export const lathe = (k: Kit, profile: Corner[], seg = HAND): Mesh => turned(k, rounded(profile), seg);
/** A ring from height to height with broken edges. */
export const ring = (k: Kit, ri: number, ro: number, z0: number, z1: number, e = 0, seg = HAND): Mesh => lathe(k, [[ri, z0, e], [ro, z0, e], [ro, z1, e], [ri, z1, e]], seg);
/** A turned part of which only the back half stands (or from one angle to another): the outline [radius, height] carried round, closed at both ends. */
export const back = (k: Kit, profile: Vec2[], seg = BIG / 2, from = 0, to = TAU / 2): Mesh => k.loft(Array.from({ length: seg + 1 }, (_, i) => profile.map(([r, z]) => polar(r, from + (to - from) * i / seg, z))));
/** The same for a plain tube wall. */
export const wall = (k: Kit, ri: number, ro: number, z0: number, z1: number, seg = BIG / 2, from = 0, to = TAU / 2): Mesh => back(k, [[ri, z0], [ro, z0], [ro, z1], [ri, z1]], seg, from, to);
/** The back half of a tube with rows of holes: between two heights of `holes` only `posts` strips of it stand. */
export function holed(k: Kit, ri: number, ro: number, z0: number, z1: number, holes: Vec2[], posts: number): Mesh[] {
  const out: Mesh[] = [], half = TAU / 2, each = half / posts; let from = z0;
  for (const [a, b] of holes) { out.push(wall(k, ri, ro, from, a)); for (let i = 0; i < posts; i++) out.push(wall(k, ri, ro, a, b, SMALL / 4, i * each + each / 3, (i + 1) * each - each / 3)); from = b; }
  return [...out, wall(k, ri, ro, from, z1)];
}
/** The outline of a plate seen from above that ends on the cut (y = 0): its far edge from right to left, then the cut from left to right with half rounds left free, [middle, radius] each. */
export const cutEdge = (far: Vec2[], free: Vec2[]): Vec2[] => [...far, ...free.slice().sort((a, b) => a[0] - b[0]).flatMap(([x, r]) => Array.from({ length: SMALL + 1 }, (_, i): Vec2 => { const a = TAU / 2 * (1 - i / SMALL); return [x + r * Math.cos(a), r * Math.sin(a)]; }))];
/** Half a round's edge from right to left. */
export const arc = (r: number, n = BIG / 2): Vec2[] => Array.from({ length: n + 1 }, (_, i): Vec2 => [r * Math.cos(TAU / 2 * i / n), r * Math.sin(TAU / 2 * i / n)]);
/** A plate seen from above, from height to height. */
export const plate = (k: Kit, outline: Vec2[], z0: number, z1: number): Mesh => k.translate(k.extrude(outline, z1 - z0), [0, 0, z0]);
/** A block from one corner to the other. */
export const slab = (k: Kit, a: Vec3, b: Vec3, bevel = 0): Mesh => k.translate(k.box(b[0] - a[0], b[1] - a[1], b[2] - a[2], { bevel }), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2]]);
/** An upright round bar. */
export const bar = (k: Kit, r: number, z0: number, z1: number, at: Vec2 = [0, 0], seg = SMALL, bevel = 0): Mesh => k.translate(k.cylinder(r, z1 - z0, { segments: seg, bevel }), [at[0], at[1], z0]);
/** A flat piece standing towards the reader: an outline [x, z] from one depth to another. */
export const upright = (k: Kit, outline: Vec2[], y0: number, y1: number): Mesh => k.translate(k.rotate(k.extrude(outline, y1 - y0), [1, 0, 0], TAU / 4), [0, y1, 0]);
/** Half bodies, moved a hair behind the plane at which the page cuts. */
export const behind = (c: Ctx, ...meshes: Mesh[]): Mesh[] => meshes.map((m) => c.kit.translate(m, [0, c.p("look.behind"), 0]));
/** Moved sideways. */
export const aside = (k: Kit, x: number, ...meshes: Mesh[]): Mesh[] => meshes.map((m) => k.translate(m, [x, 0, 0]));
/** Made smaller about the origin, `n` times. */
export const smaller = (m: Mesh, n: number): Mesh => ({ ...m, positions: m.positions.map((v) => v / n) });

/** Strokes of letters and figures, on a net of four by six. */
const ROUND = [1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 1, 3, 0, 1, 0], BOW = [0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3, 0, 3];
const STROKES: Record<string, number[][]> = {
  A: [[0, 0, 0, 4, 2, 6, 4, 4, 4, 0], [0, 2, 4, 2]], D: [[0, 0, 0, 6, 2, 6, 4, 4, 4, 2, 2, 0, 0, 0]], E: [[4, 6, 0, 6, 0, 0, 4, 0], [0, 3, 3, 3]], F: [[0, 0, 0, 6, 4, 6], [0, 3, 3, 3]],
  G: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1, 4, 3, 2, 3]], H: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 3, 4, 3]], I: [[2, 0, 2, 6]], L: [[0, 6, 0, 0, 4, 0]], M: [[0, 0, 0, 6, 2, 3, 4, 6, 4, 0]], N: [[0, 0, 0, 6, 4, 0, 4, 6]],
  O: [ROUND], P: [BOW], R: [BOW, [2, 3, 4, 0]], S: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 4, 1, 3, 3, 3, 4, 2, 4, 1, 3, 0, 1, 0, 0, 1]], T: [[0, 6, 4, 6], [2, 6, 2, 0]], U: [[0, 6, 0, 1, 1, 0, 3, 0, 4, 1, 4, 6]],
  V: [[0, 6, 2, 0, 4, 6]], W: [[0, 6, 1, 0, 2, 4, 3, 0, 4, 6]], X: [[0, 0, 4, 6], [0, 6, 4, 0]], ".": [[2, 0, 2, 1]], " ": [],
  0: [ROUND], 1: [[1, 5, 2, 6, 2, 0]], 2: [[0, 5, 1, 6, 3, 6, 4, 5, 4, 4, 0, 0, 4, 0]], 3: [[0, 6, 4, 6, 2, 3, 3, 3, 4, 2, 4, 1, 3, 0, 1, 0, 0, 1]], 4: [[3, 0, 3, 6, 0, 2, 4, 2]], 5: [[4, 6, 0, 6, 0, 3, 3, 3, 4, 2, 4, 1, 3, 0, 0, 0]],
  6: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1, 4, 2, 3, 3, 0, 3]], 8: [ROUND, [0, 3, 4, 3]],
};
/** How wide a word is. */
export const wide = (c: Ctx, text: string, size = 1): number => { const [w, , , , step] = c.arr("letters.net") as number[]; return ((text.length - 1) * step! + 4 * w!) * size; };
/** A word on an upright face at depth `y` towards the reader, its middle at x, z. */
export function word(c: Ctx, text: string, x: number, y: number, z: number, size = 1): Mesh[] {
  const k = c.kit, [w, h, t, out, step] = (c.arr("letters.net") as number[]).map((v) => v * size) as [number, number, number, number, number], x0 = x - wide(c, text, size) / 2;
  return [...text].flatMap((letter, i) => STROKES[letter]!.flatMap((line) => Array.from({ length: line.length / 2 - 1 }, (_, n) => {
    const a: Vec2 = [line[2 * n]! * w, line[2 * n + 1]! * h], b: Vec2 = [line[2 * n + 2]! * w, line[2 * n + 3]! * h], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return k.translate(k.rotate(k.translate(k.box(l + t, out, t), [0, -out / 2, -t / 2]), [0, 1, 0], -Math.atan2(b[1] - a[1], b[0] - a[0])), [x0 + i * step + (a[0] + b[0]) / 2, y, z - 3 * h + (a[1] + b[1]) / 2]);
  })));
}
