// One square kilometre of Norway, ready to be built: what the maps know (./facts.ts) and the heights become houses, roads, trees, water and
// the one ground that everything stands on. The same code for every place; what a place is like follows from its class (./character.ts).
import { halfOf, lay, RAILS, runOut, STRIP } from "./beds.ts"; import type { Course } from "./course.ts"; import { region, type Cls } from "./character.ts"; import { heightOn as bedHeight, SHORE, type Bed, type House, type P, type Place, type Road } from "./data.ts"; import { ACROSS, CELL, SIDE, townAt, type Facts, type Line } from "./facts.ts"; import { regionOf as landOf } from "./house-types.ts"; import { growth, type Home } from "./growth.ts"; import { house, type Built } from "./house.ts"; import { at, far, fill, frameOf, HALF, inn, runs, S, sheet, stroke, toLine, type Frame } from "./region.ts"; import { pillars } from "./pillars.ts"; import { seat } from "./seats.ts"; import { shores, walls } from "./shore.ts"; import { deckAt, WIDE, type Rise } from "./street.ts"; import { sea, water } from "./water.ts";
import { heightOn as wayHeight, isDrive, wayKey, wayOf, type DeckEnd } from "./ways.ts"; import { REGION } from "./rules.ts"; import { housed, tubes as tubesOf, zone } from "./tunnel.ts"; import type { RoadFact } from "./facts.ts"; import { quays } from "./quay.ts"; import { lonLat, mercator } from "../../packages/ground/frame.ts"; import type { Area, Height } from "../../packages/ground/heights.ts"; import { laps, now, span } from "./trace.ts";
/** Heights for a piece of the country, at the finest level the builder reads. */
export type Survey = (area: Area) => Promise<Height>;
/** A bridge or pier: its line run on until it meets the banks, and how high each end lies. */
export interface Deck { line: P[]; kind: string; width: number; y0: number; y1: number; /** Over a line that is told (./course.ts). */ rise?: Rise; /** Metres along it where it stands on pillars (./pillars.ts). */ pillars?: number[] }
export interface Made { place: Place; bed: Bed["steps"]; /** For each road stretch (./ways.ts wayKey) that leads on from a road deck's end: where, and how it slides onto the road. */ onto: Map<string, DeckEnd[]> }
/** m, how deep the sea is dug in where a special place says so. */ const PIT = -3;
const WALK: Record<string, number> = { footway: 1.05, cycleway: 1.4, pedestrian: 2.2, path: .7, track: 1.2, rail: 1.9 };
export async function make(facts: Facts, survey: Survey, /** A line that is told lies on ground of its own (./course.ts). */ course?: Course): Promise<Made> {
  const f = frameOf(facts.i, facts.j), E0 = facts.i * SIDE, N0 = facts.j * SIDE, to = (l: Line): P[] => { const o: P[] = []; for (let k = 0; k < l.length; k += 2) o.push([l[k]! / 100 - SIDE / 2, SIDE / 2 - l[k + 1]! / 100]); return o; };
  const cls = (p: P): Cls => { const i = Math.floor((p[0] + HALF) / CELL), j = Math.floor((HALF - p[1]) / CELL); return i < 0 || j < 0 || i >= ACROSS || j >= ACROSS ? "none" : facts.classes[j * ACROSS + i]!; };
  // the heights: the square with its 100 m, and as much more as a house on its edge reaches out
  let w = -100, s = -100, e = SIDE + 100, n = SIDE + 100; for (const h of facts.houses) for (let k = 0; k < h.ring.length; k += 2) { w = Math.min(w, h.ring[k]! / 100); e = Math.max(e, h.ring[k]! / 100); s = Math.min(s, h.ring[k + 1]! / 100); n = Math.max(n, h.ring[k + 1]! / 100); }
  const LP = laps(), LT = now();
  const height = await survey([E0 + w - 4, N0 + s - 4, E0 + e + 4, N0 + n + 4]), raw = new Float32Array(S * S); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) raw[j * S + i] = height(E0 - 100 + i + .5, N0 + SIDE + 100 - j - .5); const ground = (x: number, z: number) => raw[at(x, z)]!;
  LP?.lap("survey");
  const tubes: { road: Road; r: RoadFact; at: number }[] = [], tube = (r: RoadFact, at: number, road: Road) => { if (r.tunnel && r.heights) tubes.push({ road, r, at }); return road; }, roads: Road[] = facts.roads.flatMap((r) => trim(to(r.line), r.from / 100).map(({ line, from, at: first }): Road => tube(r, first, { line, kind: r.kind, id: r.id, from, long: r.long / 100, service: r.service || undefined, surface: r.surface || undefined, width: r.width || undefined, lanes: r.lanes || undefined, speed: r.speed || undefined, oneway: r.oneway || undefined, round: r.round || undefined, lit: r.lit || undefined, layer: r.layer || undefined, bridge: r.bridge ? 1 : undefined, tunnel: r.tunnel ? 1 : undefined })));
  LP?.lap("roads-in");
  const areas: Place["areas"] = facts.areas.map((a) => ({ kind: a.kind, broad: a.broad, large: a.large, key: a.key, turn: a.turn / 256 * Math.PI, rings: a.rings.map(to), side: a.side && to(a.side) as [P, P], ...(a.told && a.told !== "water" ? { quay: true as const } : {}) })), here = landOf(townAt(facts, SIDE / 2, SIDE / 2)), houses = facts.houses.map((h) => house(h, facts.i, facts.j, f, cls, height, { town: (e, n) => townAt(facts, e - E0, n - N0), here })).filter((h): h is Built => !!h);
  LP?.lap("roads+houses");
  // sheets of a metre: water, walls, roads, what covers the land
  const wet = sheet(), wall = sheet(), road = sheet(), cover = sheet(), shut = sheet(); for (const a of areas) if (a.kind === "water" || a.kind === "basin") fill(a.rings, (c) => { wet[c] = 1; }); const { deck: quay, dug, walls: copings } = quays(facts.areas.map(({ told, rings }) => ({ told, rings: told ? rings.map(to) : [] })), raw, wet), still = wet.slice(), low = sea(raw); for (let c = 0; c < S * S; c++) if (low[c]) wet[c] = 1;   // still: what no road moves beyond its own ground, the map's water here and the hill over a tunnel below
  for (const h of houses) { fill([h.ring], (c) => { wall[c] = 1; }); stroke([...h.ring, h.ring[0]!], 1.3, (c) => { wall[c] = 1; }); } const open = roads.filter((r) => !r.bridge && !r.tunnel), half = halfOf; for (const r of open) if (half(r)) stroke(r.line, half(r) + .4, (c) => { road[c] = 1; });
  const COVER: Record<string, number> = { forest: 1, wood: 1, farmland: 2, meadow: 2, heath: 3, bare_rock: 3, glacier: 3, quarry: 3, wetland: 4 }; for (const a of areas) { const k = COVER[a.kind]; if (k && (a.broad || k < 4)) fill(a.rings, (c) => { cover[c] = k; }); } for (let c = 0; c < S * S; c++) shut[c] = wet[c] || wall[c] || road[c] ? 1 : 0; for (const a of areas) if (a.kind === "parking") fill(a.rings, (c) => { shut[c] = 1; }); const houseNear = far(wall), roadNear = far(road);
  LP?.lap("sheets");
  // the roads' own ground, from the survey alone; water leaves it alone
  const { own, high } = lay(facts.roads, raw), rails = lay(facts.roads, raw, RAILS); for (let c = 0; c < S * S; c++) if (rails.own[c] && !own[c]) { own[c] = 1; high[c] = rails.high[c]!; } course?.lay(facts, own, high); for (const c of dug) { raw[c] = PIT; own[c] = 0; } const bed = raw.slice(), surface = water(raw, wet, own, bed);
  LP?.lap("lay+water");
  const corner = new Map<number, { lat: number; region: string }>(), where = (p: P) => { const i = Math.floor((p[0] + f.e) / SIDE), j = Math.floor((f.n - p[1]) / SIDE), k = j * 10000 + i; let v = corner.get(k); if (!v) { const [lon, lat] = lonLat(...mercator(i * SIDE, j * SIDE)); corner.set(k, v = { lat, region: region(lat, lon) }); } return v; };
  // small houses and the street each one fronts on
  const homes: Home[] = houses.filter((h) => h.size < 250 && /^(house|farmhouse|cabin)$/.test(h.rule)).map((h) => ({ mid: h.mid2, cls: h.cls, kind: h.rule })), ordinary = open.filter((r) => WIDE[r.kind] && r.kind !== "service"); for (const h of homes) { let best = 26; for (const r of ordinary) for (let i = 1; i < r.line.length; i++) { const a = r.line[i - 1]!, b = r.line[i]!; if (Math.min(a[0], b[0]) > h.mid[0] + best || Math.max(a[0], b[0]) < h.mid[0] - best || Math.min(a[1], b[1]) > h.mid[1] + best || Math.max(a[1], b[1]) < h.mid[1] - best) continue; const q = toLine(h.mid, a, b), l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (q.d < best && l) { best = q.d; h.front = { p: q.q, t: [(b[0] - a[0]) / l, (b[1] - a[1]) / l], half: half(r) }; } } }
  const named = new Set(["residential", "tertiary", "secondary", "primary", "living_street", "unclassified", "pedestrian"]), streets = runs(open.filter((r) => named.has(r.kind)) as (Road & { id: number; from: number; long: number })[]).map((run) => ({ run, half: half(run.road) || 2.5 }));
  LP?.lap("homes+streets");
  const grown = growth({ f, cls, lat: (p) => where(p).lat, ground, forest: facts.forest, cover, wet, shut, houseNear, roadNear }, homes, streets, facts.things.filter((t) => t.kind === "tree").map((t) => to(t.at)[0]!));
  LP?.lap("plants");
  for (const l of facts.lines) if (l.kind === "hedge") { const p = to(l.line); for (let i = 1; i < p.length; i++) { const a = p[i - 1]!, b = p[i]!, m = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / .9)); for (let k = 0; k < m; k++) { const q: P = [a[0] + (b[0] - a[0]) * (k + .5) / m, a[1] + (b[1] - a[1]) * (k + .5) / m]; if (inn(q, 3) && !shut[at(...q)]) grown.low.push([+q[0].toFixed(2), +q[1].toFixed(2), 1.3, 5]); } } }
  const coast = { f, cls, bed, ground, wet, quay, houseNear, roadNear }, shore = shores(coast, houses, facts.decks.filter((d) => d.kind === "pier").map((d) => to(d.line))), lines = [...facts.lines.map((l) => ({ line: to(l.line), kind: l.kind as string, ...(l.told ? { told: l.told } : {}) })), ...shore.lines, ...walls(coast, areas.filter((a) => a.kind === "farmland" || a.kind === "meadow"), (p) => where(p).region === "west")];
  LP?.lap("shore");
  const decks = await Promise.all([...joined(facts.decks.map((d) => ({ line: to(d.line), kind: d.kind as string, width: d.width }))), ...shore.piers.map((p) => ({ ...p, kind: "pier" }))].filter((d) => WIDE[d.kind] || WALK[d.kind] || d.kind === "pier").map((d) => deck(d, f, survey)));
  // no pillar of a bridge stands on a track under it: neither the map's, nor one that is told
  const crossed = facts.roads.filter((r) => r.kind === "rail" && !r.bridge && !r.tunnel).map((r) => to(r.line)), track = (p: P) => { const told = course?.near(p[0] + f.e, f.n - p[1], 5); let d = told && !course!.carried(told.track.id, told.m) ? told.off : Infinity; for (const l of crossed) for (let k = 1; k < l.length; k++) d = Math.min(d, toLine(p, l[k - 1]!, l[k]!).d); return d; };
  // a bridge over a told track leaves room for what runs there: the map says that it crosses, the ground at its ends not always how high
  if (course) for (const d of decks) if (d.kind !== "pier") Object.assign(d, course.over(d, d.line.map((p) => [p[0] + f.e, f.n - p[1]])));
  for (const d of decks) if (d.kind !== "pier") d.pillars = pillars(d.line, d.width / 2, track);
  LP?.lap("decks");
  // the roads are laid, never under the sea's edge; their ends are brought to bridges and tunnels, and what they moved runs out into the land; houses come after and leave the roads' own ground alone
  const land = bed.slice(); for (let c = 0; c < S * S; c++) if (own[c]) bed[c] = Math.max(SHORE, high[c]!); for (const r of roads) if (r.tunnel && (half(r) || course && r.kind === "rail")) stroke(r.line, (half(r) || 2.5) + 2, (c) => { still[c] = 1; });
  const mouths = mouthsOf(facts.roads, to), { onto, reach } = deckEnds(decks, mouths, facts.roads, to, bed); meet(decks, mouths, bed, own, open, reach); runOut(own, land, bed, still); seat(houses, bed, S, own); let hi = -1e9, lo = 1e9; for (const v of bed) { hi = Math.max(hi, v); lo = Math.min(lo, v); } const mid = hi < 640 && lo > -640 ? 0 : Math.round((hi + lo) / 2), tall = hi - mid > 655 || lo - mid < -655, base = tall ? 0 : mid, steps = tall ? new Int32Array(S * S) : new Int16Array(S * S); for (let c = 0; c < S * S; c++) steps[c] = Math.round(bed[c]! * 50) - base * 50;   // steps of 2 cm, the same steps in every square: one that spans more than 16 bits of them (1,310 m, as in Romsdal) has them in 32
  LP?.lap("roads");
  // a tunnel's floor under each point, by the page's one height function on this ground: the same in every square that reads the mouth
  const on = { steps, base }, under = { ground: (e: number, n: number) => { const x = e - E0 - SIDE / 2, z = N0 + SIDE / 2 - n; return Math.abs(x) <= HALF && Math.abs(z) <= HALF ? bedHeight(on, x, z) : undefined; }, deck: () => undefined, kerb: REGION.kerb.high };
  for (const { road, r, at: first } of tubes) { const w = wayOf(r, facts.i, facts.j), n = r.line.length / 2; let s = 0; road.heights = []; for (let k = 0; k < first + road.line.length; k++) { if (k) s += Math.hypot(r.line[k * 2]! - r.line[k * 2 - 2]!, r.line[k * 2 + 1]! - r.line[k * 2 - 1]!) / 100; if (k >= first) road.heights.push(wayHeight(w, s, undefined, under) ?? NaN); } road.mouth = [!!(r.mouths! & 1) && first === 0, !!(r.mouths! & 2) && first + road.line.length === n]; }
  const drawn = tubesOf(roads), tracks = drawn.filter((t) => !t.road), clear = <T extends number[]>(l: T[]) => drawn.length ? l.filter((q) => !zone(drawn, q[0]!, q[1]!, bedHeight(on, q[0]!, q[1]!))) : l;   // nothing grows inside a tube, and no house stands in a told track's
  const N = 30, rev: Cls[] = Array.from({ length: N * N }, (_, k) => cls([(k % N) * 100 - 1450, Math.floor(k / N) * 100 - 1450]));
  if (LP) { LP.lap("tunnels"); span("make", LT, facts.i + "/" + facts.j, undefined, LP.r); }
  return { bed: steps, onto, place: { base, frame: f, region: where([0, 0]).region, land: here, cls: { N, rev }, houses: (tracks.length ? houses.filter((h) => !housed(tracks, h.ring, h.ground - 1, h.ground + h.ridge)) : houses) as House[], roads, areas, lines, things: facts.things.filter((t) => t.kind !== "tree").map((t) => ({ p: to(t.at)[0]!, kind: t.kind })), trees: clear(grown.trees), low: clear(grown.low), decks: [...decks, ...copings], water: surface, count: grown.count } };
}
/** Where a road stretch leads on from a road deck's end (its first or last point within a metre of the end): the deck's height and climb there,
 * and over how far the wheels slide from it onto the road as drawn (./ways.ts heightOn): 25 m for each metre of the largest gap between the
 * deck's line (its end height, going on at its climb) and the road as drawn over the first `REGION.ease` m, 6 m at least, `REGION.ease` at most. A road that falls
 * away down a bank just past a deck's end is so eased into from further off, not followed down. Every road at one end slides over the longest
 * of their reaches, and `meet` eases the ground over the same, so that the wheels and the ground agree. `bed` before `meet`. */
function deckEnds(decks: Deck[], mouths: Mouth[], roads: RoadFact[], to: (l: Line) => P[], bed: Float32Array): { onto: Map<string, DeckEnd[]>; reach: Map<P, number> } {
  const onto = new Map<string, DeckEnd[]>(), reach = new Map<P, number>(), ends: { E: P; h: number; slope: number }[] = [], long = (l: P[]) => { let L = 0; for (let k = 1; k < l.length; k++) L += Math.hypot(l[k]![0] - l[k - 1]![0], l[k]![1] - l[k - 1]![1]); return L; };
  for (const d of decks) { if (!WIDE[d.kind] || d.line.length < 2) continue; const L = long(d.line); for (const end of [0, 1]) { const h = deckAt(d, end ? L : 0, L), inn_ = deckAt(d, end ? Math.max(0, L - .5) : Math.min(L, .5), L); ends.push({ E: end ? d.line.at(-1)! : d.line[0]!, h, slope: (h - inn_) / Math.min(.5, L || .5) }); } }
  for (const m of mouths) ends.push({ E: m.E, h: m.h, slope: m.slope });
  if (!ends.length) return { onto, reach };
  const point = (l: P[], s: number): P => { for (let k = 1; k < l.length; k++) { const a = l[k - 1]!, b = l[k]!, n = Math.hypot(b[0] - a[0], b[1] - a[1]); if (s <= n || k === l.length - 1) { const t = n ? Math.max(0, Math.min(1, s / n)) : 0; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; } s -= n; } return l[0]!; };
  const found: { r: RoadFact; e: (typeof ends)[number]; along: number }[] = [];
  for (const r of roads) { if (r.bridge || r.tunnel || !WIDE[r.kind]) continue; const line = to(r.line), L = long(line), lift = isDrive(r.kind, r.service) ? 0 : REGION.kerb.high;
    for (const [along, p] of [[0, line[0]!], [L, line.at(-1)!]] as const) { const e = ends.find((q) => Math.hypot(q.E[0] - p[0], q.E[1] - p[1]) < 1); if (!e || !inn(p)) continue;
      let gap = 0; for (let d = 0; d <= Math.min(REGION.ease, L); d++) { const q = point(line, along ? L - d : d); if (!inn(q)) break; gap = Math.max(gap, Math.abs(e.h + e.slope * d - (bed[at(...q)]! - lift))); }
      reach.set(e.E, Math.max(reach.get(e.E) ?? 6, Math.min(REGION.ease, gap * 25))); found.push({ r, e, along }); } }
  for (const { r, e, along } of found) { const k = wayKey(r), list = onto.get(k) ?? onto.set(k, []).get(k)!; list.push({ at: along, h: e.h, slope: e.slope, reach: reach.get(e.E)! }); }
  return { onto, reach };
}
/** Pieces of one bridge drawn end to end as several ways are laid as one deck: where exactly two pieces of the same kind meet at an end, they
 * are joined, the wider width kept. A joint is no bank: a piece run on there stood as a stub of up to 24 m over the water (N10, job 6962). */
export function joined<T extends { line: P[]; kind: string; width: number }>(list: T[]): T[] {
  const out = list.map((d) => ({ ...d, line: [...d.line] })), key = (p: P) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
  for (let again = true; again;) { again = false; const ends = new Map<string, number[]>();
    out.forEach((d, i) => { if (d.kind === "pier" || d.line.length < 2) return; for (const p of [d.line[0]!, d.line.at(-1)!]) { const k = d.kind + " " + key(p); (ends.get(k) ?? ends.set(k, []).get(k)!).push(i); } });
    for (const l of ends.values()) { if (l.length !== 2 || l[0] === l[1]) continue; const one = out[l[0]!]!, two = out[l[1]!]!; let A = one.line, B = two.line;
      if (key(A[0]!) === key(B[0]!)) A = [...A].reverse(); else if (key(A[0]!) === key(B.at(-1)!)) [A, B] = [B, A]; else if (key(A.at(-1)!) === key(B.at(-1)!)) B = [...B].reverse();
      one.line = [...A, ...B.slice(1)]; one.width = Math.max(one.width, two.width); two.line = []; again = true; break; } }
  return out.filter((d) => d.line.length >= 2);
}
/** Where a road runs onto a bridge, its ground is brought to the deck's end, so that nothing steps where the two meet. The road that leads onto
 * the bridge (one whose end lies on the bridge's end; else the deck's own line run on) takes the deck's height at its end, a kerb higher where
 * the road is drawn a kerb lower than its ground (./ways.ts, `low`), and from there the ground under it and a metre beside it eases to where it
 * lay, by distance from the deck's end: over 25 m for each metre between them (6 m at least, `REGION.ease` at most). Under the deck's last two metres the
 * ground follows the deck itself (a kerb higher likewise), because a height read just past the end mixes cells up to one and a half metres
 * back (a road at a slant): ground left low there made a dip, ground left flat a step, of up to 19 cm (N10, jobs 6956 and 6962). Where the
 * ends of two decks reach the same ground (a carriageway each way), each place follows the nearer end. Only the leading road's own ground moves:
 * a place nearer to the surface of any other road than to that of a road that leads on stays (a road passing the end beside the ramp keeps
 * its level, with a bank between the two; where roads meet, ground on both surfaces counts as the leading road's). Ground further under the
 * deck is left. Every square works out the same decks and roads from the same heights, so the ground stays the same on both sides of a line
 * between squares. */
export function meet(decks: Deck[], mouths: Mouth[], bed: Float32Array, road: Uint8Array, roads: Road[], reach: Map<P, number>) {
  const off = (p: P, l: P[]) => { let best = Infinity; for (let k = 1; k < l.length; k++) { const a = l[k - 1]!, b = l[k]!, dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))); best = Math.min(best, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz)); } return best; };
  const was = bed.slice(), nearest = new Float32Array(S * S).fill(Infinity);
  // every end a road leads on from: a deck's (under it, back towards the deck, the ground follows the deck) and a tunnel's mouth (back
  // towards the tube the ground is the hill over it, and stays)
  const ends: { E: P; u: P; h: number; width: number; under?: (back: number) => number }[] = [...mouths.map((m) => ({ E: m.E, u: m.u, h: m.h, width: m.width }))];
  for (const d of decks) { if (!WIDE[d.kind] || d.line.length < 4) continue; let L = 0; for (let k = 1; k < d.line.length; k++) L += Math.hypot(d.line[k]![0] - d.line[k - 1]![0], d.line[k]![1] - d.line[k - 1]![1]);
    for (const end of [0, 1]) { const E = end ? d.line.at(-1)! : d.line[0]!, A = end ? d.line.at(-2)! : d.line[1]!, l = Math.hypot(E[0] - A[0], E[1] - A[1]) || 1; ends.push({ E, u: [(E[0] - A[0]) / l, (E[1] - A[1]) / l], h: deckAt(d, end ? L : 0, L), width: d.width, under: (back) => deckAt(d, end ? L - back : back, L) }); } }
  for (const { E, u, h, width, under } of ends) {
    const on = (q: P) => Math.hypot(q[0] - E[0], q[1] - E[1]) < 1, by = roads.filter((r) => WIDE[r.kind] && (on(r.line[0]!) || on(r.line.at(-1)!))), lift = !by.length || by.some((r) => !isDrive(r.kind, r.service)) ? REGION.kerb.high : 0, T = h + lift, side = Math.max(width / 2, ...by.map(halfOf)) + STRIP, D = reach.get(E) ?? Math.max(6, Math.min(REGION.ease, Math.abs(T - was[at(...E)]!) * 25)), R = D + side;
    if (Math.abs(E[0]) > HALF + R || Math.abs(E[1]) > HALF + R) continue;
    const ways = by.length ? by.map((r) => r.line) : [[E, [E[0] + u[0] * R, E[1] + u[1] * R] as P]], halves = by.length ? by.map(halfOf) : [width / 2];
    const others = roads.filter((r) => !by.includes(r) && halfOf(r) && off(E, r.line) <= R + halfOf(r)), from = (p: P, l: P[], half: number) => Math.max(0, off(p, l) - half);   // how far from a road's surface
    for (let j = Math.max(0, Math.floor(E[1] - R + HALF)); j < Math.min(S, Math.ceil(E[1] + R + HALF)); j++) for (let i = Math.max(0, Math.floor(E[0] - R + HALF)); i < Math.min(S, Math.ceil(E[0] + R + HALF)); i++) {
      const c = j * S + i, p: P = [i - HALF + .5, j - HALF + .5], x = p[0] - E[0], z = p[1] - E[1], r = Math.hypot(x, z), back = -(x * u[0] + z * u[1]); if (!road[c] || r > D || back > 2 || r >= nearest[c]! || !ways.some((w) => off(p, w) <= side)) continue;
      const lead = Math.min(...ways.map((w, k) => from(p, w, halves[k]!))); if (others.some((o) => from(p, o.line, halfOf(o)) < lead)) continue;
      if (back > 0) { if (!under) continue; nearest[c] = r; bed[c] = under(back) + lift; continue; }
      nearest[c] = r; const t = r <= 1 ? 1 : 1 - (r - 1) / (D - 1), w = t * t * (3 - 2 * t); bed[c] = was[c]! + (T - was[c]!) * w; } }
}
/** A tunnel's mouth as the road outside meets it: where (its end point), which way is out, the floor's height there and its climb going on out,
 *  and the road's width. The road leading on from it is laid as from a deck's end (deckEnds, meet): one rule for both (coordinator, 18
 *  December). Only a tunnel that is open (a height under every point) has mouths. */
export interface Mouth { E: P; u: P; h: number; slope: number; width: number }
function mouthsOf(roads: RoadFact[], to: (l: Line) => P[]): Mouth[] {
  const out: Mouth[] = [];
  for (const r of roads) { if (!r.tunnel || !r.mouths || !WIDE[r.kind] || !r.heights?.length || r.heights.some((h) => h === undefined)) continue; const l = to(r.line), n = l.length; if (n < 2) continue;
    for (const end of [0, 1]) { if (!(r.mouths & (1 << end))) continue; const m = end ? n - 1 : 0, q = end ? n - 2 : 1, E = l[m]!, A = l[q]!, d = Math.hypot(E[0] - A[0], E[1] - A[1]) || 1, hm = r.heights[m]! / 100;
      out.push({ E, u: [(E[0] - A[0]) / d, (E[1] - A[1]) / d], h: hm, slope: (hm - r.heights[q]! / 100) / d, width: r.width || WIDE[r.kind]! }); } }
  return out;
}
/** The parts of a road that come near the square, each with where on its way it begins: a road may run on for many kilometres. */
function trim(line: P[], from: number): { line: P[]; from: number; at: number }[] { const out: { line: P[]; from: number; at: number }[] = [], R = HALF + 40; let run = from, last: { line: P[]; from: number; at: number } | undefined; for (let i = 1; i < line.length; i++) { const a = line[i - 1]!, b = line[i]!; if (Math.max(a[0], b[0]) > -R && Math.min(a[0], b[0]) < R && Math.max(a[1], b[1]) > -R && Math.min(a[1], b[1]) < R) { if (!last) out.push(last = { line: [a], from: run, at: i - 1 }); last.line.push(b); } else last = undefined; run += Math.hypot(b[0] - a[0], b[1] - a[1]); } return out; }
/** How a bridge lies: its ends where the map ends it, each at the height of its bank there. It is not run on onto the bank: a road that leads on
 * slides onto the deck's end instead (./ways.ts heightOn, N10). The banks may lie in another square; they are read there. */
async function deck(r: { line: P[]; kind: string; width: number }, f: Frame, survey: Survey): Promise<Deck> {
  const wide = WIDE[r.kind], kind = r.kind, a = r.line[0]!, b = r.line.at(-1)!; if (kind === "pier") return { line: r.line, kind, width: r.width || 2.4, y0: .7, y1: .7 };
  const read = async (p: P) => { const h = await survey([p[0] + f.e - 32, f.n - p[1] - 32, p[0] + f.e + 32, f.n - p[1] + 32]); return (x: number, z: number) => h(Math.max(p[0] - 32, Math.min(p[0] + 32, x)) + f.e, f.n - Math.max(p[1] - 32, Math.min(p[1] + 32, z))); }, [ga, gb] = await Promise.all([read(a), read(b)]) as [typeof Math.atan2, typeof Math.atan2];
  const bank = (g: typeof ga, p: P) => Math.max(...[[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].map(([x, z]) => g(p[0] + x!, p[1] + z!))); let y0 = bank(ga, a), y1 = bank(gb, b); if (y0 < 1.4) y0 = Math.max(y1, 2); if (y1 < 1.4) y1 = y0;
  return { line: r.line, kind, width: wide ? wide + .8 : 2 * WALK[kind]! + (kind === "rail" ? 1 : .5), y0, y1 };
}
