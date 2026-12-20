// Distance fields of a pump about a horizontal shaft along X, for generator/field.ts: what its primitives do not say. No sizes in here;
// they come from params/pump.toml through src/pump.ts. A field is negative inside.
import type { Field } from "../../../../generator/field.ts";
import { polygonDistance } from "../../../../generator/casting.ts";
import type { Vec2 } from "../../../../generator/math.ts";

const TAU = 2 * Math.PI;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const wrap = (a: number) => ((a % TAU) + TAU) % TAU;
const rounded2 = (u: number, v: number, r: number) => { const o = Math.max(u, v); return (o <= 0 ? o : Math.hypot(Math.max(u, 0), Math.max(v, 0))) - r; };

/** A closed outline [radius, x] turned about the shaft. */
export const turnX = (outline: Vec2[]): Field => { const d = polygonDistance(outline); return (x, y, z) => d(Math.hypot(y, z), x); };
/** `n` copies round the shaft of a field drawn at the angle 0 (towards +Y; angles grow towards +Z), the first at `start`. */
export const roundX = (f: Field, n: number, start = 0): Field => (x, y, z) => {
  const step = TAU / n, a = Math.atan2(z, y), t = -start - Math.round((a - start) / step) * step, c = Math.cos(t), s = Math.sin(t);
  return f(x, c * y - s * z, s * y + c * z);
};
/** A rectangle across the shaft (y from y0 to y1, z from z0 to z1), its corners rounded by `rc`, pushed along X from x0 to x1, the edges
 *  of its two ends rounded by `re`. */
export const roundedSection = (y0: number, y1: number, z0: number, z1: number, rc: number, x0: number, x1: number, re = 0): Field => {
  const cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, hy = (y1 - y0) / 2 - rc - re, hz = (z1 - z0) / 2 - rc - re, cx = (x0 + x1) / 2, hx = (x1 - x0) / 2 - re;
  return (x, y, z) => rounded2(Math.abs(x - cx) - hx, rounded2(Math.abs(y - cy) - hy, Math.abs(z - cz) - hz, rc), re);
};
/** Above or below the level z0. */
export const above = (z0: number): Field => (_x, _y, z) => z0 - z;
export const below = (z0: number): Field => (_x, _y, z) => z - z0;

/** A smooth curve through the control points [r, x] (a Bezier curve), read as x at a radius; flat beyond its ends. */
export function curve(p: Vec2[], steps: number): (r: number) => number {
  const n = p.length - 1, binom = (k: number) => { let b = 1; for (let i = 1; i <= k; i++) b = (b * (n - i + 1)) / i; return b; };
  const at = Array.from({ length: steps + 1 }, (_, i): Vec2 => { const t = i / steps; let r = 0, x = 0; p.forEach(([a, b], k) => { const w = binom(k) * t ** k * (1 - t) ** (n - k); r += w * a; x += w * b; }); return [r, x]; });
  return (r) => {
    if (r <= at[0]![0]) return at[0]![1];
    let lo = 0, hi = steps; if (r >= at[hi]![0]) return at[hi]![1];
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (at[m]![0] <= r) lo = m; else hi = m; }
    const a = at[lo]!, b = at[hi]!; return a[1] + ((b[1] - a[1]) * (r - a[0])) / (b[0] - a[0]);
  };
}

/** The volute: a channel round the impeller in the plane x = 0. It starts at the tongue (angle `tongue`, from +Y towards +Z) and grows
 *  in the direction the water goes, the angle falling, to the bottom, where the discharge leaves along -Y; a little past the bottom it narrows
 *  back to the tongue. Its section is round-ended in the plane through the shaft, from the base circle out. */
export interface Volute { base: number; crown: number; crownWidth: number; end: number; endWidth: number; startWidth: number; tongue: number; splitStart: number; splitWall: number; /** how far inside the base circle the channel may reach */ lip: number }
export function volute(v: Volute) {
  // the way from the tongue to the crown, and to the end: half the channel's width past the bottom, where the discharge has taken the water,
  // so that the bottom, where a cut through the shaft goes, lies inside the smooth spiral
  const tc = v.tongue - Math.PI / 2, te = v.tongue + Math.PI / 2 + v.endWidth / 2 / v.end;
  const a = Math.log((v.crown - v.base) / (v.end - v.base)) / Math.log(tc / te), b = Math.log((v.crownWidth - v.startWidth) / (v.endWidth - v.startWidth)) / Math.log(tc / te);
  /** Outer radius and width inside, the way `t` from the tongue. */
  const size = (t: number): Vec2 => { const q = clamp(t <= te ? t / te : 1 - (t - te) / (TAU - te), 0, 1); return [v.base + (v.end - v.base) * q ** a, v.startWidth + (v.endWidth - v.startWidth) * q ** b]; };
  const along = (y: number, z: number) => wrap(v.tongue - Math.atan2(z, y));
  /** The channel's inside grown by `g`. */
  const channel = (g: number): Field => (x, y, z) => {
    const r = Math.hypot(y, z), [ro, w] = size(along(y, z)), h = w / 2, top = Math.max(v.base, ro - h);
    return Math.max(Math.hypot(x, r - clamp(r, v.base, top)) - h - g, v.base - v.lip - r - g);
  };
  /** The wall that splits the channel in two over its last part: the spiral again, from `splitStart` later. */
  const splitter: Field = (x, y, z) => {
    const r = Math.hypot(y, z), t = along(y, z); if (t < v.splitStart) return (v.splitStart - t) * r + v.splitWall;
    const s = size(Math.min(t, te) - v.splitStart)[0], d = Math.abs(r - s - v.splitWall / 2) - v.splitWall / 2;
    return Math.max(d, (t - te) * r);
  };
  return { channel, splitter, size, along, te };
}

/** The discharge: from the bottom of the volute along -Y, from a rounded rectangle (half sizes across x and z, centred at `startZ`) to
 *  the round bore at the flange, at height `z`; straight over its last `straight`. Grown by `g`; the inside runs `beyond` past the face. */
export function discharge(o: { y0: number; y1: number; startHalf: Vec2; startZ: number; bore: number; z: number; straight: number; beyond: number }) {
  return (g: number): Field => (x, y, z) => {
    const t = clamp((o.y0 - y) / (o.y0 - o.y1 - o.straight), 0, 1), s = t * t * (3 - 2 * t);
    const ax = o.startHalf[0] + (o.bore - o.startHalf[0]) * s, az = o.startHalf[1] + (o.bore - o.startHalf[1]) * s, zc = o.startZ + (o.z - o.startZ) * s, rc = Math.min(ax, az) * (1 + s) / 2;
    const d = rounded2(Math.abs(x) - ax + rc, Math.abs(z - zc) - az + rc, rc) - g;
    return Math.max(d, y - o.y0 - g, o.y1 - y - (g > 0 ? 0 : o.beyond));
  };
}

/** A convex outline with each corner rounded to the radius `r` (in `steps` pieces). */
export function roundCorners(p: Vec2[], r: number, steps: number): Vec2[] {
  return p.flatMap((v, i) => {
    const a = p[(i + p.length - 1) % p.length]!, b = p[(i + 1) % p.length]!, ua = unit2([a[0] - v[0], a[1] - v[1]]), ub = unit2([b[0] - v[0], b[1] - v[1]]);
    const half = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2, t = r / Math.tan(half), m = unit2([ua[0] + ub[0], ua[1] + ub[1]]), d = r / Math.sin(half);
    const c: Vec2 = [v[0] + m[0] * d, v[1] + m[1] * d], s: Vec2 = [v[0] + ua[0] * t - c[0], v[1] + ua[1] * t - c[1]], e: Vec2 = [v[0] + ub[0] * t - c[0], v[1] + ub[1] * t - c[1]];
    const a0 = Math.atan2(s[1], s[0]), sweep = Math.atan2(s[0] * e[1] - s[1] * e[0], s[0] * e[0] + s[1] * e[1]);
    return Array.from({ length: steps + 1 }, (_, j): Vec2 => [c[0] + r * Math.cos(a0 + (sweep * j) / steps), c[1] + r * Math.sin(a0 + (sweep * j) / steps)]);
  });
}
const unit2 = ([x, y]: Vec2): Vec2 => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
