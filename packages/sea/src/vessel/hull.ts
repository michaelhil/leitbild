// A hull seen from above, how far two of them are apart, and how close two vessels will come. Places and headings as in frame.ts.
import { ahead, type At } from "./frame.ts";

const RAD = Math.PI / 180;
/** The share of a hull's length over which its sides run in to the stem. */
export const ENTRANCE = .25;

/** A hull's outline from its length and beam, m: points [ahead, to starboard] from the middle of the hull, clockwise from the stem. A plain
 *  shape that every hull gets: straight sides, a square stern and a stem the sides run in to over the forward quarter. No vessel's real
 *  waterline: where the true shape matters (a double-ended ferry's two stems, a flared bow), the vessel's own outline goes in its place. */
export const outline = (length: number, width: number): readonly (readonly [number, number])[] => {
  const l = length / 2, w = width / 2, shoulder = l - length * ENTRANCE;
  return [[l, 0], [shoulder, w], [-l, w], [-l, -w], [shoulder, -w]];
};

/** An outline where the vessel is: its middle at a place, its stem on a heading. */
export const placed = (shape: readonly (readonly [number, number])[], at: At, towards: number): At[] => {
  const s = Math.sin(towards * RAD), c = Math.cos(towards * RAD);
  return shape.map(([fore, star]) => ({ east: at.east + fore * s + star * c, north: at.north + fore * c - star * s }));
};

const side = (o: At, p: At, q: At) => (p.east - o.east) * (q.north - o.north) - (p.north - o.north) * (q.east - o.east);
const cross = (a: At, b: At, c: At, d: At) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
const toEdge = (p: At, a: At, b: At) => {
  const e = b.east - a.east, n = b.north - a.north, long = e * e + n * n, t = long ? Math.max(0, Math.min(1, ((p.east - a.east) * e + (p.north - a.north) * n) / long)) : 0;
  return Math.hypot(p.east - a.east - t * e, p.north - a.north - t * n);
};
const within = (p: At, shape: readonly At[]) => {
  let inside = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const a = shape[i]!, b = shape[j]!;
    if (a.north > p.north !== b.north > p.north && p.east < a.east + (p.north - a.north) / (b.north - a.north) * (b.east - a.east)) inside = !inside;
  }
  return inside;
};

/** The least distance between two outlines, m: 0 when they touch, cross or lie in one another. An outline is two points or more, in order
 *  round it; two points are a line, such as a quay's face. */
export const gap = (a: readonly At[], b: readonly At[]) => {
  if (a.length < 2 || b.length < 2) throw new Error("An outline is two points or more");
  let least = Infinity;
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) {
    const a1 = a[i]!, a2 = a[(i + 1) % a.length]!, b1 = b[j]!, b2 = b[(j + 1) % b.length]!;
    if (cross(a1, a2, b1, b2)) return 0;
    least = Math.min(least, toEdge(a1, b1, b2), toEdge(b1, a1, a2));
  }
  return within(a[0]!, b) || within(b[0]!, a) ? 0 : least;
};

/** What the closest approach needs of a vessel: where it is, its heading and its speed along it, m/s (astern below nought). */
export interface Way extends At { readonly heading: number; readonly speed: number }

/** The closest approach of two vessels that keep their heading and speed, as a bridge reckons it: in how many seconds from now, and how far
 *  apart their middles are then, m. Already opening: 0 s and the distance now. Between their middles, not their hulls: for the hulls, place
 *  both outlines where they are after that time (`placed`, `ahead`) and take their `gap`. */
export const approach = (a: Way, b: Way): { after: number; apart: number } => {
  const e = b.east - a.east, n = b.north - a.north;
  const ve = b.speed * Math.sin(b.heading * RAD) - a.speed * Math.sin(a.heading * RAD), vn = b.speed * Math.cos(b.heading * RAD) - a.speed * Math.cos(a.heading * RAD);
  const fast = ve * ve + vn * vn, after = fast > 1e-12 ? Math.max(0, -(e * ve + n * vn) / fast) : 0;
  return { after, apart: Math.hypot(e + ve * after, n + vn * after) };
};

/** The least water between the hulls of two vessels that keep their heading and speed, in the next `within` seconds, and when: 0 where
 *  they touch. The water between two such hulls only falls and then only grows, so the least is found by closing in on it. */
export const passing = (a: Way, hullA: readonly (readonly [number, number])[], b: Way, hullB: readonly (readonly [number, number])[], within: number): { after: number; apart: number } => {
  const at = (t: number) => gap(placed(hullA, ahead(a, a.heading, a.speed * t), a.heading), placed(hullB, ahead(b, b.heading, b.speed * t), b.heading));
  let from = 0, to = Math.max(0, within);
  for (let i = 0; i < 48; i++) { const p = from + (to - from) / 3, q = to - (to - from) / 3; if (at(p) <= at(q)) to = q; else from = p; }
  return { after: (from + to) / 2, apart: at((from + to) / 2) };
};
