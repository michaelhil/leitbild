// What the cab is fitted to, as surfaces: the inside of the body's skin, the windscreen, the face and the top of the dashboard. They follow
// the skin, so the cab stays inside the body when its shape changes. And the few ways of drawing that its pieces share.
import type { Ctx } from "../../../../generator/assemble.ts";
import { loft, transform, type Mesh } from "../../../../generator/kit.ts";
import { add, mul, type Vec2, type Vec3 } from "../../../../generator/math.ts";
import { softRect, type Surface } from "../../../../generator/panels.ts";
import { bodySkin, eased } from "./body-skin.ts";

export function cabRoom(c: Ctx) {
  const skin = bodySkin(c), gap = c.p("body.sheet") + c.p("cab.clear"), [x0] = c.arr("layout.dashboard") as Vec2, bow = eased(c.arr("cab.dash_bow"));
  const [low, high, lean] = c.arr("cab.dash_face") as Vec3, [lipBack, lip, foreZ, ahead] = c.arr("cab.dash_deck") as number[];
  const halved = (from: number, to: number, beyond: (v: number) => boolean) => { for (let i = 0; i < c.p("cab.halvings"); i++) { const m = (from + to) / 2; if (beyond(m)) to = m; else from = m; } return (from + to) / 2; };
  /** Half the clear width at a place along and a height. */
  const half = (x: number, z: number) => skin.half(x, z) - gap;
  /** The inner side of the windscreen, and of the bonnet below it: x at a place across and a height. */
  const screen = (y: number, z: number) => {
    const at = (u: number) => { const { flat, corner } = skin.point(u); return skin.wrap(u, halved(0, flat + 2 * corner, (q) => skin.wrap(u, q, -gap)[1] > Math.abs(y)), -gap); };
    return at(halved(skin.over(x0 - 0.5), skin.over(skin.front - gap), (u) => at(u)[2] < z))[0];
  };
  /** The front edge of the dashboard's top, along the windscreen. */
  const known = new Map<number, number>(), fore = (y: number) => { const w = Math.abs(y); if (!known.has(w)) known.set(w, screen(w, foreZ) - ahead); return known.get(w)!; };
  const edge = (y: number) => x0 + bow(Math.abs(y));
  return {
    half, fore, x0, low, high, lipBack, lip, foreZ, faceTilt: -Math.atan2(lean, high - low),
    /** The side's inner face: x and z, `d` metres into the cab. */
    side: (sign: number): Surface => (x, z, d) => [x, sign * (half(x, z) - d), z],
    /** Under the roof: x and metres across, `d` metres down into the cab. */
    roof: ((x, q, d) => skin.wrap(skin.over(x), q, -gap - d)) as Surface,
    /** The roof's corner over x: metres across where it begins, and where the side under it has come down to height z (or the corner ends). */
    corner: (x: number, z: number): Vec2 => { const u = skin.over(x), { flat, corner } = skin.point(u), end = flat + (corner * Math.PI) / 2; return [flat, end + Math.max(0, skin.wrap(u, end, -gap)[2] - z)]; },
    /** The face of the dashboard that the crew looks at: y and z, `d` metres out to the rear. */
    front: ((y, z, d) => [edge(y) + (lean * (high - z)) / (high - low) - d, y, z]) as Surface,
    /** The top of the dashboard: x and y, `d` metres up. */
    top: ((x, y, d) => [x, y, lip + ((foreZ - lip) * (x - edge(y) - lipBack)) / (fore(y) - edge(y) - lipBack) + d]) as Surface,
  };
}
export type CabRoom = ReturnType<typeof cabRoom>;

/** A flat drawing that somebody in the cab looks at: a to their right, b up, d towards them. `tilt` leans it back, `yaw` turns it to the driver. */
export interface Plane { at: Surface; mesh: (m: Mesh) => Mesh }
export function plane(p: Vec3, tilt: number, yaw = 0): Plane {
  const [ct, st, cy, sy] = [Math.cos(tilt), Math.sin(tilt), Math.cos(yaw), Math.sin(yaw)], r: Vec3 = [-sy, -cy, 0], u: Vec3 = [cy * st, -sy * st, ct], n: Vec3 = [-cy * ct, sy * ct, st];
  return { at: (a, b, d) => add(p, add(mul(r, a), add(mul(u, b), mul(n, d)))), mesh: (m) => transform(m, [r[0], u[0], n[0], p[0], r[1], u[1], n[1], p[1], r[2], u[2], n[2], p[2], 0, 0, 0, 1]) };
}
/** An outline in x and z pushed across the cab from y0 to y1. */
export const across = (outline: Vec2[], y0: number, y1: number, crease?: number): Mesh => loft([y0, y1].map((y) => outline.map(([x, z]): Vec3 => [x, y, z])), { crease });
/** Corners [x, y, radius], each radius in the same number of points whatever its angle, so that sections of one kind can be joined. */
export const soften = (corners: number[][], n: number): Vec2[] => corners.flatMap(([x, y, r], i) => {
  if (!r) return [[x, y] as Vec2];
  const to = (p: number[]): Vec2 => { const l = Math.hypot(p[0] - x, p[1] - y); return [x + ((p[0] - x) * r) / l, y + ((p[1] - y) * r) / l]; }, s = to(corners[(i + corners.length - 1) % corners.length]), e = to(corners[(i + 1) % corners.length]);
  return Array.from({ length: n + 1 }, (_, k): Vec2 => { const t = k / n, q = 1 - t; return [q * q * s[0] + 2 * q * t * x + t * t * e[0], q * q * s[1] + 2 * q * t * y + t * t * e[1]]; });
});
/** A rectangle given by its middle, its size and its corner radius. */
export const rect = ([a, b, w, h, r]: number[], n = 3): Vec2[] => softRect(a - w / 2, b - h / 2, a + w / 2, b + h / 2, r, n);
/** Two outlines, one inside the other, given the same number of points: one on each line from the hole's middle through a corner of either. */
export function matched(outer: Vec2[], hole: Vec2[], draw: (outer: Vec2[], hole: Vec2[]) => Mesh): Mesh {
  const m = [0, 1].map((i) => hole.reduce((s, p) => s + p[i], 0) / hole.length), turn = (p: Vec2) => Math.atan2(p[1] - m[1], p[0] - m[0]), angles = [...outer, ...hole].map(turn).sort((a, b) => a - b).filter((a, i, all) => !i || a - all[i - 1] > 1 / 99);
  const meet = (o: Vec2[], a: number): Vec2 => { let far = 0; o.forEach((p, i) => { const q = o[(i + 1) % o.length], e = [q[0] - p[0], q[1] - p[1]], d = Math.cos(a) * e[1] - Math.sin(a) * e[0]; if (!d) return; const w = [p[0] - m[0], p[1] - m[1]], s = (w[0] * e[1] - w[1] * e[0]) / d, t = (w[0] * Math.sin(a) - w[1] * Math.cos(a)) / d; if (s > 0 && t > -1e-9 && t < 1 + 1e-9) far = Math.max(far, s); }); return [m[0] + far * Math.cos(a), m[1] + far * Math.sin(a)]; };
  return draw(angles.map((a) => meet(outer, a)), angles.map((a) => meet(hole, a)));
}
