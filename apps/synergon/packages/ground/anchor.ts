// A scene's own metres: true east and north of its anchor, on the flat plane that touches the ground there. The map data lies on the
// national grid, which is stretched and turned against that (at Bergen by 0.3 % and 8 degrees), so whatever enters a scene from the grid,
// or asks the grid from a scene, goes through here: places, directions and lengths. An anchor is eight numbers: its point in the grid and
// three pairs k, q, c, so that grid = point + k w + q w2 + c w3 for a place w = (east, north), multiplied as a complex number; both maps
// keep angles, which is why that is enough. Against the ellipsoid: within 1 cm as far as 5 km from the anchor, 2 cm at 10 km
// (./anchor.test.ts). One anchor holds for everything in a scene that can touch. A trip that leaves it behind takes a new one for all of
// it at once, through the grid: `moved`.
import { sinCos } from "./exact.ts";
import { national } from "./frame.ts";

type Pair = readonly [number, number];
export interface Anchor { readonly east: number; readonly north: number; /** k, q and c: from the scene to the grid. */ readonly there: readonly number[]; /** The same three, back. */ readonly back: readonly number[] }

const times = (a: Pair, b: Pair): [number, number] => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], minus = (a: Pair, b: Pair): [number, number] => [a[0] - b[0], a[1] - b[1]];
const over = (a: Pair, b: Pair): [number, number] => { const m = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / m, (a[1] * b[0] - a[0] * b[1]) / m]; };
/** k w + q w2 + c w3. */
const run = (p: readonly number[], x: number, y: number): [number, number] => {
  const a = p[4]! * x - p[5]! * y + p[2]!, b = p[4]! * y + p[5]! * x + p[3]!, c = a * x - b * y + p[0]!, d = a * y + b * x + p[1]!; return [c * x - d * y, c * y + d * x];
};
/** Its slope, k + 2 q w + 3 c w2: how much a short way there is turned and stretched. */
const slope = (p: readonly number[], x: number, y: number): [number, number] => {
  const a = 3 * (p[4]! * x - p[5]! * y) + 2 * p[2]!, b = 3 * (p[4]! * y + p[5]! * x) + 2 * p[3]!; return [a * x - b * y + p[0]!, a * y + b * x + p[1]!];
};

const RAD = Math.PI / 180, R = 6378137, F = 1 / 298.257222101, E2 = F * (2 - F), NEAR = 50 / 111320, WIDE = 8000 / 111320;   // degrees of latitude in 50 m and 8 km
/** The anchor at a longitude and latitude, degrees. */
export function anchorAt(lon: number, lat: number): Anchor {
  const space = (lo: number, la: number) => { const [s, c] = sinCos(la * RAD), [sl, cl] = sinCos(lo * RAD), n = R / Math.sqrt(1 - E2 * s * s); return [n * c * cl, n * c * sl, n * (1 - E2) * s] as const; };
  const o = space(lon, lat), g = national(lon, lat), [sp, cp] = sinCos(lat * RAD), [sl, cl] = sinCos(lon * RAD);
  /** The same point east or west of the anchor, on the plane and in the grid. */
  const pair = (by: number) => { const p = space(lon + by / cp, lat), x = p[0] - o[0], y = p[1] - o[1], z = p[2] - o[2], w: Pair = [cl * y - sl * x, cp * z - sp * (cl * x + sl * y)]; return [w, minus(national(lon + by / cp, lat), g)] as const; };
  const [w0, g0] = pair(NEAR), [w9, g9] = pair(-NEAR), k = over(minus(g0, g9), minus(w0, w9)), [w1, g1] = pair(WIDE), [w2, g2] = pair(-WIDE);
  const r1 = over(minus(g1, times(k, w1)), times(w1, w1)), r2 = over(minus(g2, times(k, w2)), times(w2, w2)), c = over(minus(r1, r2), minus(w1, w2)), q = minus(r1, times(c, w1));
  // the way back is the same series turned round: 1/k, -q/k3, (2 q2 - k c)/k5
  const b1 = over([1, 0], k), b2 = times(b1, b1), b3 = times(b2, b1), q2 = times(q, q), q3 = times(minus([2 * q2[0], 2 * q2[1]], times(k, c)), times(b3, b2)), qb = times(q, b3);
  return { east: g[0], north: g[1], there: [...k, ...q, ...c], back: [...b1, -qb[0], -qb[1], ...q3] };
}
/** A place in the scene, metres true east and north of the anchor, as national metres. */
export const toGrid = (a: Anchor, east: number, north: number): [number, number] => { const p = run(a.there, east, north); return [a.east + p[0], a.north + p[1]]; };
/** National metres as a place in the scene. */
export const fromGrid = (a: Anchor, east: number, north: number): [number, number] => run(a.back, east - a.east, north - a.north);
/** A short way (a direction, a speed, a length) at a place of the scene, as the grid has it: turned and stretched. */
export const wayToGrid = (a: Anchor, east: number, north: number, de: number, dn: number): [number, number] => times(slope(a.there, east, north), [de, dn]);
/** A short way at a place of the grid, as the scene has it. */
export const wayFromGrid = (a: Anchor, east: number, north: number, de: number, dn: number): [number, number] => times(slope(a.back, east - a.east, north - a.north), [de, dn]);
/** Something that stands at a place and points or moves in a direction, taken from one anchor to another. */
export const moved = (from: Anchor, to: Anchor, p: { east: number; north: number; de: number; dn: number }) => {
  const g = toGrid(from, p.east, p.north), w = wayToGrid(from, p.east, p.north, p.de, p.dn), [east, north] = fromGrid(to, g[0], g[1]), [de, dn] = wayFromGrid(to, g[0], g[1], w[0], w[1]); return { east, north, de, dn };
};
