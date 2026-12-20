// The roads as the driving engine gets them, and the height of whoever is on one. A road comes once, by way id and `from`, as soon as a square
// that touches it is read, and is never let go. Its line stays in whole centimetres of the national grid: the scene's metres are worked out
// afresh from them each time, never from metres worked out before.
import { HALO, type Facts, type Line, type RoadFact } from "./facts.ts"; import { REGION } from "./rules.ts";
/** How wide a road is drawn, metres, by its kind; ways of other kinds are paths. */
export const WIDE: Record<string, number> = { motorway: 11, motorway_link: 6, trunk: 9, trunk_link: 6, primary: 8, primary_link: 6, secondary: 7, secondary_link: 6, tertiary: 6.5, tertiary_link: 5.5, residential: 5.5, unclassified: 5.5, living_street: 5, service: 3.6 };
/** A drive or a parking aisle: painted on the ground as a path is, not let down a kerb as a road is. */
export const isDrive = (kind: string, service?: string) => kind === "service" && (service === "driveway" || service === "parking_aisle");
/** A road whole from one junction to the next; `from` and `long`: where on its way it begins and how long the way is, cm. A tunnel is `closed` where its floor is not known under every point: the page draws only those it knows (./tunnel.ts). */
export interface Way extends Omit<RoadFact, "line" | "service"> { /** East, north, whole centimetres of the national grid. */ line: Int32Array; /** Drawn a kerb lower than the ground beside it, as every road is; drives and paths lie on the ground. */ low: boolean; /** Where a road deck ends at this stretch's first or last point (./make.ts deckEnds). */ decks?: DeckEnd[]; /** Of a way drawn on the ground: a road drawn a kerb lower ends at its first point (1), its last (2) or both (`kerbsOf`). */ kerbs?: number }
/** A road deck's end at a stretch's first or last point, and how the wheels slide from it onto the road as drawn. */
export interface DeckEnd { /** Metres along the stretch from its first point: 0, or its length. */ at: number; /** The deck's height there, metres above the sea. */ h: number; /** How the deck climbs going on from its end along the road, metres a metre. */ slope: number; /** Over how many metres the wheels slide from the deck onto the road as drawn, 6 to 40. */ reach: number }
/** Centimetres in a kilometre: a square's lines are counted from its south-west corner. */
const KM = 100_000;
export const wayKey = (w: { id: number; from: number }) => w.id + ":" + w.from;
/** A map tunnel that lies half or more of its length under building outlines (`REGION.passage`) is a road through or under a building: a
 *  gateway, a drive under a wing, lanes under a canopy. Its floor is the street's, so it is an ordinary road on the ground: no tube, no mouths,
 *  no ground opened (TUNNELS-1, 20 December). Decided once for the whole stretch, from its line and the outlines over it, so only where every
 *  square it reaches sees all of them: a square holds every building within its halo (HALO), and a stretch reaches a square's ground from as far
 *  as the ground is eased from a mouth (`REGION.ease`); a stretch longer than the difference keeps its tube. Only roads a tube is drawn for. */
export function passages(f: Facts): Facts {
  const most = (HALO - REGION.ease) * 100; let boxes: { ring: Line; x0: number; x1: number; y0: number; y1: number }[] | undefined;
  const inRing = (r: Line, x: number, y: number) => { let is = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const a = r[i]!, b = r[i + 1]!, c = r[j]!, d = r[j + 1]!; if (b > y !== d > y && x < (c - a) * (y - b) / (d - b) + a) is = !is; } return is; };
  f.roads = f.roads.map((r) => {
    const l = r.line, n = l.length / 2; if (!r.tunnel || !WIDE[r.kind] || n < 2) return r; let long = 0; for (let k = 1; k < n; k++) long += Math.hypot(l[k * 2]! - l[k * 2 - 2]!, l[k * 2 + 1]! - l[k * 2 - 1]!); if (!long || long > most) return r;
    boxes ??= f.houses.map(({ ring }) => { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (let k = 0; k < ring.length; k += 2) { x0 = Math.min(x0, ring[k]!); x1 = Math.max(x1, ring[k]!); y0 = Math.min(y0, ring[k + 1]!); y1 = Math.max(y1, ring[k + 1]!); } return { ring, x0, x1, y0, y1 }; });
    let under = 0; for (let k = 1; k < n; k++) { const ax = l[k * 2 - 2]!, ay = l[k * 2 - 1]!, dx = l[k * 2]! - ax, dy = l[k * 2 + 1]! - ay, d = Math.hypot(dx, dy), m = Math.max(1, Math.round(d / 100));   // the middle of every metre
      for (let q = 0; q < m; q++) { const x = ax + dx * (q + .5) / m, y = ay + dy * (q + .5) / m; if (boxes.some((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1 && inRing(b.ring, x, y))) under += d / m; } }
    if (under < long * REGION.passage) return r; const { heights: _, mouths: __, ...road } = r; return { ...road, tunnel: false };
  });
  return f;
}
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
/** m: where a way drawn on the ground meets a road drawn a kerb lower, the wheels come down the kerb over this far along the way, as over a
 *  dropped kerb, so that both give the same height where they meet. */
export const RAMP = 2;
/** Each way drawn on the ground told where a road drawn a kerb lower ends at one of its ends (not a bridge or tunnel: those have their own
 *  heights there). The same for every square, since every way that touches a point comes with each square that holds it. */
export function kerbsOf<T extends Way>(ways: readonly T[]): T[] {
  const lowEnds = new Set<string>(), end = (w: Way, last: boolean) => last ? `${w.line[w.line.length - 2]},${w.line[w.line.length - 1]}` : `${w.line[0]},${w.line[1]}`;
  for (const w of ways) if (w.low && !w.bridge && !w.tunnel && w.line.length >= 4) { lowEnds.add(end(w, false)); lowEnds.add(end(w, true)); }
  return ways.map((w) => { if (w.low || w.line.length < 4) return w; const k = (lowEnds.has(end(w, false)) ? 1 : 0) | (lowEnds.has(end(w, true)) ? 2 : 0); return k ? { ...w, kerbs: k } : w; });
}
/** The decks' ends that two squares know of one road: each square sees only those that lie in it, and either may come first. Of an end that both
 * see, the longer slide counts. */
export function joined(a: readonly DeckEnd[] = [], b: readonly DeckEnd[] = []): DeckEnd[] {
  const all = [...a]; for (const d of b) { const k = all.findIndex((q) => Math.abs(q.at - d.at) < 1); if (k < 0) all.push(d); else if (d.reach > all[k]!.reach) all[k] = d; }
  return all.sort((p, q) => p.at - q.at);
}
/** Metres above the sea of what the wheels touch on a road, `along` metres (national grid) from its first point. In a tunnel its floor
 * (bake/tunnels.ts), to its mouths; on a bridge its deck; elsewhere the road as drawn, a kerb below the ground beside it (a drive or a path:
 * the ground). A road takes a deck's height only as that deck's own way, or where it leads on from the deck's end or from a tunnel's mouth
 * (`decks`, ./make.ts deckEnds; one rule for both, coordinator 18 December): there it begins at that height and climb and slides onto the road
 * as drawn, by a smoothstep.
 * Never by where it lies: a road beneath a deck, however low, stays on the road (N10). `now`, the wheels' height a moment ago, is not read any
 * more. `place`: where on the road a wheel stands, beside the line: the ground is read there, so that a road that leans is felt as it is drawn;
 * a deck and a tunnel's floor are level across. Nothing is to be added or taken off. */
export function heightOn(w: Way, along: number, _now: number | undefined, at: Under, place?: { e: number; n: number }): number | undefined {
  const p = pointAlong(w.line, along), low = w.low ? at.kerb : 0;
  if (w.tunnel) { const h = w.heights, a = h?.[p.k], b = h?.[p.k + 1]; return a !== undefined && b !== undefined ? (a + (b - a) * p.u) / 100 : (a ?? b) !== undefined ? (a ?? b)! / 100 : undefined; }
  if (w.bridge) { const d = at.deck(p.e, p.n); if (d !== undefined) return d; }
  const { e, n } = place ?? p, g = at.ground(e, n); let y = g === undefined ? undefined : g - low;
  if (y === undefined || !w.decks?.length && !w.kerbs) return y;
  let L = 0; for (let k = 2; k < w.line.length; k += 2) L += Math.hypot(w.line[k]! - w.line[k - 2]!, w.line[k + 1]! - w.line[k - 1]!) / 100;
  if (w.kerbs) for (const end of [0, 1]) { if (!(w.kerbs & (1 << end))) continue; const reach = Math.min(RAMP, w.kerbs === 3 ? L / 2 : L), d = end ? L - along : along; if (d >= reach) continue; const t = 1 - Math.max(0, d) / reach; y -= at.kerb * t * t * (3 - 2 * t); }
  if (!w.decks?.length) return y;
  // past its end, where a long vehicle's front wheels are before its middle is, a road is the deck alone: the ground there is the river or the hill
  for (const e of w.decks) { const reach = Math.min(e.reach, w.decks.length > 1 ? L / 2 : L), d = e.at ? e.at - along : along; if (d >= reach) continue; const t = 1 - Math.max(0, d) / reach; y += (e.h + e.slope * d - y) * t * t * (3 - 2 * t); }
  return y;
}
