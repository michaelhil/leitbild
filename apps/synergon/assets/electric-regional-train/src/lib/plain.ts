// What every group needs: blocks told by where they begin and end, drawings stood up in the train, and where each car has its middle.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";

export type Six = readonly [number, number, number, number, number, number];
/** A block: [from, to] ahead, [from, to] to the left, [from, to] up. */
export const block = (k: Kit, [a, b, c, d, e, f]: Six, bevel = 0): Mesh => k.translate(k.box(b - a, d - c, f - e, { bevel }), [(a + b) / 2, (c + d) / 2, e]);
/** What stands on the left, and the same on the right. */
export const pair = (k: Kit, ...left: Mesh[]): Mesh[] => [...left, ...left.map((m) => k.mirrorY(m))];
/** A drawing [ahead, up] made solid between two places across the train. */
export const wide = (k: Kit, outline: Vec2[], from: number, to: number): Mesh => k.translate(k.rotate(k.extrude(outline, to - from), [1, 0, 0], Math.PI / 2), [0, to, 0]);
/** What was drawn as [aside, up] and built toward the reader now stands across the train, that way ahead, from `x`. */
export const facing = (k: Kit, m: Mesh, x: number): Mesh => { const a = Math.sqrt(1 / 3); return k.translate(k.rotate(m, [a, a, a], 2 * Math.PI / 3), [x, 0, 0]); };
/** What was built upward now points to the left. */
export const across = (k: Kit, m: Mesh): Mesh => k.rotate(m, [1, 0, 0], -Math.PI / 2);
/** A value between the points of a line [at, value], which rise in `at`. */
export function line(points: Vec2[], at: number): number {
  const i = Math.max(1, points.findIndex((p) => p[0] >= at)), [a, b] = at > points.at(-1)![0] ? points.slice(-2) as [Vec2, Vec2] : [points[i - 1]!, points[i]!];
  return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (at - a[0]) / (b[0] - a[0])));
}
/** The same with its corners rounded: a curve through all the points that nowhere swings beyond them. */
export function smooth(points: Vec2[], at: number): number {
  const i = Math.min(points.length - 1, Math.max(1, points.findIndex((p) => p[0] >= at))), n = points.length, steep = (j: number) => (points[j]![1] - points[j - 1]![1]) / (points[j]![0] - points[j - 1]![0]);
  const slope = (j: number) => { if (j === 0) return steep(1); if (j === n - 1) return steep(n - 1); const a = steep(j), b = steep(j + 1); return a * b > 0 ? 2 * a * b / (a + b) : 0; };
  const [p, q] = [points[i - 1]!, points[i]!], d = q[0] - p[0], u = Math.max(0, Math.min(1, (at - p[0]) / d)), v = 1 - u;
  return p[1] * v * v * (1 + 2 * u) + q[1] * u * u * (1 + 2 * v) + d * u * v * (slope(i - 1) * v - slope(i) * u);
}
export const list = <T = number[]>(c: Ctx, key: string) => c.arr(key) as unknown as T[];
/** The rows of a list that begin with this car's number, without it. */
export const ofCar = (c: Ctx, key: string, car: number) => list(c, key).filter((r) => r[0] === car).map((r) => r.slice(1));
/** The two bogies each car lies on; it has its origin midway between them, on top of the rail. */
export const ON = [[0, 1], [1, 2], [3, 4], [4, 5], [5, 6]] as const;
export const middle = (c: Ctx, car: number): number => { const b = c.arr("bogie.places") as number[], [i, j] = ON[car - 1]!; return (b[i]! + b[j]!) / 2; };
/** Where a car's body begins and ends, behind the front coupler's face. */
export function ends(c: Ctx, car: number): Vec2 { const cars = c.arr("train.cars") as number[], gaps = c.arr("train.gaps") as number[]; let s = 0; for (let i = 0; i + 1 < car; i++) s += cars[i]! + gaps[i]!; return [s, s + cars[car - 1]!]; }
/** A block told by places behind the coupler's face, in a car whose origin is at `mid`. */
export const along = (k: Kit, mid: number, [a, b, c, d, e, f]: number[], bevel = 0): Mesh => block(k, [mid - b!, mid - a!, c!, d!, e!, f!], bevel);
export const doorsOf = (c: Ctx, car: number): Vec2 => (c.arr("door.places") as number[]).slice(2 * car - 2, 2 * car) as Vec2;
/** The low floor of a car goes from here to there. */
export const lowFloor = (c: Ctx, car: number): Vec2 => { const [a, b] = doorsOf(c, car), r = c.p("floor.reach"); return [a - r, b + r]; };
export type { Vec2, Vec3 };
