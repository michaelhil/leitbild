// What the maps know of one square kilometre and 100 m round it, in as few bytes as it takes: the only map data a page or a server reads.
// Numbers only. Positions are whole centimetres from the square's south-west corner on the national grid (UTM 33, EPSG:25833), so two squares
// that share a thing share its numbers. `pack` runs at the bake, `unpack` wherever a square is built.
import { CLASSES, type Cls } from "./character.ts";
export const SIDE = 1000, HALO = 100, CELL = 100, FOREST = 16;
export const ROADS = ["motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "residential", "unclassified", "living_street", "pedestrian", "service", "track", "path", "footway", "cycleway", "steps", "rail", "pier"] as const;
export const BUILDINGS = ["yes", "house", "detached", "semidetached_house", "terrace", "bungalow", "residential", "apartments", "dormitory", "farm", "barn", "farm_auxiliary", "cowshed", "stable", "sty", "silo", "greenhouse", "cabin", "static_caravan", "boathouse", "shed", "garage", "garages", "carport", "hut", "roof", "kiosk", "toilets", "bunker", "industrial", "warehouse", "manufacture", "factory", "hangar", "service", "transportation", "sports_hall", "storage_tank", "transformer_tower", "commercial", "retail", "office", "hotel", "civic", "public", "school", "hospital", "kindergarten", "university", "college", "government", "train_station", "fire_station", "church", "chapel", "cathedral", "religious"] as const;
export const AREAS = ["wood", "forest", "scrub", "bare_rock", "pitch", "stadium", "golf_course", "grassland", "grass", "park", "cemetery", "water", "basin", "swimming_pool", "industrial", "retail", "commercial", "railway", "farmland", "meadow", "heath", "wetland", "parking", "glacier", "quarry"] as const;
export const LINES = ["fence", "wall", "hedge", "retaining_wall", "guard_rail", "city_wall"] as const, THINGS = ["tree", "lamp", "pole", "tower", "bus", "crossing", "yield", "signals"] as const, SURFACES = ["", "paved", "gravel", "unpaved", "fine_gravel", "stones"] as const, SERVICES = ["", "driveway", "parking_aisle", "alley", "spur", "siding", "yard"] as const, ROOFS = ["", "flat", "skillion", "gabled", "hipped", "other"] as const;
type Of<T extends readonly string[]> = T[number];
/** Whole numbers x, y, x, y, ... : centimetres east and north of the square's south-west corner. */
export type Line = Int32Array | number[];
export interface HouseFact { kind: Of<typeof BUILDINGS>; register: number /* the register's type code, 0 unknown */; age: 0 | 1 | 2 | 3 | 4 /* unknown, before 1900, standing by about 1983, later, after about 2007: as the register lets one tell */; levels: number; height: number; roof: Of<typeof ROOFS>; worship: boolean; ring: Line }
/** The stretch of a way between two places where roads meet or end, whole in every square it touches: way and `from` name it everywhere, its ends are its nodes. */
export interface RoadFact { id: number; kind: Of<typeof ROADS>; /** Where on the whole way this stretch starts, and how long the whole way is, cm. */ from: number; long: number; surface: Of<typeof SURFACES>; service: Of<typeof SERVICES>; width: number; lanes: number; speed: number; oneway: -1 | 0 | 1; layer: number; bridge: boolean; tunnel: boolean; lit: boolean; round: boolean; /** The map says that ordinary cars may not use it. */ closed: boolean; line: Line }
export interface AreaFact { kind: Of<typeof AREAS>; /** Told by the national 1:50,000 map, not by the detailed one, which goes over it. */ broad: boolean; /** Of farmland and meadow only: all of it, wherever it lies, is more than 5 hectares. */ large: boolean; /** The same number in every square the area reaches, and the direction of its longest side (a half turn in 256 steps). */ key: number; turn: number; /** Of a car park only: its longest side, from x, y to x, y, the car park on its left. */ side?: Line; rings: Line[] }
/** A bridge or a pier from end to end, whatever ways it is made of: how it lies depends on both its banks. */
export interface DeckFact { kind: Of<typeof ROADS>; width: number; layer: number; line: Line }
export interface LineFact { kind: Of<typeof LINES>; line: Line }
export interface ThingFact { kind: Of<typeof THINGS>; at: [number, number]; /** Which way it faces, in 256 steps clockwise from north; only where the maps say. */ turn?: number }
/** Forest as surveyed, 16 m cells of the national grid, row by row from the south-west: kind (0 none, 1 spruce, 2 pine, 3 broadleaf), crown cover in twentieths, mean height in half metres. */
export interface Forest { i: number; j: number; n: number; kind: Uint8Array; cover: Uint8Array; height: Uint8Array }
/** Square i, j begins i km east and j km north on the national grid. Half numbers are for a test only: a whole country laid 500 m aside. */
export interface Facts { i: number; j: number; /** 12 x 12 cells of 100 m, from the halo's south-west corner, row by row. */ classes: Cls[]; /** The municipalities of the 3 x 3 squares of the national kilometre grid that this square and its halo reach, row by row from the south-west (`townAt`): the one most of a square's buildings lie in, or that of the nearest square with buildings. */ towns: number[]; forest?: Forest; houses: HouseFact[]; roads: RoadFact[]; decks: DeckFact[]; areas: AreaFact[]; lines: LineFact[]; things: ThingFact[] }
/** The municipality at a place, in metres east and north of the square's south-west corner. */
export const townAt = (f: { i: number; j: number; towns: number[] }, e: number, n: number) => { const [i, j] = townsFrom(f.i, f.j), at = (v: number) => Math.max(0, Math.min(2, v)); return f.towns[at(Math.floor(f.j + n / SIDE) - j) * 3 + at(Math.floor(f.i + e / SIDE) - i)]!; };
export const townsFrom = (i: number, j: number): [number, number] => [Math.floor(i - HALO / SIDE), Math.floor(j - HALO / SIDE)];
export const ACROSS = (SIDE + 2 * HALO) / CELL;
/** The forest cells that reach a square and its halo. */
export const forestOf = (i: number, j: number) => { const a = Math.floor((i * SIDE - HALO) / FOREST), b = Math.floor((j * SIDE - HALO) / FOREST); return { i: a, j: b, n: 77 }; };
/** The form of the bytes; a page reads only its own. */
export const VERSION = 1;

class Out { b = new Uint8Array(4096); n = 0; byte(v: number) { if (this.n === this.b.length) { const a = new Uint8Array(this.n * 2); a.set(this.b); this.b = a; } this.b[this.n++] = v; }
  u(v: number) { if (v < 0 || !Number.isInteger(v)) throw new Error("not a whole number: " + v); while (v >= 128) { this.byte(v % 128 + 128); v = Math.floor(v / 128); } this.byte(v); } s(v: number) { this.u(v < 0 ? -2 * v - 1 : 2 * v); }
  all(a: Uint8Array) { for (const v of a) this.byte(v); } line(l: Line, at: [number, number]) { this.u(l.length / 2); for (let k = 0; k < l.length; k += 2) { this.s(l[k]! - at[0]); this.s(l[k + 1]! - at[1]); at[0] = l[k]!; at[1] = l[k + 1]!; } } }
class In { n = 0; constructor(readonly b: Uint8Array) {} byte() { return this.b[this.n++]!; } u() { let v = 0, k = 1, c: number; do { c = this.b[this.n++]!; v += (c & 127) * k; k *= 128; } while (c >= 128); return v; } s() { const v = this.u(); return v % 2 ? -(v + 1) / 2 : v / 2; }
  all(n: number) { return this.b.slice(this.n, this.n += n); } line(at: [number, number]): Int32Array { const n = this.u(), o = new Int32Array(n * 2); for (let k = 0; k < o.length; k += 2) { o[k] = at[0] += this.s(); o[k + 1] = at[1] += this.s(); } return o; } }
const of = (list: readonly string[], v: string) => { const k = list.indexOf(v); if (k < 0) throw new Error("no such kind: " + v); return k; };

export function pack(f: Facts): Uint8Array {
  const o = new Out(); o.u(VERSION); o.u((f.i + 1024) * 2); o.u(f.j * 2); o.all(Uint8Array.from(f.classes, (c) => of(CLASSES, c))); let was = 0; for (const t of f.towns) { o.s(t - was); was = t; }
  if (f.forest) { o.byte(1); o.all(f.forest.kind); o.all(f.forest.cover); o.all(f.forest.height); } else o.byte(0);
  let at: [number, number] = [0, 0]; o.u(f.houses.length); for (const h of f.houses) { const more = h.levels || h.height || h.roof || h.worship || h.register || h.age ? 1 : 0; o.u(of(BUILDINGS, h.kind) * 2 + more); if (more) { o.u(h.register); o.byte(h.age); o.u(Math.round(h.levels * 2)); o.u(Math.round(h.height * 10)); o.byte(of(ROOFS, h.roof) * 2 + (h.worship ? 1 : 0)); } o.line(h.ring, at); at = [h.ring[0]!, h.ring[1]!]; }
  let id = 0; at = [0, 0]; o.u(f.roads.length); for (const r of f.roads) { const flags = (r.bridge ? 1 : 0) | (r.tunnel ? 2 : 0) | (r.lit ? 4 : 0) | (r.round ? 8 : 0) | (r.oneway + 1) << 4 | (r.closed ? 64 : 0), odd = r.width || r.lanes || r.speed || r.layer ? 1 : 0; o.s(r.id - id); id = r.id; o.u(of(ROADS, r.kind) * 2 + odd); o.byte(flags); o.byte(of(SURFACES, r.surface) * 8 + of(SERVICES, r.service)); if (odd) { o.u(Math.round(r.width * 10)); o.u(r.lanes); o.u(r.speed); o.s(r.layer); } o.u(r.from); o.u(r.long); o.line(r.line, at); }
  at = [0, 0]; o.u(f.decks.length); for (const d of f.decks) { o.u(of(ROADS, d.kind)); o.u(Math.round(d.width * 10)); o.s(d.layer); o.line(d.line, at); }
  at = [0, 0]; o.u(f.areas.length); for (const a of f.areas) { o.u(of(AREAS, a.kind) * 4 + (a.large ? 2 : 0) + (a.broad ? 1 : 0)); o.u(a.key); o.byte(a.turn); if (a.kind === "parking") o.line(a.side!, at); o.u(a.rings.length); for (const r of a.rings) o.line(r, at); }
  at = [0, 0]; o.u(f.lines.length); for (const l of f.lines) { o.u(of(LINES, l.kind)); o.line(l.line, at); }
  at = [0, 0]; o.u(f.things.length); for (const t of f.things) { o.u(of(THINGS, t.kind) * 2 + (t.turn === undefined ? 0 : 1)); o.s(t.at[0] - at[0]); o.s(t.at[1] - at[1]); at = [...t.at]; if (t.turn !== undefined) o.byte(t.turn); }
  return o.b.slice(0, o.n);
}
export function unpack(b: Uint8Array): Facts {
  const o = new In(b), v = o.u(); if (v !== VERSION) throw new Error(`facts of version ${v}, this code reads ${VERSION}`); const i = o.u() / 2 - 1024, j = o.u() / 2, classes = Array.from(o.all(ACROSS * ACROSS), (c) => CLASSES[c]!), towns: number[] = []; for (let k = 0, t = 0; k < 9; k++) towns.push(t += o.s()); let forest: Forest | undefined;
  if (o.byte()) { const g = forestOf(i, j), m = g.n * g.n; forest = { ...g, kind: o.all(m), cover: o.all(m), height: o.all(m) }; }
  let at: [number, number] = [0, 0]; const houses: HouseFact[] = []; for (let n = o.u(); n; n--) { const k = o.u(); let register = 0, age = 0, levels = 0, height = 0, r = 0; if (k & 1) { register = o.u(); age = o.byte(); levels = o.u() / 2; height = o.u() / 10; r = o.byte(); } const ring = o.line(at); at = [ring[0]!, ring[1]!]; houses.push({ kind: BUILDINGS[k >> 1]!, register, age: age as HouseFact["age"], levels, height, roof: ROOFS[r >> 1]!, worship: !!(r & 1), ring }); }
  let id = 0; at = [0, 0]; const roads: RoadFact[] = []; for (let n = o.u(); n; n--) { id += o.s(); const k = o.u(), flags = o.byte(), s = o.byte(); let width = 0, lanes = 0, speed = 0, layer = 0; if (k & 1) { width = o.u() / 10; lanes = o.u(); speed = o.u(); layer = o.s(); } const from = o.u(), long = o.u(); roads.push({ id, kind: ROADS[k >> 1]!, from, long, surface: SURFACES[s >> 3]!, service: SERVICES[s & 7]!, width, lanes, speed, closed: !!(flags & 64), oneway: ((flags >> 4 & 3) - 1) as -1 | 0 | 1, layer, bridge: !!(flags & 1), tunnel: !!(flags & 2), lit: !!(flags & 4), round: !!(flags & 8), line: o.line(at) }); }
  at = [0, 0]; const decks: DeckFact[] = []; for (let n = o.u(); n; n--) decks.push({ kind: ROADS[o.u()]!, width: o.u() / 10, layer: o.s(), line: o.line(at) });
  at = [0, 0]; const areas: AreaFact[] = []; for (let n = o.u(); n; n--) { const k = o.u(), key = o.u(), turn = o.byte(), side = AREAS[k >> 2] === "parking" ? o.line(at) : undefined, rings: Line[] = []; for (let m = o.u(); m; m--) rings.push(o.line(at)); areas.push({ kind: AREAS[k >> 2]!, broad: !!(k & 1), large: !!(k & 2), key, turn, ...(side ? { side } : {}), rings }); }
  at = [0, 0]; const lines: LineFact[] = []; for (let n = o.u(); n; n--) lines.push({ kind: LINES[o.u()]!, line: o.line(at) });
  at = [0, 0]; const things: ThingFact[] = []; for (let n = o.u(); n; n--) { const k = o.u(); at = [at[0] + o.s(), at[1] + o.s()]; const t: ThingFact = { kind: THINGS[k >> 1]!, at: [...at] }; if (k & 1) t.turn = o.byte(); things.push(t); }
  if (o.n !== b.length) throw new Error("facts with something left over"); return { i, j, classes, towns, forest, houses, roads, decks, areas, lines, things };
}
/** A square of which the maps know nothing: open sea, another country. */
export const nothing = (i: number, j: number): Facts => ({ i, j, classes: new Array<Cls>(ACROSS * ACROSS).fill("none"), towns: new Array<number>(9).fill(0), houses: [], roads: [], decks: [], areas: [], lines: [], things: [] });
