// What many machines carry and what makes one look built and not sketched: a flange at the end of a pipe, a frame of hollow sections with
// its foot plates and bolts, the feet, ribs, fan grille, terminal box and lifting eye of a motor, a guard of slotted sheet, a weld bead.
// Each is built once here. Every size and count comes in as an argument, in metres; none is written here, and no machine is named.
// Built about z or standing on z = 0 unless it says otherwise: who calls lays it where it belongs.
import type { Kit, Mesh } from "./kit.ts";
import type { Vec2, Vec3 } from "./math.ts";
import { type Holes, TAU, cellPlate, hex, polar, rounded, turned } from "./skin.ts";

const X: Vec3 = [1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1];

/** A welding-neck flange about z: its face at z = 0, its body below, down to the foot of its neck, where the pipe is welded on.
 *  `bore` and `pipe` are the pipe's two radii, `hub` the neck where it meets the disc, `rim` the disc; the holes of its bolts stand open. */
export function neckFlange(k: Kit, o: { bore: number; pipe: number; hub: number; rim: number; thick: number; neck: number; edge: number; holes: Holes }): Mesh {
  const { bore, pipe, hub, rim, thick, neck, edge, holes } = o, each = 2 * Math.max(2, Math.ceil(16 / holes.count));
  return turned(k, rounded([[bore, -thick - neck], [pipe, -thick - neck], [hub, -thick], [rim, -thick, edge], [rim, 0, edge], [bore, 0]]), holes.count * each, { holes });
}

/** A bar of hollow section from one corner to the other, its long edges rounded: `axis` is the way it runs (0 along x, 1 along y, 2 upright). */
export function bar(k: Kit, a: Vec3, b: Vec3, axis: 0 | 1 | 2, corner: number): Mesh {
  const s: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], m: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const round = (u: number, v: number, long: number) => { const r = Math.min(corner, u / 3, v / 3); return k.roundedBox(u, v, long, r, { segments: 3, bevel: r / 2 }); };
  if (axis === 2) return k.translate(round(s[0], s[1], s[2]), [m[0], m[1], a[2]]);
  if (axis === 0) return k.translate(k.rotate(round(s[2], s[1], s[0]), Y, Math.PI / 2), [a[0], m[1], m[2]]);
  return k.translate(k.rotate(round(s[0], s[2], s[1]), X, -Math.PI / 2), [m[0], a[1], m[2]]);
}

/** A hold-down bolt standing on z = 0: a washer, a nut and the end of the stud. `flats` is the nut across its flats, `high` all of it. */
export function holdDown(k: Kit, flats: number, high: number): Mesh {
  const washer = high / 6, nut = high / 2;
  return k.merge(k.cylinder(flats * 3 / 4, washer, { segments: 16 }), k.translate(hex(k, flats, nut), [0, 0, washer]), k.translate(k.cylinder(flats / 3, high - washer - nut, { segments: 12, bevel: flats / 16 }), [0, 0, washer + nut]));
}

/** A gusset: a triangle of plate in the plane of x and z with its tips cut off, its right angle at the origin, `w` along x (the other way if
 *  negative), `h` up, `t` thick about y = 0. */
export function gusset(k: Kit, w: number, h: number, t: number): Mesh {
  const clip = Math.min(Math.abs(w), h) / 8;
  return k.translate(k.rotate(k.extrude([[0, 0], [w, 0], [w, clip], [Math.sign(w) * clip, h], [0, h]], t), X, Math.PI / 2), [0, t / 2, 0]);
}

/** A cast foot of a machine, on z = 0: a plate `long` along x from y = 0 out to `wide`, a web along its inner edge up to `high`, and a
 *  gusset at each end from the plate's outer edge to the web's top. For the foot on the other side, turn it half round about z. */
export function foot(k: Kit, long: number, wide: number, thick: number, high: number, web: number): Mesh {
  const stay = (x: number) => k.translate(k.rotate(gusset(k, wide - web, high - thick, web), Z, Math.PI / 2), [x, web, thick]);
  return k.merge(k.translate(k.box(long, wide, thick, { bevel: thick / 6 }), [0, wide / 2, 0]), k.translate(k.box(long, web, high - thick, { bevel: web / 6 }), [0, web / 2, thick]), stay(-long / 2 + web / 2), stay(long / 2 - web / 2));
}

/** Cooling ribs round a frame about z: `n` places round it, each rib from the radius `r` (and `sink` inside it) out by `high`, `t` thick,
 *  from `z0` to `z1`. `keep` says at which angles one stands: none where a foot or a box sits. */
export function ribs(k: Kit, o: { n: number; r: number; high: number; t: number; z0: number; z1: number; sink: number }, keep: (angle: number) => boolean = () => true): Mesh {
  const one = k.translate(k.box(o.high + o.sink, o.t, o.z1 - o.z0, { bevel: o.t / 3 }), [o.r + (o.high - o.sink) / 2, 0, o.z0]);
  return k.merge(Array.from({ length: o.n }, (_, i) => (i + 1 / 2) / o.n * TAU).filter(keep).map((a) => k.rotate(one, Z, a)));
}

/** The grille at the end of a fan cowl, about z from `z` to `z + t`: rings and spokes of sheet between the radii `r0` and `r1`, the
 *  middle closed. `cols` places round (a multiple of `spoke`: every `spoke`-th carries a spoke), `rows` rings and gaps, an odd number. */
export function grille(k: Kit, o: { r0: number; r1: number; z: number; t: number; cols: number; rows: number; spoke: number }): Mesh {
  const { r0, r1, z, t, cols, rows, spoke } = o;
  const net = cellPlate(k, cols, rows, (i, j) => j % 2 === 0 || i % spoke === 0 || j === rows - 1, (i, j, s) => polar(r0 + j * (r1 - r0) / rows, i * TAU / cols, z + s * t), true);
  return k.merge(net, k.translate(k.cylinder(r0, t, { segments: cols }), [0, 0, z]));
}

/** A cable gland standing on z = 0: its body, its nut, and a domed plug where no cable is drawn. `d` across, `out` high. */
export function gland(k: Kit, d: number, out: number): Mesh {
  return k.merge(k.cylinder(d / 2, out * 2 / 3, { segments: 16 }), k.translate(hex(k, d * 9 / 8, out / 3), [0, 0, out * 2 / 3]), k.translate(k.scale(k.sphere(d * 3 / 8, { segments: 12 }), [1, 1, 2 / 3]), [0, 0, out]));
}

/** A terminal box standing on z = 0, `long` along x and `deep` along y: a base flange with its bolts, the body, a lid with four screws,
 *  and `glands` cable glands in its face at -y. Gives the painted box and its small parts apart, for two materials. */
export function terminalBox(k: Kit, o: { long: number; deep: number; high: number; lid: number; wall: number; glands: number; gland: number; out: number }): { box: Mesh; small: Mesh } {
  const { long, deep, high, lid, wall } = o, base = wall * 3 / 2, top = high - lid, round = (x: number, y: number, z: number) => k.roundedBox(x, y, z, wall, { bevel: Math.min(wall, z) / 3, segments: 3 });
  const box = k.merge(round(long + wall * 2, deep + wall * 6, base), k.translate(round(long, deep, top - base), [0, 0, base]), k.translate(round(long + wall, deep + wall, lid), [0, 0, top]));
  const screws = [1, -1].flatMap((sx) => [1, -1].map((sy) => k.translate(hex(k, wall * 2, wall), [sx * (long / 2 - wall * 2), sy * (deep / 2 - wall * 2), high])));
  const studs = [-1, 0, 1].flatMap((i) => [1, -1].map((sy) => k.translate(hex(k, wall * 3 / 2, wall * 2 / 3), [i * (long / 2 - wall * 2), sy * (deep / 2 + wall * 3 / 2), base])));
  const glands = Array.from({ length: o.glands }, (_, i) => k.translate(k.rotate(gland(k, o.gland, o.out), X, Math.PI / 2), [(i - (o.glands - 1) / 2) * long / (o.glands + 1), -deep / 2, (base + top) / 2]));
  return { box, small: k.merge(...screws, ...studs, ...glands) };
}

/** A lifting eye standing on z = 0: a boss `stem` high, and on it a ring of round bar `rod` across and `eye` wide inside, its hole along y. */
export function liftingEye(k: Kit, rod: number, eye: number, stem: number, seg = 16): Mesh {
  const R = eye / 2 + rod / 2, ring = turned(k, Array.from({ length: seg / 2 }, (_, i): Vec2 => { const q = i / (seg / 2) * TAU; return [R + rod / 2 * Math.cos(q), rod / 2 * Math.sin(q)]; }), seg);
  return k.merge(k.cylinder(rod, stem, { segments: seg }), k.translate(k.rotate(ring, X, Math.PI / 2), [0, 0, stem + R]));
}

/** A guard over what turns on a shaft along x: an arch of sheet from `from` to `to`, its inside `r` from the shaft, `t` thick, on two
 *  legs down to `low` (below the shaft, so negative), each with a foot turned out by `foot`. Rows of slots run round it: `rows` strips and
 *  rows of slots along the shaft (an odd number), a slot `slot - 1` places long, `round` places over the arch, a strip `strip` times as wide as a slot. */
export function archGuard(k: Kit, o: { r: number; t: number; low: number; from: number; to: number; foot: number; rows: number; slot: number; round: number; strip: number }): Mesh {
  const { r, t, low, from, to, rows, slot, round, strip } = o, wide = (rows + 1) / 2 * strip + (rows - 1) / 2, line0 = (j: number) => from + (Math.ceil(j / 2) * strip + Math.floor(j / 2)) * (to - from) / wide, legs = Math.max(2, Math.round(-low / (Math.PI * r / round)));
  // the line of its inside across the shaft, [y, z], with the way out at each point: up one leg, over, down the other
  const line: { p: Vec2; n: Vec2 }[] = [
    ...Array.from({ length: legs }, (_, i) => ({ p: [-r, low - low * i / legs] as Vec2, n: [-1, 0] as Vec2 })),
    ...Array.from({ length: round + 1 }, (_, i) => { const a = Math.PI - i / round * Math.PI; return { p: [r * Math.cos(a), r * Math.sin(a)] as Vec2, n: [Math.cos(a), Math.sin(a)] as Vec2 }; }),
    ...Array.from({ length: legs }, (_, i) => ({ p: [r, low * (i + 1) / legs] as Vec2, n: [1, 0] as Vec2 })),
  ], cols = line.length - 1;
  const sheet = cellPlate(k, cols, rows, (c, j) => c < 2 || c >= cols - 2 || j % 2 === 0 || j === rows - 1 || (c - 2) % slot === slot - 1, (c, j, s) => { const { p, n } = line[c]!; return [line0(j), p[0] + n[0] * s * t, p[1] + n[1] * s * t]; });
  const feet = [1, -1].map((s) => k.translate(k.box(to - from, o.foot, t, { bevel: t / 4 }), [(from + to) / 2, s * (r + t + o.foot / 2), low]));
  return k.merge(sheet, ...feet);
}

/** A weld bead round a tube about z, its middle at z = 0: `wide`, standing `proud` of the radius `r` and as far inside it. */
export const weldBead = (k: Kit, r: number, wide: number, proud: number, seg: number): Mesh =>
  turned(k, [[r - proud, -wide / 2], [r, -wide / 2], [r + proud, -wide / 6], [r + proud, wide / 6], [r, wide / 2], [r - proud, wide / 2]], seg);
