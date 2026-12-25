// Buildings from numbers: walls round any outline with openings in them, windows, fins, floors with holes, stairs, railings, columns.
// No sizes in here, and no plant. An outline goes counter-clockwise seen from above and is the OUTER face of the walls; edge i runs from
// corner i to corner i + 1, and a place on it is told as metres from corner i, metres inward and metres up. Every solid is closed, so
// that a cut through the building is filled. How a building's parts are named so that a scene can open it: shared/building.ts.
import type { Kit, Mesh } from "./kit.ts";
import type { Vec2, Vec3 } from "./math.ts";
import { carved, pierced } from "./skin.ts";

/** A hole in a wall: which edge, the middle along it, how wide, from height to height. */
export interface Opening { edge: number; at: number; wide: number; low: number; high: number }
export const rectangle = ([x0, x1]: Vec2, [y0, y1]: Vec2): Vec2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

const corner = (o: Vec2[], i: number) => o[(i + o.length) % o.length]!;
/** Whether the outline turns left at a corner, as a house does at every corner that sticks out. */
const out = (o: Vec2[], i: number) => { const a = corner(o, i - 1), b = corner(o, i), c = corner(o, i + 1); return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 0; };
export const lengthOf = (o: Vec2[], edge: number) => { const a = corner(o, edge), b = corner(o, edge + 1); return Math.hypot(b[0] - a[0], b[1] - a[1]); };
/** What is drawn in an edge's own measures (along, inward, up), put where that edge is. */
export function onEdge(k: Kit, o: Vec2[], edge: number, m: Mesh): Mesh {
  const a = corner(o, edge), b = corner(o, edge + 1);
  return k.translate(k.rotate(m, [0, 0, 1], Math.atan2(b[1] - a[1], b[0] - a[0])), [a[0], a[1], 0]);
}
/** A block from one corner to the other. */
export const block = (k: Kit, a: Vec3, b: Vec3): Mesh => k.translate(k.box(b[0] - a[0], b[1] - a[1], b[2] - a[2]), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2]]);

/** The walls on some of an outline's edges (all of them when none are named). Each fills the corner it starts at and stops short of the one it
 *  ends at, so that none overlap; one that ends against another building is named in `through` and runs to its end. */
export function walls(k: Kit, o: Vec2[], thick: number, low: number, high: number, { edges = o.map((_, i) => i), openings = [] as Opening[], through = [] as number[] } = {}): Mesh {
  return k.merge(edges.map((i) => {
    const long = lengthOf(o, i), from = out(o, i) ? 0 : -thick, to = out(o, i + 1) && !through.includes(i) ? long - thick : long;
    const holes = openings.filter((h) => h.edge === i).map((h): [Vec3, Vec3] => {
      const a = h.at - h.wide / 2, b = h.at + h.wide / 2;
      if (a <= Math.max(from, 0) + thick || b >= long - thick) throw new Error(`walls: the opening at ${h.at} m on edge ${i} reaches a corner`);
      return [[a, -thick, h.low], [b, 2 * thick, h.high]];
    });
    return onEdge(k, o, i, carved(k, [from, 0, low], [to, thick, high], holes));
  }));
}
/** Openings of one size side by side: `count` of them with their middles spread evenly between two places of an edge. */
export const spread = (edge: number, count: number, [from, to]: Vec2, wide: number, [low, high]: Vec2): Opening[] =>
  Array.from({ length: count }, (_, i) => ({ edge, at: from + (to - from) * (i + 1 / 2) / count, wide, low, high }));
/** What fills openings: a pane `back` metres in and `thick`, and round it a frame `wide` across. */
export function panes(k: Kit, o: Vec2[], openings: Opening[], { back, thick }: { back: number; thick: number }): Mesh {
  return k.merge(openings.map((h) => onEdge(k, o, h.edge, block(k, [h.at - h.wide / 2, back, h.low], [h.at + h.wide / 2, back + thick, h.high]))));
}
/** Upright bars in openings, so many in each, and a frame of the same bars round it. */
export function bars(k: Kit, o: Vec2[], openings: Opening[], count: number, { wide, from, to }: { wide: number; from: number; to: number }): Mesh {
  return k.merge(openings.flatMap((h) => {
    const a = h.at - h.wide / 2, b = h.at + h.wide / 2, step = (h.wide - wide) / (count + 1);
    const upright = Array.from({ length: count + 2 }, (_, i) => block(k, [a + i * step, from, h.low + wide], [a + i * step + wide, to, h.high - wide]));
    return [...upright, block(k, [a, from, h.low], [b, to, h.low + wide]), block(k, [a, from, h.high - wide], [b, to, h.high])].map((m) => onEdge(k, o, h.edge, m));
  }));
}
/** Upright fins outside a wall, about `step` apart and evenly spread, none where `free` says so. */
export function fins(k: Kit, o: Vec2[], edges: number[], step: number, { wide, deep, gap = 0 }: { wide: number; deep: number; gap?: number }, [low, high]: Vec2, free: Opening[] = []): Mesh {
  return k.merge(edges.flatMap((e) => {
    const long = lengthOf(o, e), n = Math.max(1, Math.round((long - wide) / step));
    return Array.from({ length: n + 1 }, (_, i) => i * (long - wide) / n).flatMap((u) => {
      const over = free.filter((h) => h.edge === e && u + wide > h.at - h.wide / 2 && u < h.at + h.wide / 2 && h.low < high && h.high > low).sort((a, b) => a.low - b.low);
      let z = low; const runs: Vec2[] = [];
      for (const h of over) { if (h.low - z > wide) runs.push([z, h.low]); z = Math.max(z, h.high); }
      if (high - z > wide) runs.push([z, high]);
      return runs.map(([z0, z1]) => onEdge(k, o, e, block(k, [u, -deep - gap, z0], [u + wide, -gap, z1])));
    });
  }));
}
/** A floor or a flat roof: its upper side at `top`, `thick` downward, with holes. */
export const slab = (k: Kit, o: Vec2[], top: number, thick: number, holes: Vec2[][] = []): Mesh => k.translate(holes.length ? pierced(k, o, holes, thick) : k.extrude(o, thick), [0, 0, top - thick]);
/** The same for a rectangle with rectangular holes, in any row and also across its edge. */
export const deck = (k: Kit, [x0, x1]: Vec2, [y0, y1]: Vec2, top: number, thick: number, holes: [Vec2, Vec2][] = []): Mesh =>
  carved(k, [x0, y0, top - thick], [x1, y1, top], holes.map(([x, y]): [Vec3, Vec3] => [[x[0], y[0], top - 2 * thick], [x[1], y[1], top + thick]]));
/** An outline drawn in on all sides. */
export const inside = (k: Kit, o: Vec2[], by: number): Vec2[] => k.offsetOutline(o, by);
/** Posts with a square foot, from height to height. */
export const posts = (k: Kit, at: Vec2[], [wide, deep]: Vec2, [low, high]: Vec2): Mesh => k.merge(at.map(([x, y]) => block(k, [x - wide / 2, y - deep / 2, low], [x + wide / 2, y + deep / 2, high])));

/** One flight of stairs that starts at the origin and climbs along x, in the middle of y: closed, with its underside slanting. */
export function flight(k: Kit, { rise, run, steps, wide, thick }: { rise: number; run: number; steps: number; wide: number; thick: number }): Mesh {
  const dz = rise / steps, dx = run / steps, side: Vec2[] = [[0, 0]];
  for (let i = 0; i < steps; i++) side.push([i * dx, (i + 1) * dz], [(i + 1) * dx, (i + 1) * dz]);
  side.push([run, rise - thick], [thick * run / rise, 0]);
  return k.translate(k.rotate(k.extrude(side, wide), [1, 0, 0], Math.PI / 2), [0, wide / 2, 0]);
}
/** Stairs from floor to floor in a well that starts at (x, y): flights to and fro along x, side by side, a landing at each turn. */
export function stairs(k: Kit, [x, y]: Vec2, { long, wide, landing, thick, riser }: { long: number; wide: number; landing: number; thick: number; riser: number }, [low, high]: Vec2, flights: number): Mesh {
  const rise = (high - low) / flights, steps = Math.round(rise / riser), one = flight(k, { rise, run: long - 2 * landing, steps, wide, thick });
  return k.merge(Array.from({ length: flights }, (_, i) => {
    const back = i % 2 === 1, z = low + i * rise, step = k.translate(back ? k.rotate(one, [0, 0, 1], Math.PI) : one, [back ? x + long - landing : x + landing, y + wide * (back ? 3 : 1) / 2, z]);
    if (i + 1 === flights) return [step];
    const end = back ? x : x + long - landing; return [step, block(k, [end, y, z + rise - thick], [end + landing, y + 2 * wide, z + rise])];
  }).flat());
}
/** A railing along a line of points on a floor: posts about `step` apart, a rail on top and one half way. */
export function railing(k: Kit, line: Vec3[], { high, step, thick }: { high: number; step: number; thick: number }): Mesh {
  const parts: Mesh[] = [];
  line.slice(1).forEach((b, i) => {
    const a = line[i]!, long = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(long / step)), at = (t: number, up: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + up];
    for (const h of [high, high / 2]) parts.push(k.tubePath([at(0, h), at(1, h)], thick / 2, { segments: 6 }));
    for (let j = i ? 1 : 0; j <= n; j++) parts.push(k.tubePath([at(j / n, 0), at(j / n, high)], thick / 2, { segments: 4 }));
  });
  return k.merge(parts);
}
