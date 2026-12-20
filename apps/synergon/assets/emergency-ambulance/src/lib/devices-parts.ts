// Small pieces that several devices have: faces that look at the aisle, keys, knobs, gauges, hoses, couplings. No sizes in here.
import type { Ctx } from "../../../../generator/assemble.ts";
import { box, circleOutline, cylinder, extrude, loft, merge, offsetOutline, place, rectOutline, revolve, rotate, roundedRectOutline, shade, type Mesh } from "../../../../generator/kit.ts";
import { bends } from "../../../../generator/lattice.ts";
import { add, cross, dot, mul, norm, sub, type Vec2, type Vec3 } from "../../../../generator/math.ts";
import { frame, panel, ribbon, softRect, type Surface } from "../../../../generator/panels.ts";

/** The parameters of one thing: one number, a list, a list of lists. */
export const sizes = (c: Ctx, thing: string) => ({ n: (key: string) => c.p(`${thing}.${key}`), a: (key: string) => c.arr(`${thing}.${key}`) as number[], l: (key: string) => c.arr(`${thing}.${key}`) as number[][] });
export const range = (n: number) => [...Array(n).keys()];
export const vec = (p: number[]) => p as unknown as Vec3;

/** A flat face that looks at the aisle and leans back by `lean`; its line b = 0 is at y, z. On it a runs to the right, b up, d out. */
export function face(y: number, z: number, lean = 0) {
  const at: Surface = (a, b, d) => [a, y + b * Math.sin(lean) - d * Math.cos(lean), z + b * Math.cos(lean) + d * Math.sin(lean)];
  return { at, put: (m: Mesh, a: number, b: number, d = 0) => place(m, at(a, b, d), [Math.PI / 2 - lean, 0, 0]) };
}
export type Face = ReturnType<typeof face>;

/** A drawing of [y, z] pushed along x, from x0 to x1. */
export const across = (outline: Vec2[], x0: number, x1: number, bevel: number) => place(rotate(extrude(outline, x1 - x0, { bevel }), [1, 1, 1], (2 * Math.PI) / 3), [x0, 0, 0]);
/** A bumper round an outline: the section's points are [out of the outline, depth]. */
export const band = (outline: Vec2[], section: number[][], at: Surface): Mesh => {
  const n = outline.length, m = section.length, pts = section.flatMap(([out, d]) => offsetOutline(outline, -out!).map(([a, b]) => at(a, b, d!))), tris: number[] = [];
  for (let s = 0; s < m; s++) for (let i = 0; i < n; i++) { const t = (s + 1) % m, j = (i + 1) % n; tris.push(s * n + i, s * n + j, t * n + j, s * n + i, t * n + j, t * n + i); }
  return shade(pts, tris, { orient: true });
};

/** An outline raised into a body with soft edges: each level is [how far inside the outline, height]. */
export const pillow = (outline: Vec2[], levels: number[][]) => loft(levels.map(([by, z]) => offsetOutline(outline, by!).map(([a, b]): Vec3 => [a, b, z!])));

/** A key: a block with its upper edges broken. */
export const key = (w: number, h: number, t: number) => extrude(rectOutline(w, h), t, { bevelTop: t / 3 });
/** Keys in a line on a face: [a, b, width, height, thickness, how many, step along a, step along b]; small marks are
 *  plain blocks. */
export const keys = (on: Face, [a, b, w, h, t, n, da, db]: number[], d: number, piece: (w: number, h: number, t: number) => Mesh = key) => merge(range(n!).map((i) => on.put(piece(w!, h!, t!), a! + i * da!, b! + i * db!, d)));
/** A knob with grip flutes: [radius, height, flutes, their depth]. */
export const knob = ([r, h, n, deep]: number[]) => extrude(range(4 * n!).map((i): Vec2 => { const a = (i * Math.PI) / (2 * n!), q = i % 4 < 2 ? r! : r! - deep!; return [q * Math.cos(a), q * Math.sin(a)]; }), h!, { bevelTop: deep! });
/** A round gauge on z = 0, [radius, depth, rim, sides]: its case with the rim, the scale and the needle in the rim's colour, and the dial. */
export function gauge([r, h, w, n]: number[]): { rim: Mesh; dial: Mesh } {
  const low = h! - w!, up: Surface = (a, b, d) => [a, b, d], far = r! - 5 * w! / 2, scale = range(11).map((i): Vec2 => { const t = (Math.PI * (25 - 3 * i)) / 20; return [far * Math.cos(t), far * Math.sin(t)]; });
  const needle = place(box(r! - 2 * w!, w! / 2, w! / 4), [0, 0, low + w! / 4], [0, 0, (3 * Math.PI) / 4]);
  return { rim: merge(revolve([[0, 0], [r!, 0], [r!, h! - w! / 3], [r! - w! / 3, h!], [r! - w!, h!], [r! - w!, low], [0, low]], { segments: n }), ribbon(scale, w! / 2, up, low, low + w! / 2), needle), dial: place(cylinder(r! - w!, w! / 4, { segments: n }), [0, 0, low]) };
}

/** A lit screen, its picture upright on the face that it is put on. */
export function screen(w: number, h: number, t: number): Mesh {
  const at: Vec2[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]], pts = [0, t].flatMap((z) => at.map(([a, b]): Vec3 => [(a * w) / 2, (b * h) / 2, z])), uvs = [0, 1].flatMap(() => at.map(([a, b]): Vec2 => [(a + 1) / 2, (1 - b) / 2]));
  return shade(pts, [4, 5, 6, 4, 6, 7, 0, 2, 1, 0, 3, 2, ...range(4).flatMap((i) => { const j = (i + 1) % 4; return [i, j, j + 4, i, j + 4, i + 4]; })], { uvs });
}
/** The frame that stands round a screen. */
export const surround = (on: Face, a: number, b: number, w: number, h: number, t: number, d0: number, d1: number) => { const r = (g: number) => softRect(a - w / 2 - g, b - h / 2 - g, a + w / 2 + g, b + h / 2 + g, t, 2); return frame(r(t), r(0), on.at, d0, d1); };
/** A plate on a face between two corners: [a0, b0, a1, b1, corner, thickness]. */
export const plate = (on: Face, [a0, b0, a1, b1, r, t]: number[], d = 0) => panel(softRect(a0!, b0!, a1!, b1!, r!, 3), on.at, d, d + t!, { bevel: t! / 3 });

/** A line with its corners rounded to radius r, with as many steps as each turn needs. */
export const curve = (points: Vec3[], r: number): Vec3[] => [points[0]!, ...points.slice(1, -1).flatMap((p, i) => { const a = points[i]!, b = points[i + 2]!, turn = Math.acos(Math.min(1, dot(norm(sub(p, a)), norm(sub(b, p))))); return bends([a, p, b], r, Math.ceil(2 * turn)).slice(1, -1); }), points.at(-1)!];

/** A soft line through points, n steps from each to the next. */
export const flow = (p: Vec3[], n: number): Vec3[] => [...p.slice(1).flatMap((b, i) => {
  const a = p[i]!, before = p[i - 1] ?? sub(mul(a, 2), b), after = p[i + 2] ?? sub(mul(b, 2), a), q1 = sub(b, before), q2 = sub(add(mul(before, 2), mul(b, 4)), add(mul(a, 5), after)), q3 = sub(add(mul(a, 3), after), add(before, mul(b, 3)));
  return range(n).map((s) => add(a, mul(add(mul(q1, s / n), add(mul(q2, (s / n) ** 2), mul(q3, (s / n) ** 3))), 1 / 2)));
}), p.at(-1)!];

/** A section drawn along a line, its ends closed. `first` is where the section's own x points at the start. */
export function strand(path: Vec3[], section: Vec2[], first: Vec3): Mesh {
  const last = path.length - 1; let u = first;
  return loft(path.map((p, i) => {
    const t = norm(sub(path[Math.min(i + 1, last)]!, path[Math.max(i - 1, 0)]!)); u = norm(sub(u, mul(t, dot(u, t)))); const v = cross(t, u);
    return section.map(([x, y]) => add(p, add(mul(u, x), mul(v, y))));
  }), { crease: 80 });
}
/** Any direction across a line's start. */
const beside = (path: Vec3[]): Vec3 => { const t = norm(sub(path[1]!, path[0]!)); return norm(cross(Math.abs(t[2]) < Math.SQRT1_2 ? [0, 0, 1] : [1, 0, 0], t)); };
export const hose = (path: Vec3[], r: number, n: number) => strand(path, circleOutline(r, n), beside(path));
/** A turned piece: [radius, height] from the axis to the axis. */
export const turned = (profile: number[][], n: number, crease?: number) => revolve(profile as Vec2[], { segments: n, crease });
/** A socket for a quick coupling on z = 0: its core, [radius, height, bore, depth of the bore, sides], and the release ring round it,
 *  [radius, ribs, their depth]. */
export function socket([r, h, bore, deep, n]: number[], [far, m, w]: number[]): { core: Mesh; ring: Mesh } {
  const pin = place(cylinder(bore! / 3, deep! - w!, { segments: 6 }), [0, 0, h! - deep!]), low = h! / 4, high = h! * 3 / 4, b = w! / 2;
  return {
    core: merge(turned([[0, 0], [r!, 0], [r!, h! - b], [r! - b, h!], [bore!, h!], [bore!, h! - deep!], [0, h! - deep!]], n!), pin),
    ring: merge(turned([[r!, low], [far! - b, low], [far!, low + b], [far!, high - b], [far! - b, high], [r!, high], [r!, low]], n!), range(m!).map((i) => { const a = (2 * Math.PI * i) / m!; return place(box(2 * w!, (Math.PI * far!) / m!, high - low - 2 * w!), [far! * Math.cos(a), far! * Math.sin(a), low + w!], [0, 0, a]); })),
  };
}
/** A rounded bar's section. */
export const oval = (w: number, t: number, n = 2) => roundedRectOutline(w, t, Math.min(w, t) / 2, n);
