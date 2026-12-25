// Straight bars between points, and a lattice girder along a line that lies in the XZ plane. No sizes in here.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";

export const bar = (c: Ctx, p: Vec3, q: Vec3, r: number, sides: number): Mesh => c.kit.tubePath([p, q], r, { segments: sides });
/** The arm's middle line: level from the tower to the start of an arc, then round it, down to its tip. Each point with the direction out of the arc. */
export function armLine(c: Ctx): { at: Vec2; out: Vec2 }[] {
  const [start, top, r] = c.arr("arm.line") as number[], turn = c.p("arm.turn"), n = c.p("arm.bays"), x0 = c.p("tower.at"), z0 = top! - r!, line: { at: Vec2; out: Vec2 }[] = [{ at: [x0, top!], out: [0, 1] }];
  for (let i = 0; i <= n; i++) { const a = Math.PI / 2 + (turn * i) / n, out: Vec2 = [Math.cos(a), Math.sin(a)]; line.push({ at: [start! + r! * out[0], z0 + r! * out[1]], out }); }
  return line;
}
/** Four chords with posts, rungs and diagonals at every point of the line: `half` to each side, `deep` from the middle line. */
export function girder(c: Ctx, line: { at: Vec2; out: Vec2 }[], half: number, deep: number, chord: number, brace: number, sides: number): Mesh[] {
  const at = (i: number, y: number, d: number): Vec3 => { const { at: p, out: o } = line[i]!; return [p[0] + o[0] * d, y, p[1] + o[1] * d]; }, all: Mesh[] = [];
  for (const y of [-half, half]) for (const d of [-deep, deep]) all.push(c.kit.tubePath(line.map((_, i) => at(i, y, d)), chord, { segments: sides }));
  line.forEach((_, i) => {
    for (const d of [-deep, deep]) all.push(bar(c, at(i, -half, d), at(i, half, d), brace, sides));
    for (const y of [-half, half]) { all.push(bar(c, at(i, y, -deep), at(i, y, deep), brace, sides)); if (i) all.push(bar(c, at(i - 1, y, i % 2 ? -deep : deep), at(i, y, i % 2 ? deep : -deep), brace, sides)); }
  });
  return all;
}
