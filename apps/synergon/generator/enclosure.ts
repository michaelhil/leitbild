// Sheet-metal housings and what sits on them: a body with broken edges, a door leaf with a rim, a shadow gap, hinges, a lock, a swing
// handle, a louvre, a row of breaker toggles behind a window, cable glands, feet, a lid with an inlay. Every function returns closed
// solids with their faces outward (tools/solids.ts refuses anything else). No sizes in here: every size and count is an argument.
//
// The face frame. A thing is drawn as whoever stands in front of it sees it: `a` runs across the face (model +Y), `b` up it (+Z), and
// `out` toward the one who looks (-X), as a screen faces. `up` turns a face to look upward (a lid, a top, a base plate), `turned` to look
// the other way (a rear). panels.ts does curved sheet, skin.ts turned parts and plates with holes; this file is for square things.
import { cylinder, kit, merge, rotate, shade, translate, type Mesh } from "./kit.ts";
import type { Vec2, Vec3 } from "./math.ts";
import { softRect } from "./panels.ts";
import { pierced } from "./skin.ts";

/** A rectangle on the face, from (a0, b0) to (a1, b1). */
export type Rect = [a0: number, b0: number, a1: number, b1: number];
/** One line of a section: how far in from the rectangle's edge, how far out of the face, and the corner radius there (else the
 *  rectangle's own, less what the line is drawn in by). */
export type Step = [inset: number, out: number, radius?: number];

const QUARTER = Math.PI / 2;
const at = (a: number, b: number, out: number): Vec3 => [-out, a, b];
export const wide = (r: Rect) => r[2] - r[0];
export const high = (r: Rect) => r[3] - r[1];
/** The rectangle drawn in by `by` all round (out, if negative). */
export const inner = (r: Rect, by: number): Rect => [r[0] + by, r[1] + by, r[2] - by, r[3] - by];
/** A rectangle of a width and a height about a middle. */
export const about = (a: number, b: number, w: number, h: number): Rect => [a - w / 2, b - h / 2, a + w / 2, b + h / 2];

/** The rectangle drawn in by `inset`, its corners rounded with `n` pieces to a quarter turn: always 4 (n + 1) points, from the corner
 *  (a1, b1) round by (a0, b1). A corner without a radius is its points on one spot, which the shading welds. */
function ring(rect: Rect, radius: number, inset: number, n: number): Vec2[] {
  const [a0, b0, a1, b1] = inner(rect, inset);
  if (!(a1 > a0 && b1 > b0)) throw new Error(`a rectangle of ${wide(rect)} by ${high(rect)} drawn in by ${inset} is nothing`);
  const q = n ? Math.max(0, Math.min(radius, (a1 - a0) / 2, (b1 - b0) / 2)) : 0, out: Vec2[] = [];
  for (const [k, ca, cb] of [[0, a1 - q, b1 - q], [1, a0 + q, b1 - q], [2, a0 + q, b0 + q], [3, a1 - q, b0 + q]] as const)
    for (let i = 0; i <= n; i++) { const t = (k + (n ? i / n : 0)) * QUARTER; out.push([ca + q * Math.cos(t), cb + q * Math.sin(t)]); }
  return out;
}
function rings(rect: Rect, corner: number, steps: Step[], n: number, pts: Vec3[]): number[] {
  return steps.map(([inset, out, radius]) => { const from = pts.length; for (const [a, b] of ring(rect, radius ?? corner - inset, inset, n)) pts.push(at(a, b, out)); return from; });
}
const strip = (tris: number[], p: number, q: number, m: number) => { for (let i = 0; i < m; i++) { const j = (i + 1) % m; tris.push(p + i, p + j, q + j, p + i, q + j, q + i); } };

/** A solid whose every section is the rectangle, drawn in and set out as the steps say from its hidden end to its seen end; both ends
 *  are closed flat. A body, a door leaf, a plate, a plinth, a housing with a bulge. */
export function slab(rect: Rect, corner: number, steps: Step[], n = 3, crease?: number): Mesh {
  if (steps.length < 2) throw new Error("slab: two steps at least");
  const pts: Vec3[] = [], tris: number[] = [], m = 4 * (n + 1), from = rings(rect, corner, steps, n, pts), mid: Vec2 = [(rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2];
  for (let s = 0; s + 1 < from.length; s++) strip(tris, from[s]!, from[s + 1]!, m);
  const first = pts.push(at(mid[0], mid[1], steps[0]![1])) - 1, last = pts.push(at(mid[0], mid[1], steps.at(-1)![1])) - 1, end = from.at(-1)!;
  for (let i = 0; i < m; i++) { const j = (i + 1) % m; tris.push(from[0]! + j, from[0]! + i, first, end + i, end + j, last); }
  return shade(pts, tris, { orient: true, crease });
}
/** A frame round the rectangle: the steps are one closed section, carried round it. A trim, a bezel, a window frame, a gap strip. */
export function hoop(rect: Rect, corner: number, section: Step[], n = 3, crease?: number): Mesh {
  if (section.length < 3) throw new Error("hoop: a section has three corners at least");
  const pts: Vec3[] = [], tris: number[] = [], m = 4 * (n + 1), from = rings(rect, corner, section, n, pts);
  for (let s = 0; s < from.length; s++) strip(tris, from[s]!, from[(s + 1) % from.length]!, m);
  return shade(pts, tris, { orient: true, crease });
}

/** The steps of a plain plate from `d0` to `d1`, both rims broken by `bevel`. */
export const broken = (d0: number, d1: number, bevel: number): Step[] => { const s = Math.sign(d1 - d0), b = Math.min(bevel, Math.abs(d1 - d0) / 2); return b > 0 ? [[b, d0], [0, d0 + s * b], [0, d1 - s * b], [b, d1]] : [[0, d0], [0, d1]]; };
/** A plate from `d0` to `d1` with broken rims. */
export const plate = (rect: Rect, corner: number, d0: number, d1: number, bevel = 0, n = 3): Mesh => slab(rect, corner, broken(d0, d1, bevel), n);
/** A plate whose seen face has a rim `rim` wide and, inside it, a field sunk by `sink`: a pressed door leaf, a lid that takes an inlay. */
export function tray(rect: Rect, corner: number, d0: number, d1: number, bevel: number, rim: number, sink: number, n = 3): Mesh {
  const s = Math.sign(d1 - d0); return slab(rect, corner, [...broken(d0, d1, bevel), [rim, d1], [rim + Math.abs(sink), d1 - s * sink]], n);
}
/** A frame of a flat bar: `width` wide, from `d0` to `d1`, its seen rims broken. */
export function band(rect: Rect, corner: number, width: number, d0: number, d1: number, bevel = 0, n = 3): Mesh {
  const s = Math.sign(d1 - d0), b = Math.min(bevel, width / 2, Math.abs(d1 - d0));
  return hoop(rect, corner, b > 0 ? [[0, d0], [0, d1 - s * b], [b, d1], [width - b, d1], [width, d1 - s * b], [width, d0]] : [[0, d0], [0, d1], [width, d1], [width, d0]], n);
}

/** A mesh made lying in x and y and rising in z, set on the face: x across, y up, z out of it, from (a, b, out). */
export function faced(m: Mesh, a = 0, b = 0, out = 0): Mesh {
  const positions: number[] = [], normals: number[] = [], indices: number[] = [];
  for (let i = 0; i < m.positions.length; i += 3) { positions.push(-(m.positions[i + 2]! + out), m.positions[i]! + a, m.positions[i + 1]! + b); normals.push(-m.normals[i + 2]!, m.normals[i]!, m.normals[i + 1]!); }
  for (let t = 0; t < m.indices.length; t += 3) indices.push(m.indices[t]!, m.indices[t + 2]!, m.indices[t + 1]!);     // a mirror image: every triangle the other way round
  return { positions, normals, indices };
}
/** A face made to look up: what ran up the face now runs along +X, what stood out of it stands up. */
export const up = (m: Mesh): Mesh => rotate(m, [0, 1, 0], QUARTER);
/** A face made to look the other way (+X): a rear. */
export const turned = (m: Mesh): Mesh => rotate(m, [0, 0, 1], Math.PI);

/** A plate from `d0` to `d1` with openings through it, each a rectangle with its own corner radius: a door with a window, a lid with a
 *  hand hole. The openings lie inside the plate and apart from each other. */
export function holed(rect: Rect, corner: number, holes: { rect: Rect; corner?: number }[], d0: number, d1: number, bevel = 0, n = 3): Mesh {
  // an end that is a whole half circle makes two corners meet in one point: that point once
  const once = (o: Vec2[]) => o.filter((p, i) => { const q = o[(i + o.length - 1) % o.length]!; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9; });
  const line = (r: Rect, q: number) => once(softRect(r[0], r[1], r[2], r[3], Math.max(0, Math.min(q, wide(r) / 2, high(r) / 2)), n)), lo = Math.min(d0, d1);
  return faced(pierced(kit, line(rect, corner), holes.map((h) => line(h.rect, h.corner ?? 0)), Math.abs(d1 - d0), bevel), 0, 0, lo);
}

/** `count` bars side by side that fill the rectangle, each `share` of its pitch thick, from `d0` to `d1`: lying (a louvre's slats, the
 *  ribs of a brush) or `upright` (a row of switches, the slots of a vent). */
export function bars(rect: Rect, count: number, share: number, d0: number, d1: number, o: { upright?: boolean; bevel?: number } = {}): Mesh {
  const n = Math.round(count), run = o.upright ? wide(rect) : high(rect), pitch = run / n, t = pitch * share;
  return merge(Array.from({ length: n }, (_, i) => {
    const from = (o.upright ? rect[0] : rect[1]) + i * pitch + (pitch - t) / 2;
    return plate(o.upright ? [from, rect[1], from + t, rect[3]] : [rect[0], from, rect[2], from + t], 0, d0, d1, Math.min(o.bevel ?? 0, t / 3), 0);
  }));
}
/** A round boss on the face at (a, b), from `d0` out to `d1`: a lock, a push button, a bolt head, a light. */
export const boss = (a: number, b: number, d0: number, d1: number, radius: number, sides: number, bevel = 0): Mesh => faced(cylinder(radius, d1 - d0, { segments: Math.round(sides), bevel }), a, b, d0);

/** Hinge barrels with upright axes at (a, out), one about each height in `levels`. */
export const hinges = (a: number, out: number, levels: number[], radius: number, length: number, sides: number): Mesh =>
  merge(levels.map((b) => translate(cylinder(radius, length, { segments: Math.round(sides), bevel: radius / 4 }), [-out, a, b - length / 2])));
/** A quarter-turn lock: a round boss standing `proud` of the face at `out`, and the bar its key turns, across it and a little prouder. */
export function lock(a: number, b: number, out: number, radius: number, proud: number, sides: number, bar: [width: number, proud: number]): { boss: Mesh; bar: Mesh } {
  return { boss: boss(a, b, out, out + proud, radius, sides, proud / 4), bar: plate(about(a, b, 2 * radius - bar[0], bar[0]), 0, out + proud - bar[1], out + proud + bar[1], 0, 0) };
}
/** A swing handle on the face at `out`: a long pad with round ends, the lever that folds out of it over the upper part, and the lock
 *  cylinder in the lower part. `rect` is the pad; the lever stands `proud` of the face, the pad `pad` of it. */
export function swingHandle(rect: Rect, out: number, pad: number, proud: number, lever: number, sides: number): { pad: Mesh; lever: Mesh; cylinder: Mesh } {
  const w = wide(rect), split = rect[1] + high(rect) * (1 - lever), r = w / 2, b = pad / 3;
  return { pad: plate(rect, r, out, out + pad, b), lever: plate(inner([rect[0], split, rect[2], rect[3]], w / 6), r, out + pad, out + proud, b),
    cylinder: boss((rect[0] + rect[2]) / 2, (rect[1] + split) / 2, out + pad, out + pad + b, w / 4, sides, b / 2) };
}
/** A louvre on the face at `out`: a frame `frame[0]` wide standing `frame[1]` proud, `count` slats inside it, and the dark behind them. */
export function louvre(rect: Rect, corner: number, out: number, count: number, share: number, frame: [width: number, proud: number], n = 3): { frame: Mesh; slats: Mesh; back: Mesh } {
  const [w, proud] = frame, field = inner(rect, w), thin = proud / 4;
  return { frame: band(rect, corner, w, out, out + proud, proud / 3, n), slats: bars(field, count, share, out + thin, out + proud - thin, { bevel: thin }), back: plate(inner(rect, w / 2), 0, out, out + thin, 0, 0) };
}
/** A row of switches on the face at `out`: `count` bodies side by side in the rectangle, each with a toggle on it. `body` is the share
 *  of the pitch a body fills and how far it stands out; `toggle` the toggle's share of the body's width, of its height, and how far it
 *  stands out of the body. `off` lists which toggles are down (the others are up), from the left of whoever looks. */
export function switches(rect: Rect, count: number, out: number, body: [share: number, proud: number], toggle: [across: number, along: number, proud: number], off: number[] = []): { bodies: Mesh; toggles: Mesh } {
  const n = Math.round(count), pitch = wide(rect) / n, h = high(rect), bodies = bars(rect, n, body[0], out, out + body[1], { upright: true, bevel: body[1] / 5 }), w = pitch * body[0] * toggle[0], t = h * toggle[1];
  const toggles = merge(Array.from({ length: n }, (_, i) => { const mid = rect[2] - (i + .5) * pitch, low = off.includes(i), b = (rect[1] + rect[3]) / 2 + (low ? -t : 0); return plate([mid - w / 2, b, mid + w / 2, b + t], 0, out + body[1], out + body[1] + toggle[2], toggle[2] / 4, 0); }));
  return { bodies, toggles };
}
/** A cable gland hanging from `from`: a hexagon nut, then the round cap the cable leaves through. `nut` and `cap` are [radius, length]. */
export function gland(from: Vec3, nut: [radius: number, length: number], cap: [radius: number, length: number], sides: number): Mesh {
  const hex = cylinder(nut[0], nut[1], { segments: 6, crease: 30 }), dome = cylinder(cap[0], cap[1], { segments: Math.round(sides), bevel: cap[0] / 4 });
  return merge(translate(hex, [from[0], from[1], from[2] - nut[1]]), translate(dome, [from[0], from[1], from[2] - nut[1] - cap[1]]));
}
/** Round feet standing on the floor at each [x, y], `height` high: levelling feet, glides. */
export const feet = (places: Vec2[], radius: number, height: number, sides: number): Mesh =>
  merge(places.map(([x, y]) => translate(cylinder(radius, height, { segments: Math.round(sides), bevel: Math.min(radius, height) / 4 }), [x, y, 0])));
