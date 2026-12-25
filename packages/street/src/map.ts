// The roads of a published map of Norway, read square by square (1 km a side): by a page that draws the land and by a server that moves
// the traffic, so that both have the same roads to the centimetre. A region's file (50 x 50 squares) begins with the lengths of its
// squares; then they lie one after another, each squeezed by itself, and a reader asks for exactly the bytes it wants. Positions are whole
// centimetres of the national grid (UTM 33, EPSG:25833). Here is only the form of the bytes and what the engine takes from them;
// whoever reads says where the files are (`Read`).
import type { FootLine } from "./people.ts";
import { WIDE, type Parcel, type Stretch } from "./roads.ts";
import { walled } from "./walls.ts";
export { walled } from "./walls.ts";

/** The zone of the national grid the map lies in; m, a square's side; the form of the bytes this code reads. */
export const ZONE = 33, SQUARE = 1000, FORM = 5;
export const ROADS = ["motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "residential", "unclassified", "living_street", "pedestrian", "service", "track", "path", "footway", "cycleway", "steps", "rail", "pier"] as const;
export const SURFACES = ["", "paved", "gravel", "unpaved", "fine_gravel", "stones"] as const, SERVICES = ["", "driveway", "parking_aisle", "alley", "spur", "siding", "yard"] as const;
/** The stretch of a way between two places where roads meet or end, whole in every square it touches: way and `from` name it everywhere, its ends are its nodes. */
export interface RoadFact { id: number; kind: typeof ROADS[number]; /** Where on the whole way this stretch starts, and how long the whole way is, cm. */ from: number; long: number; surface: typeof SURFACES[number]; service: typeof SERVICES[number]; width: number; lanes: number; speed: number; oneway: -1 | 0 | 1; layer: number; bridge: boolean; tunnel: boolean; lit: boolean; round: boolean; /** Of a tunnel: the height above the sea of the road under each point of `line`, cm; `undefined` where none is known. */ heights?: (number | undefined)[]; /** Of a tunnel: which ends are mouths: 1 the first point, 2 the last. */ mouths?: number; /** The map says that ordinary cars may not use it. */ closed: boolean; /** For traffic, settled for the whole country: its bits ALONE, ENDS_B, ENDS_A, YIELD_B, YIELD_A; none: left out. */ street?: number; /** x, y, x, y, ...: whole centimetres east and north of the square's south-west corner. */ line: Int32Array | number[] }
/** A road's `street` bits: left out of traffic; for whoever drives towards its last point (B) or its first (A), the only way on is, sooner
 *  or later, to turn round; towards B or A, a sign on its last 30 m says give way (or stop). */
export const ALONE = 1, ENDS_B = 2, ENDS_A = 4, YIELD_B = 8, YIELD_A = 16;
/** The roads the engine drives. */
export const DRIVEN = /^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service)(_link)?$/;

/** Reads numbers of any size, seven bits a byte, and lines as steps from the point before. */
export class In {
  n = 0; constructor(readonly b: Uint8Array) {}
  byte() { return this.b[this.n++]!; }
  u() { let v = 0, k = 1, c: number; do { if (this.n >= this.b.length) throw new Error("the map's bytes end too early"); c = this.b[this.n++]!; v += (c & 127) * k; k *= 128; } while (c >= 128); return v; }
  s() { const v = this.u(); return v % 2 ? -(v + 1) / 2 : v / 2; }
  all(n: number) { return this.b.slice(this.n, this.n += n); }
  line(at: [number, number], step = 1): Int32Array { const n = this.u(), o = new Int32Array(n * 2); for (let k = 0; k < o.length; k += 2) { o[k] = at[0] += this.s() * step; o[k + 1] = at[1] += this.s() * step; } return o; }
}
/** cm: roads lie on whole steps of these. */ export const GRAIN = 10;
/** The roads, where the reader stands at them. */
export function roadsFrom(o: In): RoadFact[] {
  const at: [number, number] = [0, 0], roads: RoadFact[] = []; let id = 0;
  for (let n = o.u(); n; n--) {
    id += o.s(); const k = o.u(), flags = o.byte(), s = o.byte(); let width = 0, lanes = 0, speed = 0, layer = 0; if (k & 1) { width = o.u() / 10; lanes = o.u(); speed = o.u(); layer = o.s(); }
    const from = o.u(), long = o.u(), street = o.u();
    const r: RoadFact = { id, kind: ROADS[k >> 1]!, from, long, ...(street ? { street } : {}), surface: SURFACES[s >> 3]!, service: SERVICES[s & 7]!, width, lanes, speed, closed: !!(flags & 64), oneway: ((flags >> 4 & 3) - 1) as -1 | 0 | 1, layer, bridge: !!(flags & 1), tunnel: !!(flags & 2), lit: !!(flags & 4), round: !!(flags & 8), line: o.line(at, GRAIN) }; roads.push(r);
    if (flags & 128) { const hs: (number | undefined)[] = [], mouths = o.u(); if (mouths) r.mouths = mouths; let h = 0; for (let q = r.line.length / 2; q; q--) { const v = o.u(); if (v % 2) hs.push(undefined); else hs.push(h += v / 2 % 2 ? -(v / 2 + 1) / 2 : v / 4); } r.heights = hs; }
  }
  return roads;
}
/** A square's roads alone, out of its bytes: what comes before them (the kinds of its settlements, its municipalities, its houses) is passed over. */
export const roadsOnly = (b: Uint8Array): RoadFact[] => roadsAnd(b);
/** The same, and the outline of every house into `rings`, in the roads' centimetres. */
function roadsAnd(b: Uint8Array, rings?: Int32Array[]): RoadFact[] {
  let at: [number, number] = [0, 0]; const o = new In(b), v = o.u(); if (v !== FORM) throw new Error(`a square of form ${v}, this code reads ${FORM}`);
  o.u(); o.u(); o.n += 144; for (let k = 0; k < 9; k++) o.u();
  for (let n = o.u(); n; n--) { if (o.u() & 1) { o.u(); const age = o.byte(); o.u(); o.u(); o.byte(); if (age & 8) o.n += 2; } if (rings) { const ring = o.line(at); at = [ring[0]!, ring[1]!]; rings.push(ring); } else for (let p = o.u() * 2; p; p--) o.u(); }
  return roadsFrom(o);
}

/** A road with its line in whole centimetres of the national grid. A tunnel whose floor is not known under every point is closed: no page can draw it. */
export const placed = (r: RoadFact, i: number, j: number) => {
  const line = new Int32Array(r.line.length), cm = SQUARE * 100; for (let k = 0; k < line.length; k += 2) { line[k] = r.line[k]! + i * cm; line[k + 1] = r.line[k + 1]! + j * cm; }
  return { ...r, line, closed: r.closed || r.tunnel && !(DRIVEN.test(r.kind) && !!r.heights?.length && r.heights.every((h) => h !== undefined)) };
};
type Placed = Pick<RoadFact, "id" | "from" | "kind" | "speed" | "oneway" | "round" | "bridge" | "tunnel" | "layer" | "closed" | "street"> & { line: ArrayLike<number> };
/** A square's roads as the engine takes them: every road ordinary cars may use and traffic keeps, whole, in the order of id and `from`; the
 *  nodes that lie in the square (south-west edges in, north-east edges out), named by their whole centimetres; lines in metres of the grid. */
export function parcelOf(i: number, j: number, ways: readonly Placed[]): Parcel {
  const cm = SQUARE * 100, roads: Stretch[] = [], nodes = new Set<string>(), mine = (e: number, n: number) => Math.floor(e / cm) === i && Math.floor(n / cm) === j;
  for (const w of ways) {
    const s = w.street ?? 0, l = w.line, m = l.length; if (w.closed || s & ALONE || m < 4 || !DRIVEN.test(w.kind)) continue; const a = `${l[0]},${l[1]}`, b = `${l[m - 2]},${l[m - 1]}`, line: [number, number][] = [];
    for (let k = 0; k < m; k += 2) line.push([l[k]! / 100, l[k + 1]! / 100]);
    roads.push({ id: [w.id, w.from], a, b, line, kind: w.kind, ...(w.speed ? { speed: w.speed } : {}), oneway: w.oneway, round: w.round, level: w.bridge ? Math.max(1, w.layer) : w.tunnel ? Math.min(-1, w.layer) : 0,
      signs: [s & YIELD_B ? "give_way" : undefined, s & YIELD_A ? "give_way" : undefined], ends: [!!(s & ENDS_B), !!(s & ENDS_A)] });
    if (mine(l[0]!, l[1]!)) nodes.add(a); if (mine(l[m - 2]!, l[m - 1]!)) nodes.add(b);
  }
  roads.sort((p, q) => p.id[0]! - q.id[0]! || p.id[1]! - q.id[1]!); return { roads, nodes: [...nodes] };
}
/** What people walk along, and how much each kind draws them: footways above all, then the edge of quiet streets. */
const FOOT: Record<string, number> = { footway: 1, pedestrian: 1, steps: 0.6, cycleway: 0.4, path: 0.3, track: 0.15 }, STREETS: Record<string, number> = { residential: 0.35, living_street: 0.5, unclassified: 0.1 };
/** A square's ways as people use them: those they walk along, and the roads they cross. No bridge or tunnel is walked. */
export function footOf(ways: readonly (Placed & { width?: number; walled?: number })[]): FootLine[] {
  const out: FootLine[] = []; for (const w of ways) {
    const l = w.line, m = l.length, flat = !w.closed && !w.bridge && !w.tunnel && !w.layer, foot = FOOT[w.kind], street = STREETS[w.kind], road = DRIVEN.test(w.kind); if (m < 4 || !road && !(foot && flat)) continue; const line: [number, number][] = []; for (let k = 0; k < m; k += 2) line.push([l[k]! / 100, l[k + 1]! / 100]);
    out.push({ id: [w.id, w.from], a: `${l[0]},${l[1]}`, b: `${l[m - 2]},${l[m - 1]}`, line, kind: !road ? "path" : street && flat ? "street" : "road", wide: road ? WIDE[w.kind.replace("_link", "")]! : w.width || 2, drawn: road ? street ?? 0 : foot!, ...(w.walled ? { walled: w.walled } : {}), ...(road && !flat ? { off: true as const } : {}) });
  }
  return out;
}
/** A square's roads in parts of a few junctions each: the engine takes a whole town square in 0.1 to 0.2 s, a part in a few thousandths, so
 *  that whoever steps it goes on while the roads come in. Each road comes with the first of its junctions. */
export function partsOf(p: Parcel, many = 12): Parcel[] {
  const at = new Map<string, Stretch[]>(), given = new Set<Stretch>(), out: Parcel[] = []; for (const r of p.roads) for (const k of [r.a, r.b]) { const had = at.get(k); if (had) had.push(r); else at.set(k, [r]); }
  for (let k = 0; k < p.nodes.length; k += many) { const nodes = p.nodes.slice(k, k + many), roads = new Set(nodes.flatMap((n) => at.get(n) ?? []).filter((r) => !given.has(r))); for (const r of roads) given.add(r); out.push({ roads: [...roads], nodes }); }
  const rest = p.roads.filter((r) => !given.has(r)); if (rest.length) out.push({ roads: rest, nodes: [] }); return out;
}

/** Squares a side of a region; its files are numbered from this many regions west of the grid's nought, so that no number is negative. */
export const REGION = 50, WEST = 20; const HEAD = REGION * REGION * 4;
export const regionOf = (i: number, j: number) => ({ name: `${Math.floor(i / REGION) + WEST}_${Math.floor(j / REGION)}`, at: (Math.floor(j) - Math.floor(j / REGION) * REGION) * REGION + Math.floor(i) - Math.floor(i / REGION) * REGION });
/** Bytes `from` up to (not with) `to` of a file of the edition; undefined if there is no such file. */
export type Read = (file: string, from: number, to: number) => Promise<Uint8Array | undefined>;
const unsqueezed = (b: Uint8Array) => new Response(new Blob([b as unknown as ArrayBuffer]).stream().pipeThrough(new DecompressionStream("deflate-raw") as unknown as ReadableWritablePair<Uint8Array, Uint8Array>)).arrayBuffer().then((a) => new Uint8Array(a));
/** The squares of an edition's files: a region's lengths are read once, then a square is one read. */
export class Files {
  private readonly heads = new Map<string, Promise<Float64Array | undefined>>(); constructor(private readonly read: Read) {}
  /** Where each square of a region begins in its file, and the end of the last. */
  head(file: string) { let h = this.heads.get(file); if (!h) { h = this.read(file, 0, HEAD).then((b) => { if (!b) return undefined; const v = new DataView(b.buffer, b.byteOffset), o = new Float64Array(REGION * REGION + 1); o[0] = HEAD; for (let k = 0; k < REGION * REGION; k++) o[k + 1] = o[k]! + v.getUint32(k * 4, true); return o; }); h.catch(() => this.heads.delete(file)); this.heads.set(file, h); } return h; }
  /** A square's bytes in a file of its region, unsqueezed; undefined where it has none (open sea, another country). */
  async bytes(i: number, j: number, kind: "facts" | "forest") { const { name, at } = regionOf(i, j), file = `${name}.${kind}`, h = await this.head(file); if (!h || h[at] === h[at + 1]) return undefined; const b = await this.read(file, h[at]!, h[at + 1]!); if (!b) throw new Error(`${file}: gone`); return unsqueezed(b); }
  /** A square's roads as the engine takes them. */
  async parcel(i: number, j: number): Promise<Parcel> { return (await this.square(i, j)).parcel; }
  /** A square's roads as the engine takes them, and what people walk along there, round the houses. */
  async square(i: number, j: number): Promise<{ parcel: Parcel; foot: FootLine[] }> {
    const b = await this.bytes(i, j, "facts"), rings: Int32Array[] = [], facts = b ? roadsAnd(b, rings) : [], by = walled(facts, rings), ways = facts.map((r) => { const w = by.get(`${r.id}:${r.from}`); return { ...placed(r, i, j), ...(w ? { walled: w } : {}) }; });
    return { parcel: parcelOf(i, j, ways), foot: footOf(ways) };
  }
}
