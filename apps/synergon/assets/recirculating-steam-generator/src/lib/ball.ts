// The half ball at the bottom: directions on it, its two faces with the openings, and the necks that stand on it.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import { type Vec2, type Vec3, add, cross, dot, mul, norm, sub } from "../../../../generator/math.ts";
import { type Holes, type Loop, Skin, TAU, aim, turned } from "../../../../generator/skin.ts";

export const AROUND = 96, NECK = 80, SIDES = 32, SMALL = 24, ROD = 8, TUBE = 6;   // points round the shell, a neck with studs, an opening, a small pipe, a rod, a tube
const SECTORS = 6, ARC = 16, STEPS = 8;   // the openings lie in the middle of a sixth of the ball each; pieces of its edges
/** A direction from the middle of the ball: `down` from straight down, `round` from X. */
export const towards = (down: number, round: number): Vec3 => [Math.sin(down) * Math.cos(round), Math.sin(down) * Math.sin(round), -Math.cos(down)];
export const middle = (c: Ctx): Vec3 => [0, 0, -c.p("sheet.thick")];

/** The four openings: which sixth, and how wide. The cold nozzle on X, the hot one opposite, the manways on the side of the platform. */
export function openings(c: Ctx) {
  const [, down] = c.arr("head.strip") as Vec3, [hot, cold] = c.arr("manway.round") as Vec2, one = (round: number, bore: number) => ({ round, bore, along: towards(down, round) });
  return { out: one(0, c.p("head.bore_out") / 2), into: one(Math.PI, c.p("head.bore_in") / 2), hot: one(hot, c.p("manway.bore") / 2), cold: one(cold, c.p("manway.bore") / 2) };
}
/** One face of the half ball, from its lowest point up to its edge; gives back the edge and the loops of the openings. */
export function face(c: Ctx, s: Skin, radius: number): { edge: Loop; holes: Loop[] } {
  const [from, , to] = c.arr("head.strip") as Vec3, [, , zc] = middle(c), at = (down: number, round: number): Vec3 => add([0, 0, zc], mul(towards(down, round), radius));
  const circle = (down: number) => s.loop(Array.from({ length: AROUND }, (_, i) => at(down, (i / AROUND - 0.5 / SECTORS) * TAU))), all = Object.values(openings(c)), holes = new Map<number, Loop>();
  let last = circle(from / STEPS); s.fan(last, at(0, 0)); for (let i = 2; i <= STEPS; i++) { const next = circle(from * i / STEPS); s.strip(last, next); last = next; }
  for (let q = 0; q < SECTORS; q++) {
    const mid = q / SECTORS * TAU, open = all.findIndex((o) => Math.cos(o.round - mid) > Math.cos(TAU / SECTORS / 4)), round = (i: number) => mid + (i / ARC - 0.5) * TAU / SECTORS, down = (j: number) => from + (to - from) * j / STEPS;
    if (open < 0) { const rows = Array.from({ length: STEPS + 1 }, (_, j) => s.loop(Array.from({ length: ARC + 1 }, (_, i) => at(down(j), round(i))))); for (let j = 0; j < STEPS; j++) s.strip(rows[j]!, rows[j + 1]!, true); continue; }
    const { along, bore } = all[open]!, e1 = norm(cross([0, 0, 1], along)), e2 = cross(along, e1), border: Vec3[] = [];
    for (let i = 0; i <= ARC; i++) border.push(at(to, round(i))); for (let j = STEPS - 1; j > 0; j--) border.push(at(down(j), round(ARC)));
    for (let i = ARC; i >= 0; i--) border.push(at(from, round(i))); for (let j = 1; j < STEPS; j++) border.push(at(down(j), round(0)));
    // rings on the ball round the opening, so that the face stays round between it and its border
    const ring = (r: number) => s.loop(Array.from({ length: SIDES }, (_, i) => { const a = (i + 0.5) / SIDES * TAU; return add([0, 0, zc], add(mul(along, Math.sqrt(radius * radius - r * r)), add(mul(e1, r * Math.cos(a)), mul(e2, r * Math.sin(a))))); }));
    const most = radius * Math.sin((to - from) / 2), turn = (p: Vec3) => { const d = sub(p, [0, 0, zc]); return Math.atan2(dot(d, e2), dot(d, e1)); }, near = (r: number) => bore + (most - bore) * r, L = [ring(bore), ring(near(1 / 3)), ring(near(2 / 3))];
    s.strip(L[0]!, L[1]!); s.strip(L[1]!, L[2]!); s.zip(L[2]!, s.loop(border), turn); holes.set(open, L[0]!);
  }
  last = circle(to); for (let i = 1; i <= STEPS; i++) { const next = circle(to + (TAU / 4 - to) * i / STEPS); s.strip(last, next); last = next; }
  return { edge: last, holes: all.map((_, i) => holes.get(i)!) };
}
/** Points on one of these balls take the ball's own direction, so that few triangles look round. */
export function round(m: Mesh, at: Vec3, radii: readonly number[], fine: number): Mesh {
  const normals = m.normals.slice();
  for (let i = 0; i < m.positions.length; i += 3) {
    const d = sub(m.positions.slice(i, i + 3) as Vec3, at), l = Math.hypot(...d); if (!radii.some((r) => Math.abs(l - r) < fine)) continue;
    const n = normals.slice(i, i + 3) as Vec3, way = dot(d, n) / l; if (4 * way * way < 3) continue;   // the wall of an opening keeps its own
    for (let j = 0; j < 3; j++) normals[i + j] = Math.sign(way) * d[j]! / l;
  }
  return { ...m, normals };
}
/** A turned piece whose Z runs out of the ball along `along`, its 0 in the middle of the ball. */
export const outOf = (c: Ctx, mesh: Mesh, along: Vec3): Mesh => aim(c.kit, mesh, middle(c), along);
/** A neck on the ball: bore, outer radius, and how far from the middle it ends; blind holes for studs in its face. */
export function neck(c: Ctx, bore: number, out: number, end: number, seg: number, holes?: Holes): Mesh {
  const [, R] = c.arr("head.ball") as Vec2, b = bore + c.p("fits.gap"), foot = (r: number) => Math.sqrt(R * R - r * r) - c.p("fits.sunk"), e = c.p("fits.edge");
  return turned(c.kit, [[b, foot(b)], [out, foot(out)], [out, end - e], [out - e, end], [b, end]], seg, holes ? { holes } : {});
}
/** The same on a round wall that stands upright: turned about Z, then laid along `round` at a height. `line` is [radius, distance from the axis]. */
export const outOfWall = (k: Kit, line: Vec2[], seg: number, turn: number, height: number): Mesh => aim(k, turned(k, line, seg), [0, 0, height], [Math.cos(turn), Math.sin(turn), 0]);
