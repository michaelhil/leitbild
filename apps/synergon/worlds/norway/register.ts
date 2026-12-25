// The special places of the country (./places/register.json): each has a name, an outline, how far off it is shown, what the generator leaves out on its ground, the
// buildings it changes, and up to three files of standing parts. Who reads what: a builder the ground and the buildings (./builder.ts), the page the parts (./standing.ts).
// Nothing here or there knows a place by its name: a place is its entry and its files.
import { national } from "../../packages/ground/frame.ts"; import { ENDS_A, ENDS_B, HALO, SIDE, type AreaFact, type BUILDINGS, type Facts, type HouseFact, type RoadFact } from "./facts.ts";
import register from "./places/register.json";

type LonLat = readonly [lon: number, lat: number];
/** What stands or floats is seen from so many times its largest measure (./standing.ts, ./floating.ts). */ export const SEEN = 150;
/** What of a place is shown: always `base`; `afloat` (what lies at its quay) and `incident` (an exercise's state) only where they are asked for. */
export const SETS = ["base", "afloat", "incident"] as const; export type SetName = typeof SETS[number];
/** One building of the map, told by a point inside its outline: gone, or with another height (m to its top), roof, kind or colour of its walls. */
export interface Change { at: LonLat; gone?: true; height?: number; roof?: Exclude<HouseFact["roof"], "" | "other">; kind?: typeof BUILDINGS[number]; colour?: string }
/** Ground that differs: a `quay` is a paved deck, `up` m above the sea (NN2000), or from so many at its ring's first corner evenly to so many at its second, with a wall along its ring wherever water lies against it; `water` is the sea, with neither ground nor road, as in the pit under a ferry berth's bridge. */
export type Patch = { is: "quay"; ring: readonly LonLat[]; up: number | readonly [number, number] } | { is: "water"; ring: readonly LonLat[] };
export interface Entry {
  name: string; /** A ring, not closed. */ outline: readonly LonLat[]; /** m from the outline's box within which the place is shown. */ reach: number;
  /** What the generator leaves out inside the outline. */ clears: readonly ("growth")[]; houses: readonly Change[]; ground?: readonly Patch[]; /** Piers of the map that are not there, each by a point on it; no small boat lies at them either. */ piers?: readonly LonLat[];
  /** Walls of the map that are of steel sheets, each told by a point on it: how high it stands above the ground beside it, m, and its colour. The map's squares say only that a wall is there. */ walls?: readonly { at: LonLat; height: number; colour: string }[];
  /** Its files in ./places. */ sets: Readonly<Partial<Record<SetName, string>>>; /** Components its files name that the library does not have yet: for the check alone (./places.test.ts). */ awaits?: readonly string[];
  /** Of a place that people work in together (./works.ts, packages/place): its base is drawn as the program that runs it says, not as it stands in the file. */ works?: Worked;
}
/** A spot in a place's own metres, and which way one looks there, rad from north to the east. */
export interface Spotted { at: readonly [number, number]; turn: number }
export interface Worked {
  /** Its files in ./places: its loose ground and walls, and its hard floor. */ ground: string; heights: string; /** And the plant that stands in it (./plant.ts), where there is one. */ plant?: string; /** One word for such a place, in what the page says of it. */ called: string; /** Its other names, the town it belongs to, and what is said of it near it. */ others: readonly string[]; town: string; note: string;
  /** Where one arrives, with everything in sight; and by car, on the public road. */ arrives: Spotted; gate: Spotted; /** The look from the air: how far it is tilted, rad, and m over the ground. */ above: Spotted & { tilt: number; high: number };
  /** The machines one can sit in, by their names in its file, and what the page's button says. */ machines: Readonly<Record<string, string>>;
}
export type Register = Readonly<Record<string, Entry>>;
export const PLACES = (register as unknown as { places: Register }).places;

/** Which sets are shown beside `base`, each as "<place>/<set>". The page says it, from its address or as the page round it tells (./page.ts, ./framed.ts); the parts are read by it (./standing.ts). */
let shown: ReadonlySet<string> = new Set();
export const show = (sets: Iterable<string>) => { shown = new Set(sets); }, shows = (place: string, set: SetName) => set === "base" || shown.has(`${place}/${set}`);
/** The sets a list names: "incident" is that of every place that has one, "<place>/incident" of that place alone. What no place has is left out, and said. */
export function named(list: readonly string[], places: Register = PLACES, unknown = (word: string) => console.warn(`No place has a set "${word}".`)): string[] {
  return list.flatMap((word) => { const [set, place] = word.split("/").reverse(), all = Object.entries(places).filter(([id, p]) => (place === undefined || id === place) && set !== "base" && Object.hasOwn(p.sets, set!)).map(([id]) => `${id}/${set}`); if (!all.length) unknown(word); return all; });
}
/** The sets another page tells: { type: "places", sets: ["<place>/<set>", …] }; nothing where it is another word. */
export function setsIn(data: unknown): string[] | undefined { const d = data as { type?: unknown; sets?: unknown } | null; return typeof d === "object" && d?.type === "places" && Array.isArray(d.sets) && d.sets.every((s) => typeof s === "string") ? d.sets : undefined; }

/** Whether a point lies in a ring, x and y in turn. */
export function holds(ring: ArrayLike<number>, x: number, y: number) { let is = false; for (let k = 0, q = ring.length - 2; k < ring.length; q = k, k += 2) { const ax = ring[k]!, ay = ring[k + 1]!, bx = ring[q]!, by = ring[q + 1]!; if (ay > y !== by > y && x < ax + (y - ay) / (by - ay) * (bx - ax)) is = !is; } return is; }
/** A ring on the national grid with its box: west, south, east, north. */
export function edge(outline: readonly LonLat[]) { const at = outline.map((p) => national(...p)), xs = at.map((p) => p[0]), ys = at.map((p) => p[1]); return { ring: at.flat(), box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const }; }
/** Whether nothing grows at a point of the national grid; nothing where every place leaves the growth as it is. */
export function cleared(places: Register = PLACES) {
  const all = Object.values(places).filter((p) => p.clears.includes("growth")).map((p) => edge(p.outline)); return all.length ? (e: number, n: number) => all.some(({ ring, box: [w, s, x, y] }) => e >= w && e <= x && n >= s && n <= y && holds(ring, e, n)) : undefined;
}
/** m from a place's outline: a road that ends no farther off ends at that place. */ const GATE = 30;
/** Whether a point of the national grid lies in a place or at its edge, as its gate does; nothing where there is no place. */
export function atPlace(places: Register = PLACES) {
  const all = Object.values(places).map((p) => edge(p.outline)); if (!all.length) return undefined;
  const by = (ring: readonly number[], e: number, n: number) => { for (let k = 0, q = ring.length - 2; k < ring.length; q = k, k += 2) { const x = ring[q]!, y = ring[q + 1]!, dx = ring[k]! - x, dy = ring[k + 1]! - y, u = Math.max(0, Math.min(1, ((e - x) * dx + (n - y) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(x + dx * u - e, y + dy * u - n) <= GATE) return true; } return false; };
  return (e: number, n: number) => all.some(({ ring, box: [w, s, x, y] }) => e >= w - GATE && e <= x + GATE && n >= s - GATE && n <= y + GATE && (holds(ring, e, n) || by(ring, e, n)));
}
/** Whether the boxes of two lines meet, each x and y in turn. */
function meets(a: ArrayLike<number>, b: ArrayLike<number>) { for (const k of [0, 1]) { let lo = Infinity, hi = -Infinity, low = Infinity, high = -Infinity; for (let i = k; i < a.length; i += 2) { lo = Math.min(lo, a[i]!); hi = Math.max(hi, a[i]!); } for (let i = k; i < b.length; i += 2) { low = Math.min(low, b[i]!); high = Math.max(high, b[i]!); } if (hi < low || lo > high) return false; } return true; }
/** What is left of a road where the sea is dug out: its stretches outside the rings, each still at its place on the whole way. A road on a bridge or in a tunnel stays. */
function cut(r: RoadFact, pits: readonly ArrayLike<number>[]): RoadFact[] {
  const l = r.line, out: RoadFact[] = [], within = (x: number, y: number) => pits.some((p) => holds(p, x, y)); if (r.bridge || r.tunnel || !pits.some((p) => meets(l, p))) return [r]; let run: number[] = [], from = r.from, gone = 0, any = false;
  const close = (whole: boolean) => { if (run.length >= 4) out.push({ ...r, from, line: run, street: (r.street ?? 0) | (from > r.from ? ENDS_A : 0) | (whole ? 0 : ENDS_B) }); run = []; };
  for (let k = 0; k + 3 < l.length; k += 2) {
    const [ax, ay, bx, by] = [l[k]!, l[k + 1]!, l[k + 2]!, l[k + 3]!], long = Math.hypot(bx - ax, by - ay), at = [0, 1]; for (const p of pits) for (let i = 0, q = p.length - 2; i < p.length; q = i, i += 2) { const cx = p[q]!, cy = p[q + 1]!, ex = p[i]! - cx, ey = p[i + 1]! - cy, d = (bx - ax) * ey - (by - ay) * ex; if (!d) continue; const u = ((cx - ax) * ey - (cy - ay) * ex) / d, v = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d; if (u > 0 && u < 1 && v >= 0 && v <= 1) at.push(u); }
    at.sort((a, b) => a - b); for (let i = 1; i < at.length; i++) { const [u, v] = [at[i - 1]!, at[i]!], m = (u + v) / 2, p = (t: number) => [Math.round(ax + (bx - ax) * t), Math.round(ay + (by - ay) * t)]; if (within(ax + (bx - ax) * m, ay + (by - ay) * m)) { any = true; close(false); continue; } if (!run.length) { from = r.from + Math.round(gone + long * u); run.push(...p(u)); } run.push(...p(v)); }
    gone += long;
  }
  close(true); return any ? out : [r];
}
/** Whether a point lies within `reach` of a line of the map, x and y in turn, all in cm. */
function beside(l: ArrayLike<number>, x: number, y: number, reach: number) { for (let k = 2; k < l.length; k += 2) { const ax = l[k - 2]!, ay = l[k - 1]!, dx = l[k]! - ax, dy = l[k + 1]! - ay, u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(ax + dx * u - x, ay + dy * u - y) <= reach) return true; } return false; }
/** cm: how far beside a line of the map a point on it may be told. */ const AIM = 300;
/** The facts of a square with the buildings and the ground its places change. `missed`: told of a change in this square whose point lies in no building of the map, or on no pier or wall of it. */
export function changer(places: Register = PLACES, missed = (place: string, at: LonLat, what: "building" | "pier" | "wall") => console.warn(`${place}: no ${what} of the map stands at ${at.join(", ")}.`)) {
  const all = Object.entries(places).flatMap(([id, p]) => p.houses.map((c) => { const [e, n] = national(...c.at); return { id, c, e, n }; })), off = Object.entries(places).flatMap(([id, p]) => (p.piers ?? []).map((at) => ({ id, at, p: national(...at) }))), steel = Object.entries(places).flatMap(([id, p]) => (p.walls ?? []).map((w) => ({ id, at: w.at, told: { height: w.height, colour: w.colour }, p: national(...w.at) }))), patches = Object.values(places).flatMap((p) => (p.ground ?? []).map((g) => ({ told: g.is === "quay" ? { up: typeof g.up === "number" ? [g.up, g.up] as const : g.up } : g.is, ...edge(g.ring) })));
  return (f: Facts): Facts => {
    // a building over the edge is told by both its squares, and is long at most; its own outline says whether it is meant
    const E = f.i * SIDE, N = f.j * SIDE, near = all.filter(({ e, n }) => e > E - HALO - 500 && e < E + SIDE + HALO + 500 && n > N - HALO - 500 && n < N + SIDE + HALO + 500), here = patches.filter(({ box: [w, s, x, y] }) => x > E - HALO && w < E + SIDE + HALO && y > N - HALO && s < N + SIDE + HALO);
    // a pier too is whole in every square it touches; a point on it, or beside its line by no more than a person's aim is out
    const gone = new Set<unknown>(), decks = off.length ? f.decks.filter((d) => { if (d.kind !== "pier") return true; const by = off.filter(({ p: [e, n] }) => beside(d.line, (e - E) * 100, (n - N) * 100, Math.max(AIM, d.width * 50))); for (const o of by) gone.add(o); return !by.length; }) : f.decks;
    for (const o of off) if (!gone.has(o) && Math.floor(o.p[0] / SIDE) === f.i && Math.floor(o.p[1] / SIDE) === f.j) missed(o.id, o.at, "pier");
    // and so is a wall
    const known = new Set<unknown>(), lines = steel.length ? f.lines.map((l) => { const by = /wall/.test(l.kind) ? steel.find(({ p: [e, n] }) => beside(l.line, (e - E) * 100, (n - N) * 100, AIM)) : undefined; if (!by) return l; known.add(by); return { ...l, told: by.told }; }) : f.lines;
    for (const o of steel) if (!known.has(o) && Math.floor(o.p[0] / SIDE) === f.i && Math.floor(o.p[1] / SIDE) === f.j) missed(o.id, o.at, "wall");
    // a stretch of road is whole in every square it touches, and is cut in every one of them, however far off the sea is dug in
    const of = (ring: readonly number[]) => ring.map((v, k) => Math.round((v - (k % 2 ? N : E)) * 100)), pits = patches.filter((p) => p.told === "water").map((p) => of(p.ring)), roads = pits.length ? f.roads.flatMap((r) => cut(r, pits)) : f.roads;
    if (!near.length && !here.length && decks.length === f.decks.length && !known.size && roads.every((r, k) => r === f.roads[k])) return f; const areas = [...f.areas, ...here.map(({ told, ring }): AreaFact => ({ kind: told === "water" ? "water" : "industrial", broad: false, large: false, key: 0, turn: 0, told, rings: [of(ring)] }))];
    const found = new Set<Change>(), houses = f.houses.flatMap((h): HouseFact[] => { const by = near.find(({ e, n }) => holds(h.ring, (e - E) * 100, (n - N) * 100)); if (!by) return [h]; found.add(by.c); return by.c.gone ? [] : [altered(h, by.c)]; });
    for (const { id, c, e, n } of near) if (!found.has(c) && e >= E && e < E + SIDE && n >= N && n < N + SIDE) missed(id, c.at, "building"); return { ...f, houses, areas, roads, decks, lines };
  };
}
/** What is told goes over what the map and the register of buildings know. */
const altered = (h: HouseFact, { height, roof, kind, colour }: Change): HouseFact => ({ ...h, ...(kind ? { kind, register: 0 } : {}), ...(roof ? { roof } : {}), ...(height ? { height, levels: 0 } : {}), told: { height: !!height, ...(colour ? { colour } : {}) } });
