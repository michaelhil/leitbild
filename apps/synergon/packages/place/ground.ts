// The ground of a place that somebody works in: a hard floor, loose material on a part of it, and walls. A file of heights beside the scene (worlds/norway/places)
// says them; the page lays the hard floor into the country, and whoever runs the machines digs in the loose. Both read it here.
import type { Earth } from "@shared/components"; import { anchorAt, fromGrid } from "../ground/anchor.ts";

/** Heights over a place, cm: points a metre apart, or `cell` m, row by row from its corner. */
export interface Sheet { corner: readonly [number, number]; long: number; cell?: number; heights: readonly number[] }
export interface Ground { about: string; credit: string; /** Where the loose ground is kept, m; nothing loose lies beyond. */ dig: { corner: readonly [number, number]; side: number };
  /** What nothing goes through: upright boxes, m and degrees. */ walls: readonly { x: number; y: number; turn: number; long: number; wide: number; from: number; to: number }[]; loose: Sheet;
  /** The edge of the bare ground, a ring, m: nothing grows inside. */ outline: readonly (readonly [number, number])[]; /** Where wheels have worn it: a line, and m to either side of it. */ road: { half: number; line: readonly (readonly [number, number])[] } }
/** With its hard floor, which is a file of its own: only whoever comes near reads that. */
export interface GroundFile extends Ground { hard: Sheet; /** The land about that floor, where it was surveyed later than the country round it. */ land?: Sheet }

/** A sheet's height at a point, m, straight between its points; nothing beyond its edge. */
export const read = ({ corner: [X, Y], long, cell = 1, heights }: Sheet) => { const rows = heights.length / long; return (x: number, y: number): number | undefined => {
  const a = (x - X) / cell, b = (y - Y) / cell; if (!(a >= 0 && b >= 0 && a <= long - 1 && b <= rows - 1)) return undefined; const i = Math.min(long - 2, Math.floor(a)), j = Math.min(rows - 2, Math.floor(b)), u = a - i, v = b - j, k = j * long + i;
  return ((heights[k]! * (1 - u) + heights[k + 1]! * u) * (1 - v) + (heights[k + long]! * (1 - u) + heights[k + long + 1]! * u) * v) / 100; }; };
/** How far a point lies inside a sheet's edge, m; less than nothing: outside. */
export const inside = ({ corner: [X, Y], long, cell = 1, heights }: Sheet, x: number, y: number) => Math.min(x - X, y - Y, X + (long - 1) * cell - x, Y + (heights.length / long - 1) * cell - y);

/** A place in the country: where on the earth it lies, its edge, and where its hard floor is to be had. */
export interface Bare { earth: Earth; outline: Ground["outline"]; heights: string }
/** What a place lays into the country: the land about it, if it has its own, and its hard floor on that. */
export interface Laid { earth: Earth; hard: Sheet; land?: Sheet }
/** m to a ring's edge from a point: more than nothing inside it. */
export function within(ring: Ground["outline"], x: number, y: number) { let inside = false, least = 1 / 0; ring.forEach(([a, b], i) => { const [c, d] = ring[(i + 1) % ring.length]!, l = (c - a) ** 2 + (d - b) ** 2, u = l ? Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / l)) : 0; least = Math.min(least, Math.hypot(x - a - u * (c - a), y - b - u * (d - b))); if (b > y !== d > y && x < a + (y - b) / (d - b) * (c - a)) inside = !inside; }); return inside ? least : -least; }
/** Whether a point of the national grid lies on the bare ground of one of these places. */
export function bare(places: readonly Bare[]) { const all = places.map(({ earth, outline }) => ({ anchor: anchorAt(earth.lon, earth.lat), outline })); return (east: number, north: number) => all.some(({ anchor, outline }) => Math.abs(east - anchor.east) + Math.abs(north - anchor.north) < 1000 && within(outline, ...fromGrid(anchor, east, north)) > 0); }
/** m over which it goes over into the country's own heights at its edge. */ const EASE = 3;
/** The country's heights (`height`, on the national grid) with the hard floors of these places in them. */
export function laid(height: (east: number, north: number) => number, places: readonly Laid[]) {
  const all = places.map(({ earth, hard, land }) => ({ anchor: anchorAt(earth.lon, earth.lat), up: earth.up ?? 0, sheets: [...land ? [land] : [], hard].map((s) => ({ s, read: read(s) })) }));
  return (east: number, north: number) => { let h = height(east, north); for (const { anchor, up, sheets } of all) { if (Math.abs(east - anchor.east) + Math.abs(north - anchor.north) > 1000) continue; const [x, y] = fromGrid(anchor, east, north); for (const { s, read } of sheets) { const own = read(x, y); if (own !== undefined) { const u = Math.min(1, inside(s, x, y) / EASE); h = h * (1 - u) + (up + own) * u; } } } return h; };
}
