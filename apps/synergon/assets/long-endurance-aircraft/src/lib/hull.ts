// The skin of the body: what it is at any place behind the nose, smooth between the rows of params/body.toml and quite even where two rows are alike; and the rings
// for its pieces: a whole section, the tub below the hood with the round opening for the camera ball, and a shell over or under a joint.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { mix } from "../../../../generator/skin.ts";
import { x } from "./place.ts";

export interface Row { back: number; half: number; low: number; top: number }
const rowsOf = (c: Ctx) => c.arr("body.rows") as number[][];
export function row(c: Ctx, back: number): Row {
  const rows = rowsOf(c), i = Math.max(1, Math.min(rows.length - 1, rows.findIndex((r) => r[0]! >= back - 1e-9))), a = rows[i - 1]!, b = rows[i]!, h = b[0]! - a[0]!, t = (back - a[0]!) / h;
  const at = (j: number) => {
    const slope = (n: number) => (rows[n + 1]![j]! - rows[n]![j]!) / (rows[n + 1]![0]! - rows[n]![0]!), here = slope(i - 1);
    // no steeper than its neighbours allow, and level at the end of an even stretch: so it never runs past a row
    const bend = (other: number | undefined) => (other === undefined ? here : other * here <= 0 ? 0 : (2 * other * here) / (other + here)), m0 = bend(i > 1 ? slope(i - 2) : undefined), m1 = bend(i < rows.length - 1 ? slope(i) : undefined);
    return (2 * t ** 3 - 3 * t ** 2 + 1) * a[j]! + (t ** 3 - 2 * t ** 2 + t) * h * m0 + (3 * t ** 2 - 2 * t ** 3) * b[j]! + (t ** 3 - t ** 2) * h * m1;
  };
  return { back, half: at(1), low: at(2), top: at(3) };
}
/** Where the rings of a piece stand: at every row, and between them no farther apart than a strip is long. */
export function places(c: Ctx, from: number, to: number): number[] {
  const stops = [from, ...rowsOf(c).map((r) => r[0]!).filter((b) => b > from + 1e-6 && b < to - 1e-6), to], step = c.p("body.step");
  return [...stops.slice(0, -1).flatMap((a, i) => { const b = stops[i + 1]!, n = Math.ceil((b - a) / step - 1e-6); return Array.from({ length: n }, (_, j) => mix(a, b, j / n)); }), to];
}
const power = (c: Ctx) => 2 / c.p("body.square"), bent = (v: number, p: number) => Math.sign(v) * Math.abs(v) ** p;
/** A point of the skin: nought is the middle of the belly, then round by the left side and over the top. */
function skin(c: Ctx, r: Row, a: number): Vec3 { const p = power(c), middle = (r.low + r.top) / 2, high = (r.top - r.low) / 2; return [x(c, r.back), r.half * bent(Math.sin(a), p), middle - high * bent(Math.cos(a), p)]; }
/** Where on the left side the skin is at a height. */
const angleAt = (c: Ctx, r: Row, z: number) => Math.acos(bent(((r.low + r.top) / 2 - z) / ((r.top - r.low) / 2), 1 / power(c)));
const angles = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n));
/** The height of the belly beside the middle. */
export function belly(c: Ctx, r: Row, y: number): number { const e = c.p("body.square"); return (r.low + r.top) / 2 - ((r.top - r.low) / 2) * Math.max(0, 1 - (Math.abs(y) / r.half) ** e) ** (1 / e); }
/** How far out the side is at a height. */
export function side(c: Ctx, r: Row, z: number): number { const e = c.p("body.square"); return r.half * Math.max(0, 1 - (Math.abs(z - (r.low + r.top) / 2) / ((r.top - r.low) / 2)) ** e) ** (1 / e); }

export const whole = (c: Ctx, back: number): Vec3[] => { const n = c.p("body.corners"), r = row(c, back); return Array.from({ length: n }, (_, i) => skin(c, r, (i / n) * 2 * Math.PI)); };
/** From the edge of the opening round to the joint, across under the hood, and back down; then up into the opening. Where there is no opening that is the narrow
 *  line where the two halves of the shell meet, so every ring has as many corners. */
export function tub(c: Ctx, back: number): Vec3[] {
  const r = row(c, back), n = c.p("body.corners") / 2, seam = c.p("body.seam"), [radius, ceiling] = c.arr("body.pocket") as Vec2, off = back - (c.arr("camera.at") as Vec2)[0], wide = Math.sqrt(Math.max(0, radius ** 2 - off ** 2)), open = wide > seam, w = open ? wide : seam;
  const start = Math.asin((w / r.half) ** (1 / power(c))), end = angleAt(c, r, c.p("body.joint")), left = angles(start, end, n).map((a) => skin(c, r, a)), roof = open ? ceiling : left[0]![2] + seam;
  return [...left, ...left.map(([px, y, z]): Vec3 => [px, -y, z]).reverse(), [x(c, back), -w, roof], [x(c, back), w, roof]];
}
/** A shell between the skin and a second one inside it: over a joint at height `z`, or under it. */
export function shell(c: Ctx, back: number, z: number, thick: number, over: boolean): Vec3[] {
  const n = c.p("body.corners") / 2, r = row(c, back), inner: Row = { back, half: r.half - thick, low: r.low + thick, top: r.top - thick };
  const arc = (q: Row) => { const a = angleAt(c, q, z); return (over ? angles(a, 2 * Math.PI - a, n) : angles(-a, a, n)).map((v) => skin(c, q, v)); };
  return [...arc(r), ...arc(inner).reverse()];
}
