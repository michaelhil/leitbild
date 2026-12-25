// The hull's lines: stations along the ship, each a section told by a few numbers (params/hull.toml [lines]).
// Under water a section is a super-ellipse from the keel to the waterline; above it runs from the waterline to the deck's edge, flared.
// Everything that stands on the hull's side asks here how wide the ship is at a place.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";

/** One list per quantity, one entry per station. `s` is measured from the transom, forward. */
export interface Lines { s: number[]; wl: number[]; edge: number[]; keel: number[]; full: number[]; deck: number[]; flare: number[]; mid: number; /** In how many flat pieces the side above water is drawn. */ steps: number }
export const LISTS = ["s", "wl", "edge", "keel", "full", "deck", "flare"] as const;
export const lines = (c: Ctx): Lines => ({ ...Object.fromEntries(LISTS.map((n) => [n, c.arr(`lines.${n}`) as number[]])), mid: c.p("hull.length") / 2, steps: (c.arr("hull.steps") as number[])[1] } as unknown as Lines);

/** A section: half-breadth at the waterline (or at its lowest place, where that is above water), at the deck's edge, its lowest place, how full it is, the deck's height, its flare. */
export interface Section { s: number; wl: number; edge: number; keel: number; full: number; deck: number; flare: number }
export const station = (l: Lines, i: number): Section => ({ s: l.s[i]!, wl: l.wl[i]!, edge: l.edge[i]!, keel: l.keel[i]!, full: l.full[i]!, deck: l.deck[i]!, flare: l.flare[i]! });
/** The section at any place along the ship, between the two stations beside it. */
export function sectionAt(l: Lines, s: number): Section {
  const last = l.s.length - 1, at = Math.min(Math.max(s, l.s[0]!), l.s[last]!);
  let i = 0; while (i + 2 <= last && l.s[i + 1]! <= at) i++;
  const a = station(l, i), b = station(l, i + 1), t = b.s > a.s ? (at - a.s) / (b.s - a.s) : 0, mix = (p: number, q: number) => p + (q - p) * t;
  return { s: at, wl: mix(a.wl, b.wl), edge: mix(a.edge, b.edge), keel: mix(a.keel, b.keel), full: mix(a.full, b.full), deck: mix(a.deck, b.deck), flare: mix(a.flare, b.flare) };
}
/** Where a section's side begins above water. */
export const low = (q: Section) => Math.max(q.keel, 0);
/** Half the ship's breadth at a height of a section; nothing below the keel or above the deck. */
export function breadth(q: Section, z: number): number {
  if (z < q.keel || z > q.deck) return 0;
  if (z < 0) return q.wl * Math.pow(1 - Math.pow(z / q.keel, q.full), 1 / q.full);
  const u = q.deck > low(q) ? (z - low(q)) / (q.deck - low(q)) : 1;
  return q.wl + (q.edge - q.wl) * Math.pow(u, q.flare);
}
/** The breadth of the ship as it is drawn: above water its side is flat from step to step, and stands a little outside a hollow flare. What is laid on the side lies on that. */
export function breadthAt(l: Lines, s: number, z: number): number {
  const q = sectionAt(l, s), from = low(q), high = q.deck - from; if (z <= from || z >= q.deck || high <= 0) return breadth(q, z);
  const u = (z - from) / high * l.steps, i = Math.min(Math.floor(u), l.steps - 1), at = (j: number) => breadth(q, from + high * j / l.steps); return at(i) + (at(i + 1) - at(i)) * (u - i);
}
/** A place on the ship's port side, in the ship's frame, and how far the side leans outward there. */
export const onSide = (l: Lines, s: number, z: number): Vec3 => [s - l.mid, breadthAt(l, s, z), z];

/** Half a section under water, from the keel to the waterline: [across, up]. */
export const under = (q: Section, steps: number): Vec2[] => Array.from({ length: steps + 1 }, (_, j) => {
  const a = (j / steps) * (Math.PI / 2), e = 2 / q.full;
  return [q.wl * Math.pow(Math.sin(a), e), j === steps ? 0 : q.keel * Math.pow(Math.cos(a), e)] as Vec2;
});
/** Half a section above water, from its lowest place to the deck's edge. */
export const above = (q: Section, steps: number): Vec2[] => Array.from({ length: steps + 1 }, (_, j) => {
  const u = j / steps; return [q.wl + (q.edge - q.wl) * Math.pow(u, q.flare), low(q) + (q.deck - low(q)) * u] as Vec2;
});
/** A half section made a whole ring round the ship at one place: port side up, starboard side down. `point` says its first place lies on the centreline. */
export const ringOf = (half: Vec2[], x: number, point: boolean): Vec3[] => [
  ...half.map(([y, z]) => [x, y, z] as Vec3),
  ...half.slice(point ? 1 : 0).reverse().map(([y, z]) => [x, -y, z] as Vec3),
];

/** The hull under water: every station whose keel is in the water. */
export const wet = (k: Kit, l: Lines, steps: number): Mesh => k.loft(l.s.map((_, i) => station(l, i)).filter((q) => q.keel < 0).map((q) => ringOf(under(q, steps), q.s - l.mid, true)));
/** The hull above water, with its decks. */
export const dry = (k: Kit, l: Lines, steps: number): Mesh => k.loft(l.s.map((_, i) => station(l, i)).map((q) => ringOf(above(q, steps), q.s - l.mid, false)));
