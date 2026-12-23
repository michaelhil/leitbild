// Faces with openings on rings, flat or on a ball: the two heads of the vessel and the plates that hold the heaters.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { type Loop, Skin, TAU, holeWalls, holedRing } from "../../../../generator/skin.ts";

export const AROUND = 96, NECK = 48, SMALL = 24, ROD = 8;   // points round the barrel, a large neck, a small pipe, a heater
/** Height of a face at a distance from the axis. */
export type Height = (r: number) => number;
export const ball = (radius: number, sign: number, middle = 0): Height => (r) => middle + sign * Math.sqrt(radius * radius - r * r);
export const level = (z: number): Height => () => z;
const on = (h: Height, r: number, a: number): Vec3 => [r * Math.cos(a), r * Math.sin(a), h(r)];

/** A strip between two radii, in `count` sectors with one opening in the middle of each. The first lies on +X, or with `half` half a sector on,
 *  so that none lies in the cut. An opening of radius 0 is left out. `arc`: pieces of a sector's edge; `steps`: pieces from edge to edge. */
export interface Strip { count: number; pitch: number; from: number; to: number; half: boolean; sides: number; radius: (q: number) => number; arc: number; steps: number }
export const middleOf = (o: Pick<Strip, "count" | "half">, q: number) => (q + (o.half ? .5 : 0)) / o.count * TAU;
const along = (o: Strip, q: number, i: number) => middleOf(o, q) + (i / o.arc - .5) * TAU / o.count;
/** An edge of the strip as one loop, to which the next face is joined. */
export const edgeOf = (s: Skin, o: Strip, h: Height, r: number): Loop => s.loop(Array.from({ length: o.count * o.arc }, (_, i) => on(h, r, along(o, Math.floor(i / o.arc), i % o.arc))));
/** The face itself; gives back the loops of its openings. */
export function strip(s: Skin, o: Strip, h: Height): (Loop | null)[] {
  return Array.from({ length: o.count }, (_, q) => {
    const m = middleOf(o, q), line: Vec3[] = [], between = (k: number) => o.from + (o.to - o.from) * k / o.steps;
    for (let i = 0; i <= o.arc; i++) line.push(on(h, o.to, along(o, q, i)));
    for (let k = o.steps - 1; k > 0; k--) line.push(on(h, between(k), along(o, q, o.arc)));
    for (let i = o.arc; i >= 0; i--) line.push(on(h, o.from, along(o, q, i)));
    for (let k = 1; k < o.steps; k++) line.push(on(h, between(k), along(o, q, 0)));
    const L = s.loop(line), cx = o.pitch * Math.cos(m), cy = o.pitch * Math.sin(m), r = o.radius(q); if (!r) { s.fan(L, on(h, o.pitch, m)); return null; }
    const hole = s.loop(Array.from({ length: o.sides }, (_, i) => { const a = m + (i + .5) / o.sides * TAU, x = cx + r * Math.cos(a), y = cy + r * Math.sin(a); return [x, y, h(Math.hypot(x, y))] as Vec3; }));
    s.zip(hole, L, (p) => Math.atan2(p[1] - cy, p[0] - cx)); return hole;
  });
}
/** The walls of the openings between two faces of the same strip. */
export const walls = (s: Skin, a: (Loop | null)[], b: (Loop | null)[]) => a.forEach((L, i) => { if (L) s.strip(L, b[i]!); });

/** The rings of heaters, as the head, its sleeves and the plates share them. */
export const heaterRings = (c: Ctx, radius: number): Strip[] => {
  const radii = c.arr("sleeves.radii") as number[], land = c.p("sleeves.land");
  return (c.arr("sleeves.rings") as number[]).map((count, i) => ({ count, pitch: radii[i]!, from: radii[i]! - land, to: radii[i]! + land, half: true, sides: ROD, radius: () => radius, arc: 4, steps: 1 }));
};
export interface Place { ring: number; q: number; a: number; at: Vec2 }
/** Where every heater stands, and the direction it lies in from the axis. */
export const heaterPlaces = (c: Ctx): Place[] => heaterRings(c, 0).flatMap((o, ring) => Array.from({ length: o.count }, (_, q) => { const a = middleOf(o, q); return { ring, q, a, at: [o.pitch * Math.cos(a), o.pitch * Math.sin(a)] as Vec2 }; }));
/** The one heater that is drawn to come out. */
export const chosen = (c: Ctx) => { const [ring, q] = c.arr("rod.one") as Vec2; return (p: Place) => p.ring === ring && p.q === q; };
/** One face with all the rings, from a loop inside the first to a loop outside the last; gives back the openings. */
export function heaterFace(c: Ctx, s: Skin, h: Height, radius: number, inner: Loop, outer: Loop) {
  let last = inner;
  const holes = heaterRings(c, radius).flatMap((o) => { s.zip(last, edgeOf(s, o, h, o.from)); last = edgeOf(s, o, h, o.to); return strip(s, o, h); });
  s.zip(last, outer); return holes;
}

/** Points that lie on one of these balls take the ball's own direction, so that a few triangles look round. */
export function round(m: Mesh, balls: { radius: number; z: number }[], fine: number): Mesh {
  const normals = m.normals.slice();
  for (let i = 0; i < m.positions.length; i += 3) for (const b of balls) {
    const d: Vec3 = [m.positions[i]!, m.positions[i + 1]!, m.positions[i + 2]! - b.z], l = Math.hypot(...d); if (Math.abs(l - b.radius) > fine) continue;
    const dot = (d[0] * normals[i]! + d[1] * normals[i + 1]! + d[2] * normals[i + 2]!) / l; if (4 * dot * dot < 3) continue;   // the wall of an opening keeps its own
    for (let j = 0; j < 3; j++) normals[i + j] = Math.sign(dot) * d[j]! / l;
  }
  return { ...m, normals };
}

export interface Neck { at: Vec2; bore: number; out: number; weld: number; sunk: number; ball: Height; /** 1 on the upper head, -1 on the lower */ sign: number; line: Vec2[]; sides: number; turn?: number; studs?: { count: number; pitch: number; radius: number; depth: number } }
/** A hollow upright neck welded on a ball: its foot follows the ball. `line` is its outside and its end, [radius, height], from the weld to the
 *  bore; blind holes for `studs` go into the level face that holds their circle. */
export function neck(k: Kit, o: Neck): Mesh {
  const s = new Skin(), turn = o.turn ?? 0, { sign, studs } = o;
  const foot = (r: number, more: number) => s.loop(Array.from({ length: o.sides }, (_, i) => { const a = turn + i / o.sides * TAU, x = r * Math.cos(a), y = r * Math.sin(a); return [x, y, o.ball(Math.hypot(x + o.at[0], y + o.at[1])) + sign * more] as Vec3; }));
  const inner = foot(o.bore, -o.sunk), feet = [foot(o.out + o.weld, -o.sunk), foot(o.out + o.weld, 0), foot(o.out, o.weld)], L = o.line.map(([r, z]) => s.circle(r, z, o.sides, turn));
  s.strip(inner, feet[0]!); s.strip(feet[0]!, feet[1]!); s.strip(feet[1]!, feet[2]!); s.strip(feet[2]!, L[0]!);
  for (let i = 0; i + 1 < L.length; i++) {
    const [r0, z0] = o.line[i]!, [r1, z1] = o.line[i + 1]!;
    if (studs && z0 === z1 && r0 > studs.pitch && r1 < studs.pitch) holeWalls(s, holedRing(s, L[i + 1]!, L[i]!, z0, { ...studs, sides: 10 }), null, studs.depth); else s.strip(L[i]!, L[i + 1]!);
  }
  s.strip(L.at(-1)!, inner); return k.translate(s.solid(k), [o.at[0], o.at[1], 0]);
}
