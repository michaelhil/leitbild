// Plain steelwork: slabs between limits, members between two points, plates with an eye, handrails along a line. Used by every group of the crane.
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { aim, eyePlate, TAU } from "../../../../generator/skin.ts";

export const span = (p: Vec3, q: Vec3) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
const way = (p: Vec3, q: Vec3): Vec3 => [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
/** A block between two limits along each axis. */
export const slab = (k: Kit, x: Vec2, y: Vec2, z: Vec2): Mesh => k.translate(k.box(x[1] - x[0], y[1] - y[0], z[1] - z[0]), [(x[0] + x[1]) / 2, (y[0] + y[1]) / 2, z[0]]);
/** A square member from p to q. In an upright plane along X or Y its `sy` or `sx` stays level. */
export const beam = (k: Kit, p: Vec3, q: Vec3, sx: number, sy: number): Mesh => aim(k, k.box(sx, sy, span(p, q)), p, way(p, q));
/** A round member from p to q. */
export const rod = (k: Kit, p: Vec3, q: Vec3, r: number, n: number): Mesh => aim(k, k.cylinder(r, span(p, q), { segments: n }), p, way(p, q));
/** A round member that stands slanting on a level deck at p: raised so far that no part of its foot is under the deck. */
export const stand = (k: Kit, p: Vec3, q: Vec3, r: number, n: number): Mesh => rod(k, [p[0], p[1], p[2] + (r * Math.hypot(q[0] - p[0], q[1] - p[1])) / span(p, q)], q, r, n);
/** A round body along Y: its middle in X and Z, from and to along Y. */
export const across = (k: Kit, x: number, z: number, y: Vec2, r: number, n: number): Mesh => k.translate(k.rotate(k.cylinder(r, y[1] - y[0], { segments: n }), [1, 0, 0], -TAU / 4), [x, y[0], z]);
/** A round body along X: its middle in Y and Z, from and to along X. */
export const along = (k: Kit, x: Vec2, y: number, z: number, r: number, n: number): Mesh => k.translate(k.rotate(k.cylinder(r, x[1] - x[0], { segments: n }), [0, 1, 0], TAU / 4), [x[0], y, z]);
/** An upright plate in X and Z with a round end about its eye at the origin, reaching `reach` along X with a depth `deep` there (its lower and upper side); `y` is its middle, `t` its thickness. */
export function lug(k: Kit, r: number, hole: number, reach: number, deep: Vec2, y: number, t: number, n: number): Mesh {
  const s = Math.sign(reach), half = Math.max(3, n / 2), arc = Array.from({ length: half + 1 }, (_, i): Vec2 => { const a = TAU / 4 + (Math.PI * i) / half; return [s * r * Math.cos(a), r * Math.sin(a)]; });
  const outline: Vec2[] = [...arc, [reach, deep[0]], [reach, deep[1]]];
  return k.translate(k.rotate(eyePlate(k, s > 0 ? outline : outline.slice().reverse(), [0, 0], hole, t, n), [1, 0, 0], TAU / 4), [0, y + t / 2, 0]);
}
/** How many bays of about `pitch` a length has. */
export const bays = (long: number, pitch: number) => Math.max(1, Math.round(long / pitch));
/** Where the stiffeners of a box stand, between its ends, and with them the brackets that hold something to it. */
export const stations = (from: number, to: number, pitch: number) => { const n = bays(to - from, pitch); return Array.from({ length: n - 1 }, (_, i) => from + ((to - from) * (i + 1)) / n); };
/** A ladder from p to q (the middles of its foot and head), its rungs level along X or Y: width, thickness of a side bar, distance of the rungs. */
export function ladder(k: Kit, p: Vec3, q: Vec3, rungs: "x" | "y", [wide, t, pitch]: number[]): Mesh[] {
  const off = (v: Vec3, s: number): Vec3 => rungs === "x" ? [v[0] + s, v[1], v[2]] : [v[0], v[1] + s, v[2]], n = bays(q[2] - p[2], pitch!), at = (u: number): Vec3 => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u];
  return [...[1, -1].map((s) => beam(k, off(p, (s * wide!) / 2), off(q, (s * wide!) / 2), t!, t!)), ...Array.from({ length: n }, (_, i) => { const m = at((i + 1 / 2) / n); return beam(k, off(m, -wide! / 2), off(m, wide! / 2), t! / 2, t! / 2); })];
}
/** A handrail along a line of points at deck level: posts at every corner and between, a top rail and a knee rail. */
export function handrail(k: Kit, line: Vec3[], [high, knee, t, pitch]: number[]): Mesh[] {
  const out: Mesh[] = [], post = ([x, y, z]: Vec3) => k.translate(k.box(t!, t!, high!), [x, y, z]);
  line.slice(1).forEach((q, i) => {
    const p = line[i]!, n = bays(span(p, q), pitch!), at = (s: number): Vec3 => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s, p[2] + (q[2] - p[2]) * s], up = (v: Vec3, h: number): Vec3 => [v[0], v[1], v[2] + h];
    for (let j = i ? 1 : 0; j <= n; j++) out.push(post(at(j / n)));
    for (const h of [high! - t!, knee!]) out.push(beam(k, up(p, h), up(q, h), t!, t!));
  });
  return out;
}
