// The roads as the driving engine gets them, and the height of whoever is on one. A road comes once, by way id and `from`, as soon as a square
// that touches it is read, and is never let go. Its line stays in whole centimetres of the national grid: the scene's metres are worked out
// afresh from them each time, never from metres worked out before.
import type { RoadFact } from "./facts.ts";
/** How wide a road is drawn, metres, by its kind; ways of other kinds are paths. */
export const WIDE: Record<string, number> = { motorway: 11, motorway_link: 6, trunk: 9, trunk_link: 6, primary: 8, primary_link: 6, secondary: 7, secondary_link: 6, tertiary: 6.5, tertiary_link: 5.5, residential: 5.5, unclassified: 5.5, living_street: 5, service: 3.6 };
/** A drive or a parking aisle: painted on the ground as a path is, not let down a kerb as a road is. */
export const isDrive = (kind: string, service?: string) => kind === "service" && (service === "driveway" || service === "parking_aisle");
/** A road whole from one junction to the next; `from` and `long`: where on its way it begins and how long the way is, cm. A tunnel is `closed` where its floor is not known under every point: the page draws only those it knows (./tunnel.ts). */
export interface Way extends Omit<RoadFact, "line" | "service"> { /** East, north, whole centimetres of the national grid. */ line: Int32Array; /** Drawn a kerb lower than the ground beside it, as every road is; drives and paths lie on the ground. */ low: boolean; /** Where a road deck ends at this stretch's first or last point (./make.ts deckEnds). */ decks?: DeckEnd[] }
/** A road deck's end at a stretch's first or last point, and how the wheels slide from it onto the road as drawn. */
export interface DeckEnd { /** Metres along the stretch from its first point: 0, or its length. */ at: number; /** The deck's height there, metres above the sea. */ h: number; /** How the deck climbs going on from its end along the road, metres a metre. */ slope: number; /** Over how many metres the wheels slide from the deck onto the road as drawn, 6 to 40. */ reach: number }
/** Centimetres in a kilometre: a square's lines are counted from its south-west corner. */
const KM = 100_000;
export const wayKey = (w: { id: number; from: number }) => w.id + ":" + w.from;
/** A square's road as the engine gets it. */
export function wayOf(r: RoadFact, i: number, j: number): Way {
  const line = new Int32Array(r.line.length); for (let k = 0; k < line.length; k += 2) { line[k] = r.line[k]! + i * KM; line[k + 1] = r.line[k + 1]! + j * KM; }
  const { service: _, line: __, ...rest } = r; return { ...rest, closed: r.closed || (r.tunnel && !(WIDE[r.kind] && r.heights?.length && r.heights.every((h) => h !== undefined))), line, low: !!WIDE[r.kind] && !isDrive(r.kind, r.service) };
}
/** The point `along` metres from a line's first point (cm in, metres out), the segment it lies on and how far into it, 0 to 1. Before the start or past the end: the end. */
export function pointAlong(line: ArrayLike<number>, along: number): { e: number; n: number; k: number; u: number } {
  let left = along * 100; const last = line.length / 2 - 1;
  for (let k = 0; k < last; k++) { const x = line[k * 2]!, y = line[k * 2 + 1]!, dx = line[k * 2 + 2]! - x, dy = line[k * 2 + 3]! - y, l = Math.hypot(dx, dy); if (left <= l || k === last - 1) { const u = l ? Math.max(0, Math.min(1, left / l)) : 0; return { e: (x + dx * u) / 100, n: (y + dy * u) / 100, k, u }; } left -= l; }
  return { e: line[0]! / 100, n: line[1]! / 100, k: 0, u: 0 };
}
/** What a height is read from, in metres of the national grid. */
export interface Under {
  /** The ground alone. */
  ground(e: number, n: number): number | undefined;
  /** The deck under a point whose middle line lies nearest, or undefined where no deck is. */
  deck(e: number, n: number): number | undefined;
  /** How much lower a road is drawn than the ground beside it, metres. */
  kerb: number;
}
/** How far from a mouth a tunnel's floor slides from the heights of the bake onto the page's own ground, metres (cases/TUNNELS.md, 2). */
export const SLIDE = 100;
/** Metres above the sea of what the wheels touch on a road, `along` metres (national grid) from its first point. In a tunnel its floor
 * (bake/tunnels.ts), which within 100 m of a mouth slides onto the road there; on a bridge its deck; elsewhere the road as drawn, a kerb below the
 * ground beside it (a drive or a path: the ground). A road takes a deck's height only as that deck's own way, or where it leads on from the deck's
 * end: there it begins at the deck's height and climb and slides onto the road as drawn, by the same smoothstep as a tunnel's floor at a mouth.
 * Never by where it lies: a road beneath a deck, however low, stays on the road (N10). `now`, the wheels' height a moment ago, is not read any
 * more. Nothing is to be added or taken off. */
export function heightOn(w: Way, along: number, _now: number | undefined, at: Under): number | undefined {
  const p = pointAlong(w.line, along), low = w.low ? at.kerb : 0;
  if (w.tunnel) { const h = w.heights, a = h?.[p.k], b = h?.[p.k + 1], base = a !== undefined && b !== undefined ? (a + (b - a) * p.u) / 100 : (a ?? b) !== undefined ? (a ?? b)! / 100 : undefined; if (base === undefined || !w.mouths) return base;
    let L = 0, y = base; const n = w.line.length / 2; for (let k = 1; k < n; k++) L += Math.hypot(w.line[k * 2]! - w.line[k * 2 - 2]!, w.line[k * 2 + 1]! - w.line[k * 2 - 1]!) / 100;
    for (const end of [0, 1]) { if (!(w.mouths & (1 << end))) continue; const reach = Math.min(SLIDE, w.mouths === 3 ? L / 2 : L), d = end ? L - along : along, m = end ? n - 1 : 0, g = at.ground(w.line[m * 2]! / 100, w.line[m * 2 + 1]! / 100), hm = h?.[m]; if (d >= reach || g === undefined || hm === undefined) continue; const t = 1 - Math.max(0, d) / reach; y += (g - low - hm / 100) * t * t * (3 - 2 * t); }
    return y; }
  if (w.bridge) { const d = at.deck(p.e, p.n); if (d !== undefined) return d; }
  const g = at.ground(p.e, p.n); let y = g === undefined ? undefined : g - low;
  if (y === undefined || !w.decks?.length) return y;
  let L = 0; for (let k = 2; k < w.line.length; k += 2) L += Math.hypot(w.line[k]! - w.line[k - 2]!, w.line[k + 1]! - w.line[k - 1]!) / 100;
  for (const e of w.decks) { const reach = Math.min(e.reach, w.decks.length > 1 ? L / 2 : L), d = Math.abs(along - e.at); if (d >= reach) continue; const t = 1 - d / reach; y += (e.h + e.slope * d - y) * t * t * (3 - 2 * t); }
  return y;
}
