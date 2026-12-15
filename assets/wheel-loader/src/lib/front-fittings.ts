// What is fixed to the front frame: lamps on leaning arms, the service steps with their orange loop on the right tower, the hoses.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import { pierced, rounded, type Corner } from "../../../../generator/skin.ts";
import type { Vec2, Vec3 } from "../../../../shared/math.ts";
import { ahead, block, strip } from "./plain.ts";
import { across, head, hose, loop, placed, stud, tread } from "./front-shape.ts";
import { shifted } from "./front-tower.ts";

/** One headlamp, the left one: the bent arm, the housing with two openings, the lenses let into them, the indicator at the arm's end. */
export function lamp(c: Ctx): { arm: Mesh[]; housing: Mesh[]; lens: Mesh[]; amber: Mesh[] } {
  const k = c.kit, up = c.arr("layout.drawn")[1]!, [x, w, t] = c.arr("lamps.arm") as Vec3, mid = ahead(c, x), line = rounded((c.arr("lamps.arm_line") as Vec3[]).map((p): Corner => [p[0], p[1] + up, p[2]]), false), [flats, h, dx] = c.arr("lamps.bolts") as Vec3, side = (c.arr("lanes.tower") as number[])[3]!;
  const [y, low, wide, high, r] = c.arr("lamps.head") as [number, number, number, number, number], [back, hip, rim, face] = (c.arr("lamps.depth") as number[]).map((v) => mid + v) as [number, number, number, number], z = low + up + high / 2, [frame, sunk, lens, shrink] = c.arr("lamps.bezel") as [number, number, number, number], half = (wide - 3 * frame) / 4;
  const box = (s: number, at: number): Vec3[] => k.roundedRectOutline(wide * s, high * s, r * s, 3).map((p): Vec3 => [at, p[0] + y, p[1] + z]), hole = (m: number): Vec2[] => k.roundedRectOutline(2 * half, high - 2 * frame, r / 2, 2).map((p): Vec2 => [p[0] + m * (half + frame / 2), p[1]]);
  const stand = (m: Mesh, at: number): Mesh => k.translate(k.rotate(k.rotate(m, [0, 0, 1], Math.PI / 2), [0, 1, 0], Math.PI / 2), [at, y, z]), [iy, iz, iw, ih, it] = c.arr("lamps.indicator") as [number, number, number, number, number];
  return {
    arm: [across(c, strip(line, -t), mid - w / 2, mid + w / 2), ...(c.arr("lamps.bolt_rows") as number[]).flatMap((v) => [-1, 1].map((m) => head(c, [mid + m * dx, side + t, v + up], [0, 1, 0], flats, h)))],
    housing: [k.loft([box(shrink, back), box(1, hip), box(1, rim)]), stand(pierced(k, k.roundedRectOutline(wide, high, r, 3), [hole(1), hole(-1)], face - rim, t / 4), rim)],
    lens: [1, -1].map((m) => across(c, hole(m).map((p): Vec2 => [p[0] + y, p[1] + z]), rim - lens + sunk, face - sunk)),
    amber: [block(c, mid - iw / 2, mid + iw / 2, iy, iy + it, iz + up - ih / 2, iz + up + ih / 2, it / 4)],
  };
}
/** The steps up to the windscreen: two treads on brackets outside the right tower. Drawn for the left side like everything else; the caller mirrors them. */
export function steps(c: Ctx): Mesh[] {
  const [deep, t, inset] = c.arr("steps.bracket") as Vec3;
  return ["steps.upper", "steps.lower"].flatMap((key) => { const [x0, x1, y0, y1, z] = shifted(c, key), rim = c.arr("tread.size")[1]!; return [...tread(c, [x0, x1, y0, y1, z]), ...[x0 + inset, x1 - inset].map((x) => across(c, [[y0, z - rim / 2], [y1 - rim, z - rim / 2], [y0, z - deep]], x - t / 2, x + t / 2))]; });
}
/** The loop to hold on to above them, with the two flat bars that fix it to the tower. */
export function hold(c: Ctx): Mesh[] {
  const [r, bend, faces] = c.arr("steps.loop_tube") as Vec3, at = placed(c, c.arr("steps.loop") as Vec3[]), y = (c.arr("lanes.tower") as number[])[3]!, [half, t] = c.arr("steps.loop_bar") as Vec2;
  return [loop(c, at, r, bend, faces), ...placed(c, c.arr("steps.loop_feet") as Vec3[]).map((p) => block(c, p[0] - half, p[0] + half, y, p[1], p[2] - t / 2, p[2] + t / 2))];
}
/** The hoses that arch over the towers' pivots, left bundle; and at each end a steel fitting. */
export function arches(c: Ctx): { black: Mesh[]; steel: Mesh[] } {
  const r = c.p("hoses.over_radius"), fine = c.arr("hoses.fine") as Vec2, lines = (c.arr("hoses.over") as unknown as Vec3[][]).map((l) => placed(c, l)); return { black: lines.map((l) => hose(c, l, r, fine)), steel: lines.map((l) => fitting(c, l[0]!, l[1]!, r)) };
}
const fitting = (c: Ctx, at: Vec3, to: Vec3, r: number): Mesh => { const [more, long] = c.arr("hoses.fitting") as Vec2; return stud(c, at, [to[0] - at[0], to[1] - at[1], to[2] - at[2]], r * more, long, 8); };
/** The half-round loops beside the cave, between the two plates of a tower, left side. */
export function loops(c: Ctx): Mesh[] { const r = c.p("hoses.loop_radius"), fine = c.arr("hoses.fine") as Vec2, line = c.arr("hoses.loop") as Vec2[]; return (c.arr("hoses.loop_aside") as Vec2[]).map(([y, back]) => hose(c, placed(c, line.map((p): Vec3 => [p[0] + back, y, p[1]])), r, fine)); }
/** The hoses that cross the joint, the front frame's half of each: from the cave's wall to a swivel on the joint's axis, so that nothing stretches when it bends. */
export function crossing(c: Ctx): { black: Mesh[]; steel: Mesh[] } {
  const r = c.p("hoses.cross_radius"), fine = c.arr("hoses.fine") as Vec2, lines = (c.arr("hoses.cross_height") as number[]).flatMap((z, i) => [1, -1].map((m) => (c.arr("hoses.cross") as Vec3[]).map((p): Vec3 => [p[0], m * p[1] * (1 + i / 3), z + p[2]])));
  return { black: lines.map((l) => hose(c, l, r, fine)), steel: lines.map((l) => fitting(c, l[0]!, l[1]!, r)) };
}
/** The rear frame's half: steel pipes from its cross wall to the same swivels, and the swivels. */
export function pipes(c: Ctx): Mesh[] {
  const r = c.p("hoses.pipe_radius"), fine = c.arr("hoses.fine") as Vec2, [sr, half] = c.arr("hoses.swivel") as Vec2, faces = fine[1] * 2 / 3, up = c.arr("hoses.cross_height") as number[], foot = c.arr("hoses.pipe_foot") as number[], line = c.arr("hoses.pipe") as Vec3[];
  return up.flatMap((z, i) => [...[1, -1].flatMap((m) => { const l = line.map((p): Vec3 => [p[0], m * p[1] * (1 + i / 3), z + (foot[i]! - z) * p[2]]); return [hose(c, l, r, [fine[0], faces]), fitting(c, l.at(-1)!, l.at(-2)!, r)]; }), c.kit.translate(c.kit.cylinder(sr, 2 * half, { segments: 2 * faces }), [0, 0, z - half])]);
}
