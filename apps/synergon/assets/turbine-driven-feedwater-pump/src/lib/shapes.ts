// Shapes the three groups share: turned parts and fields about the shaft, bolts, flanges, hand wheels. Sizes come in as arguments, in metres; none is written here.
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { type Field, rod } from "../../../../generator/field.ts";
import { polygonDistance } from "../../../../generator/casting.ts";
import { arcBlock } from "../../../../generator/lattice.ts";
import { TAU, aim, around, hex, turned } from "../../../../generator/skin.ts";

export const X: Vec3 = [1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1], DOWN: Vec3 = [0, 0, -1], FRONT: Vec3 = [0, -1, 0], BACK: Vec3 = [-1, 0, 0];
export const alongX = (k: Kit, m: Mesh) => k.rotate(m, Y, Math.PI / 2);
/** A closed profile [radius, along X] turned about the shaft; moved along it by `x`. */
export const lathe = (k: Kit, profile: readonly Vec2[], seg: number, x = 0) => alongX(k, turned(k, profile.map(([r, a]): Vec2 => [r, a + x]), seg));
/** Half a ring about the shaft, the upper or the lower one. */
export const half = (k: Kit, r0: number, r1: number, x0: number, x1: number, up: boolean, n: number) => alongX(k, arcBlock(r0, r1, x0, x1, up ? Math.PI / 2 : -Math.PI / 2, up ? Math.PI * 3 / 2 : Math.PI / 2, n));
/** A closed profile [radius, along X] turned about the shaft, as a field; a list of two radii and two places is a ring of square section. */
export const turnX = (outline: readonly Vec2[]): Field => { const d = polygonDistance([...outline]); return (x, y, z) => d(Math.hypot(y, z), x); };
export const band = (r0: number, r1: number, x0: number, x1: number): Field => { const rm = (r0 + r1) / 2, hr = (r1 - r0) / 2, xm = (x0 + x1) / 2, hx = (x1 - x0) / 2; return (x, y, z) => Math.max(Math.abs(Math.hypot(y, z) - rm) - hr, Math.abs(x - xm) - hx); };
export const drum = (r: number, x0: number, x1: number): Field => { const xm = (x0 + x1) / 2, hx = (x1 - x0) / 2; return (x, y, z) => Math.max(Math.hypot(y, z) - r, Math.abs(x - xm) - hx); };
/** `n` copies round the shaft of a field drawn at the angle 0 (towards +Y, z going round towards +Z), the first at `start`. */
export const roundX = (f: Field, n: number, start = 0): Field => (x, y, z) => { const step = TAU / n, t = -start - Math.round((Math.atan2(z, y) - start) / step) * step, c = Math.cos(t), s = Math.sin(t); return f(x, c * y - s * z, s * y + c * z); };
export const upper: Field = (_x, _y, z) => -z, lower: Field = (_x, _y, z) => z;
/** The nearest of many. */
export const any = (all: readonly Field[]): Field => (x, y, z) => { let d = Infinity; for (const f of all) d = Math.min(d, f(x, y, z)); return d; };
/** Bolt places given for one side, for both. */
export const bothSides = (at: readonly Vec2[], x = 0): Vec2[] => at.flatMap(([a, y]): Vec2[] => [[a + x, y], [a + x, -y]]);
/** Bolts down from the face `z`: a round shank to `lo` with a six-sided head on the face. */
export const screws = (k: Kit, at: readonly Vec2[], [r, flats, h]: readonly number[], lo: number, z: number, seg: number): Mesh => { const one = k.merge(k.translate(k.cylinder(r!, z - lo, { segments: seg }), [0, 0, lo]), k.translate(hex(k, flats!, h!), [0, 0, z])); return k.merge(at.map(([x, y]) => k.translate(one, [x, y, 0]))); };
export const screwHoles = (at: readonly Vec2[], r: number, lo: number, hi: number): Field => any(at.map(([x, y]) => rod([x, y, lo], [x, y, hi], r)));
/** Heads on a circle on a flange's face at `p`, standing out along `d`. */
export const heads = (k: Kit, n: number, [pitch, flats, h]: readonly number[], p: Vec3, d: Vec3): Mesh => aim(k, around(k, k.translate(hex(k, flats!, h!), [pitch!, 0, 0]), n, Math.PI / n), p, d);
/** A flat ring from `p` along `d`. */
export const collar = (k: Kit, r0: number, r1: number, t: number, p: Vec3, d: Vec3, seg: number): Mesh => aim(k, turned(k, [[r0, 0], [r1, 0], [r1, t], [r0, t]], seg), p, d);
/** A hand wheel about z, its rim's middle at z = 0: a round rim on spokes that end in a hub. */
export function handWheel(k: Kit, r: number, t: number, hub: number, bore: number, spokes: number, seg: number, fine: number): Mesh {
  const rim = turned(k, Array.from({ length: fine }, (_, i): Vec2 => { const a = (i / fine) * TAU; return [r - t + t * Math.cos(a), t * Math.sin(a)]; }), seg), core = turned(k, [[bore, -t], [hub, -t], [hub, t], [bore, t]], fine * 2);
  const reach = r - t - t / 2 - hub + t / 4, spoke = k.translate(k.rotate(k.cylinder(t / 2, reach, { segments: fine }), Y, Math.PI / 2), [hub - t / 4, 0, 0]);
  return k.merge(rim, core, around(k, spoke, spokes));
}
