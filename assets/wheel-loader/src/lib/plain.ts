// Plain closed bodies for the whole machine: plates seen from the side or from above, links between pins, rods along a line.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../shared/math.ts";

/** An outline as read off the drawing ([ahead of the front axle, above the ground]), in the model. */
export const drawn = (c: Ctx, key: string): Vec2[] => { const [x, z] = c.arr("layout.drawn") as Vec2; return (c.arr(key) as Vec2[]).map((p) => [p[0] + x, p[1] + z]); };
/** One length ahead of the front axle, in the model. */
export const ahead = (c: Ctx, x: number) => x + (c.arr("layout.drawn") as Vec2)[0];
/** A pin of the linkage, against another one: where a part under a joint is drawn. */
export const pin = (c: Ctx, name: string, from?: string): Vec2 => { const p = c.arr(`pins.${name}`) as Vec2, o = from ? c.arr(`pins.${from}`) as Vec2 : [0, 0]; return [p[0] - o[0]!, p[1] - o[1]!]; };
export const shifted = (o: Vec2[], by: Vec2): Vec2[] => o.map((p) => [p[0] - by[0], p[1] - by[1]]);

/** A plate: a side view [x, z], from one distance aside (y) to another. */
export function plate(c: Ctx, side: Vec2[], from: number, to: number, bevel = 0): Mesh {
  const k = c.kit, low = Math.min(from, to), thick = Math.abs(to - from); return k.translate(k.rotate(k.extrude(side, thick, { bevel }), [1, 0, 0], Math.PI / 2), [0, low + thick, 0]);
}
/** A plate seen from above [x, y], from one height to another. */
export const slab = (c: Ctx, plan: Vec2[], low: number, high: number, bevel = 0): Mesh => c.kit.translate(c.kit.extrude(plan, high - low, { bevel }), [0, 0, low]);
export const block = (c: Ctx, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, bevel = 0): Mesh => c.kit.translate(c.kit.box(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), { bevel }), [(x0 + x1) / 2, (y0 + y1) / 2, Math.min(z0, z1)]);
/** The same on both sides of the machine. */
export const both = (c: Ctx, ...m: Mesh[]): Mesh[] => [...m, ...m.map((x) => c.kit.mirrorY(x))];

/** The outline round circles [x, z, radius]: a link with a boss at each pin. */
export function round(circles: [number, number, number][], steps = 24): Vec2[] {
  const all = circles.flatMap(([x, z, r]) => Array.from({ length: steps }, (_, i) => { const a = (i / steps) * 2 * Math.PI; return [x + r * Math.cos(a), z + r * Math.sin(a)] as Vec2; })).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Vec2[]) => { const h: Vec2[] = []; for (const p of list) { while (h.length > 1 && (h.at(-1)![0] - h.at(-2)![0]) * (p[1] - h.at(-2)![1]) - (h.at(-1)![1] - h.at(-2)![1]) * (p[0] - h.at(-2)![0]) <= 1e-9) h.pop(); h.push(p); } return h.slice(0, -1); };
  return [...half(all), ...half(all.reverse())];
}
/** An outline turned and stretched so that two of its points come to lie on two others. */
export function fitted(o: Vec2[], [a, b]: [Vec2, Vec2], [p, q]: [Vec2, Vec2]): Vec2[] {
  const u = [b[0] - a[0], b[1] - a[1]], v = [q[0] - p[0], q[1] - p[1]], n = u[0]! ** 2 + u[1]! ** 2, s = (u[0]! * v[0]! + u[1]! * v[1]!) / n, t = (u[0]! * v[1]! - u[1]! * v[0]!) / n;
  return o.map(([x, z]) => [p[0] + (x - a[0]) * s - (z - a[1]) * t, p[1] + (x - a[0]) * t + (z - a[1]) * s]);
}
/** A sheet of one thickness along a line of points, to the left of the way. */
export function strip(line: Vec2[], thick: number): Vec2[] {
  const n = line.length, side = (i: number) => { const a = line[i]!, b = line[i + 1]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
  const off = line.map((p, i): Vec2 => { const a = side(Math.max(0, i - 1)), b = side(Math.min(n - 2, i)), m = [a[0]! + b[0]!, a[1]! + b[1]!], k = 2 * thick / (m[0]! ** 2 + m[1]! ** 2); return [p[0] + m[0]! * k, p[1] + m[1]! * k]; });
  return [...line, ...off.reverse()];
}
/** A mudguard: a thin shell under the upper side of its outline (the first points of it), with the whole outline as a lip at the outer edge. */
export function guard(c: Ctx, key: string, from: number, to: number): Mesh[] {
  const o = drawn(c, `${key}.outline`), [n, t, lip] = c.arr(`${key}.shell`) as Vec3; return [plate(c, strip(o.slice(0, n), t), from, to - lip), plate(c, o, to - lip, to)];
}
/** A round bar from one point to another. */
export const bar = (c: Ctx, a: Vec3, b: Vec3, r: number, segments = 24): Mesh => c.kit.tubePath([a, b], r, { segments });
/** A round body along x: from, to, radius; hollow with an inner radius. */
export const along = (c: Ctx, x0: number, x1: number, r: number, segments = 32): Mesh => c.kit.translate(c.kit.rotate(c.kit.cylinder(r, x1 - x0, { segments }), [0, 1, 0], Math.PI / 2), [x0, 0, 0]);
/** The eye of a cylinder about a pin across the machine, at x. */
export const eye = (c: Ctx, x: number, r: number, half: number, segments = 32): Mesh => c.kit.translate(c.kit.rotate(c.kit.cylinder(r, 2 * half, { segments }), [1, 0, 0], Math.PI / 2), [x, half, 0]);
export const moved = (c: Ctx, by: Vec3, ...parts: Part[]): Part[] => c.kit.mapParts(parts, (m) => c.kit.translate(m, by));
/** A cylinder's barrel along x: its foot's eye round the origin, a neck of a given radius from there to where the barrel starts, closed at the foot, at the other end a gland close round the rod. */
export function barrel(c: Ctx, length: number, outer: number, inner: number, rod: number, foot: Mesh, start: number, neck: number, segments = 40): Mesh[] {
  const k = c.kit, floor = outer - inner, l = length - start, gland = l - 2 * floor, close = rod * 1.02;
  return [foot, along(c, 0, start, neck, 24), k.translate(k.rotate(k.revolve([[0, 0], [outer, 0], [outer, l], [close, l], [close, gland], [inner, gland], [inner, floor], [0, floor]], { segments }), [0, 1, 0], Math.PI / 2), [start, 0, 0])];
}
