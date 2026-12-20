// How the parts of this cubicle are drawn: in the terms of the drawings, [across, depth, height] (params/room.toml), turned into the
// model's frame at the end. A quarter turn about the upright axis does it: X points out of the front, Y to the right of who stands there.
import type { GroupModule } from "../../../generator/assemble.ts";
import { kit, type Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { pierced, rounded, type Corner } from "../../../generator/skin.ts";

export const k = kit;
export type C = Parameters<GroupModule["components"][string]>[0];
export const reader = (group: string) => (c: C) => ({ p: (key: string) => c.p(`${group}.${key}`), a: (key: string) => c.arr(`${group}.${key}`) as number[], l: (key: string) => c.arr(`${group}.${key}`) as number[][] });
/** One material's share of a part, turned into the model's frame. */
export const made = (material: string, ...meshes: (Mesh | Mesh[])[]) => k.part(material, k.rotate(k.merge(...meshes.flat()), [0, 0, 1], Math.PI / 2));
export const range = (n: number) => [...Array(n).keys()], SIDES = [-1, 1] as const;
export const at = (m: Mesh, across: number, depth: number, height: number) => k.translate(m, [across, depth, height]);

/** A box by its limits. */
export const block = (x: number[], d: number[], z: number[], bevel = 0) => k.translate(k.box(x[1]! - x[0]!, d[1]! - d[0]!, z[1]! - z[0]!, { bevel }), [(x[0]! + x[1]!) / 2, (d[0]! + d[1]!) / 2, z[0]!]);
/** What lies flat, drawn in [across, height], stands up with its back at this depth and its upper face to the front; `facingBack` the other way. */
export const facing = (m: Mesh, depth = 0) => k.translate(k.rotate(m, [1, 0, 0], Math.PI / 2), [0, depth, 0]);
export const facingBack = (m: Mesh, depth = 0) => k.translate(k.rotate(k.rotate(m, [1, 0, 0], Math.PI / 2), [0, 0, 1], Math.PI), [0, depth, 0]);
/** What lies flat, drawn in [depth, height], stands up across: from this place on to the right. */
export const across = (m: Mesh, x = 0) => k.translate(k.rotate(k.rotate(m, [1, 0, 0], Math.PI / 2), [0, 0, 1], Math.PI / 2), [x, 0, 0]);

export const rect = (x: number[], y: number[], r = 0, n = 4): Vec2[] => k.roundedRectOutline(x[1]! - x[0]!, y[1]! - y[0]!, r, n).map(([u, v]) => [u + (x[0]! + x[1]!) / 2, v + (y[0]! + y[1]!) / 2]);
export const round = (x: number, y: number, r: number, n = 12): Vec2[] => k.circleOutline(r, n).map(([u, v]) => [u + x, v + y]);
const unit = (a: Vec2, b: Vec2): Vec2 => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
/** The outline of a strip of thickness t along an open line of corners, each with the radius of its middle: bent sheet or bar, seen from the side. */
export function bent(line: Corner[], t: number, step = 2 / 5): Vec2[] {
  const p = rounded(line, false, 0, step), side = (d: number) => p.map((q, i): Vec2 => {
    const u = i ? unit(p[i - 1]!, q) : unit(q, p[i + 1]!), v = i + 1 < p.length ? unit(q, p[i + 1]!) : u, n: Vec2 = [-u[1] - v[1], u[0] + v[0]], l = d / (1 + u[0] * v[0] + u[1] * v[1]);
    return [q[0] + n[0] * l, q[1] + n[1] * l];
  });
  return [...side(-t / 2), ...side(t / 2).reverse()];
}
/** The same surface looking inward: merged with a solid round it, it is a hollow in that solid. */
export const hollow = (m: Mesh): Mesh => ({ ...m, normals: m.normals.map((v) => -v), indices: m.indices.flatMap((_, i, all) => (i % 3 ? [] : [all[i]!, all[i + 2]!, all[i + 1]!])) });
/** No size: about six thousandths of a millimetre, by which the corners of openings are moved, for the cutter leaves no triangles between holes in an exact row. */
const HAIR = Math.cbrt(Number.EPSILON);
/** A flat plate with openings, their corners moved by a hair. */
export const plate = (outline: Vec2[], openings: Vec2[][], t: number, bevel = 0) => { const h = HAIR; return pierced(k, outline, openings.map((o, i) => o.map(([x, y], j): Vec2 => [x + h * Math.sin(7 * j + 3 * i), y + h * Math.cos(5 * j + i)])), t, bevel); };
/** Bent sheet or bar whose line runs in [depth, height], from one place across to another. */
export const bentAcross = (line: Corner[], t: number, x: number[]) => across(k.extrude(bent(line, t), x[1]! - x[0]!), x[0]);
/** Bent sheet whose line runs in [across, depth], standing from one height to another. */
export const bentUp = (line: Corner[], t: number, z: number[]) => k.translate(k.extrude(bent(line, t), z[1]! - z[0]!), [0, 0, z[0]!]);
export const mirror = (line: Corner[], s: number) => line.map(([x, ...rest]) => [s * x, ...rest] as Corner);

/** A hexagon head on a face that looks to the front. */
export const hexTo = (flats: number, h: number) => { const r = flats / Math.sqrt(3); return k.extrude(k.circleOutline(r, 6), h, { crease: 65 }); };
/** A round bar along the depth. */
export const rod = (r: number, d: number[], x: number, z: number, n = 14, bevel = 0) => k.translate(k.rotate(k.cylinder(r, d[1]! - d[0]!, { segments: n, bevel }), [1, 0, 0], -Math.PI / 2), [x, d[0]!, z]);
/** A round bar across. */
export const spindle = (r: number, x: number[], d: number, z: number, n = 14, bevel = 0) => k.translate(k.rotate(k.cylinder(r, x[1]! - x[0]!, { segments: n, bevel }), [0, 1, 0], Math.PI / 2), [x[0]!, d, z]);
/** A turned part whose axis runs along the depth: its profile is [radius, depth]. */
export const turnedBack = (m: Mesh, x: number, d: number, z: number) => k.translate(k.rotate(m, [1, 0, 0], -Math.PI / 2), [x, d, z]);
/** A shed round a turned body, in [radius, along]: from the body at `r0` out to a rounded edge at `r1`, `half` to each side of `at`. */
export const shed = (r0: number, r1: number, at: number, half: number): Vec2[] => { const q = (3 * half) / 5, s = Math.SQRT1_2; return [[r0, at - half], [r1 - q, at - q], [r1 - q + q * s, at - q * s], [r1, at], [r1 - q + q * s, at + q * s], [r1 - q, at + q], [r0, at + half]]; };
/** Evenly from one end to the other, about `pitch` apart. */
export const along = (from: number, to: number, pitch: number) => { const n = Math.max(1, Math.round((to - from) / pitch)); return range(n + 1).map((i) => from + ((to - from) * i) / n); };
export type { Corner, Mesh, Vec2, Vec3 };
