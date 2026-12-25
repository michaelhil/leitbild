// Distances, bearings and "inside" on the file's own numbers. No map projection: positions stay longitude and latitude, and what is
// measured is measured on the ellipsoid (GRS 80), at the place it is asked from.
import { UNIT, type At, type Point, type Run } from "./form.ts";
const A = 6378137, E2 = 0.006694380022903416, RAD = Math.PI / 180 / UNIT;
/** A bearing from 0 up to, never at, 360. */
const round = (d: number) => { const b = d < 0 ? d + 360 : d; return b >= 360 ? 0 : b; };
const space = (at: At): [number, number, number] => { const lon = at[0] * RAD, lat = at[1] * RAD, s = Math.sin(lat), c = Math.cos(lat), n = A / Math.sqrt(1 - E2 * s * s); return [n * c * Math.cos(lon), n * c * Math.sin(lon), n * (1 - E2) * s]; };

/** Metres east and north from `a` to `b`, in the level plane at `a`. A bearing made of it is the bearing AT `a`, true at any distance; the
 * length of it is short of the way over the water by under a metre within 50 km. */
export function offset(a: At, b: At): [east: number, north: number] {
  const p = space(a), q = space(b), dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], lon = a[0] * RAD, lat = a[1] * RAD;
  return [-Math.sin(lon) * dx + Math.cos(lon) * dy, -Math.sin(lat) * (Math.cos(lon) * dx + Math.sin(lon) * dy) + Math.cos(lat) * dz];
}
/** Metres between two positions (the straight line through the water: within 50 km it is the way over it to a decimetre). */
export const metres = (a: At, b: At) => { const p = space(a), q = space(b); return Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); };
/** The bearing of `b` as seen from `a`: degrees true, clockwise from north, 0 up to 360. */
export const bearing = (a: At, b: At) => { const [e, n] = offset(a, b); return round(Math.atan2(e, n) * 180 / Math.PI); };
/** Whether a bearing lies in the arc that runs clockwise from `from` to `to`; an arc from a bearing to itself is the whole circle. */
export const inArc = (b: number, from: number, to: number) => { const turn = (x: number) => ((x % 360) + 360) % 360, w = turn(to - from); return w === 0 ? true : turn(b - from) <= w; };

/** Whether a position lies in an area: inside an odd number of its rings. Exact, in whole numbers; a point on a border two areas share
 * belongs to one of them. */
export function inside(rings: Run[], at: At): boolean {
  const x = at[0], y = at[1]; let odd = false;
  for (const r of rings) for (let k = 0, n = r.length, j = n - 2; k < n; j = k, k += 2) { const x0 = r[j]!, y0 = r[j + 1]!, x1 = r[k]!, y1 = r[k + 1]!; if ((y0 > y) === (y1 > y)) continue; const side = (x1 - x0) * (y - y0) - (x - x0) * (y1 - y0); if (side !== 0 && (side > 0) === (y1 > y0)) odd = !odd; }
  return odd;
}
/** The box of some runs: west, south, east, north. */
export function boxOf(runs: Run[]): [number, number, number, number] { let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity; for (const r of runs) for (let k = 0; k < r.length; k += 2) { const x = r[k]!, y = r[k + 1]!; if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; } return [w, s, e, n]; }

/** Of rows that stand at a point, those within so many metres of a position, nearest first, each with its distance and its bearing from
 * there. For marks, lights, shoals, islets, quays and ramps alike. */
export function near<T extends Pick<Point, "at">>(rows: readonly T[], at: At, within: number): { row: T; metres: number; bearing: number }[] {
  const dLat = within / 110500 * UNIT, dLon = dLat / Math.max(.01, Math.cos(at[1] * RAD)) * 1.01, out: { row: T; metres: number; bearing: number }[] = [];
  for (const row of rows) { if (Math.abs(row.at[1] - at[1]) > dLat || Math.abs(row.at[0] - at[0]) > dLon) continue; const m = metres(at, row.at); if (m <= within) out.push({ row, metres: m, bearing: bearing(at, row.at) }); }
  return out.sort((a, b) => a.metres - b.metres);
}
/** The stretch of some lines nearest a position: how far it is, and the bearing the line runs on there (from its earlier point to its later). */
export function along(lines: Run[], at: At): { metres: number; bearing: number } | undefined {
  let best: { metres: number; bearing: number } | undefined;
  for (const l of lines) { let was = offset(at, [l[0]!, l[1]!]); for (let k = 2; k < l.length; k += 2) { const now = offset(at, [l[k]!, l[k + 1]!]), dx = now[0] - was[0], dy = now[1] - was[1], len = dx * dx + dy * dy, t = len ? Math.max(0, Math.min(1, -(was[0] * dx + was[1] * dy) / len)) : 0, m = Math.hypot(was[0] + dx * t, was[1] + dy * t);
    if (len && (!best || m < best.metres)) best = { metres: m, bearing: round(Math.atan2(dx, dy) * 180 / Math.PI) }; was = now; } }
  return best;
}
