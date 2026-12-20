// The sweep's measures (./sweep.ts): one square of the country built with the page's own builder code, as a builder beside the page builds it
// (../builder.ts: make, prepare, the pieces at the middle detail), and measured for faults a visitor would see or drive into. Nothing here
// changes how the world is built; the bars are in ./README.md ("The sweep") and in BARS below, written before the first run.
import * as THREE from "three"; import { CarGenerator } from "three/addons/generators/city/CarGenerator.js";
import { halfOf } from "../beds.ts"; import { CAR } from "../cars.ts"; import { heightOn as bedHeight, setFrame, setGround, SHORE, type Bed, type P } from "../data.ts"; import { DRIVEN, nothing, type Facts } from "../facts.ts";
import { make } from "../make.ts"; import { Packs } from "../packs.ts"; import { REGION } from "../rules.ts"; import { settings } from "../settings.ts"; import { mine, prepare, square } from "../squares.ts"; import { deckAt, DECK_END } from "../street.ts"; import { zone } from "../tunnel.ts";
import { heightOn as wayHeight, kerbsOf, pointAlong, wayKey, wayOf, type Under, type Way } from "../ways.ts";
import { Heights, tilesAt } from "../../../packages/ground/heights.ts";

/** The bars, metres (./README.md, "The checks and their bars"). */
export const BARS = { into: .05, roadInHouse: .1, gap: .1, buried: .1, step: .05, stepSmall: .02, seam: .05, drowned: .05, merge: 3 } as const;
/** Wheel lines: this far either side of a way's middle, and this far inside its drawn edge; heights this far apart along (a picture at 50 km/h). */
const INNER = .7, EDGE_IN = .35, DS = .23, ONWARD = 15, TURN = 70;
/** m: a drive's wheel places this near an end of it that lies inside a building are the drive into that building, no road through it;
 * water drawn this near a wall's foot stands at the wall. */
const DRIVE_END = 6, WATER_NEAR = 10;
/** The look spot of a finding: this far south of it (m), this far to either side, and this far clear of every building as drawn. */
const LOOK_BACK = [8, 12, 16, 20, 25, 30], LOOK_SIDE = [0, 3, -3, 6, -6], LOOK_CLEAR = 1;
/** m: a neighbour's cars and trees this near the shared edge are measured against this square's (each square takes its east and north edges). */
const EDGE_STRIP = 10;
/** How much lower a road is drawn than the ground beside it: as the page reads it (../country.ts), before any square sets its region. */
const KERB = REGION.kerb.high;

export interface Finding { check: string; what: string; value: number; e: number; n: number; /** what it is, for a person looking into it */ note?: string; /** where a person stands to look at it, east and north (lookFrom), and whether on foot or in the air */ look?: [number, number]; lookMode?: "walk" | "fly" }
export interface Measured { check: string; measured: number; /** what `measured` counts */ of: string; findings: Finding[]; extra?: Record<string, number> }
export interface Result { square: string; checks: Measured[]; seconds: number; rssMB: number; counts: Record<string, number> }

/** Where the map's files and the heights come from. */
export interface Sources { map: string; heights: string; level: number }
export function sources(s: Sources) {
  const packs = new Packs(async (f, a, b) => { const file = Bun.file(s.map + "/" + f); if (!(await file.exists())) return undefined; return new Uint8Array(await file.slice(a, b).arrayBuffer()); });
  const h = new Heights(tilesAt(s.heights), Math.max(64, settings.heightTiles)); return { packs, survey: (a: readonly [number, number, number, number]) => h.over(a, s.level) };
}
type Src = ReturnType<typeof sources>;

/** The page's car bodies (./cars.ts bodies: off-roader, saloon, hatchback), as half their width (the body, at most 0.95 as cars.ts reads it) and half their length. */
const BODY: [number, number][] = (() => { const made = new CarGenerator().build([{ matrix: new THREE.Matrix4(), color: 0 }, { matrix: new THREE.Matrix4(), color: 0 }] as never) as THREE.Group, box = (i: number) => { const g = (made.children[i] as THREE.Mesh).geometry; g.computeBoundingBox(); return g.boundingBox!; };
  return ([[0, 1, 1], [1, 1, 1], [0, .93, .91]] as const).map(([w, kx, kz]) => { const b = box(w); return [Math.min(b.max.x, .95) * kx, Math.max(b.max.z, -b.min.z) * kz] as [number, number]; }); })();

/** A box turned in the square's frame: middle, half sizes, the unit along its first half size. */
interface Box { c: P; u: P; hu: number; hv: number }
const v: (u: P) => P = (u) => [-u[1], u[0]];
/** How far a point lies outside a box (less than nothing: inside, by so much). */
const outside = (b: Box, p: P) => { const dx = p[0] - b.c[0], dz = p[1] - b.c[1], a = Math.abs(dx * b.u[0] + dz * b.u[1]) - b.hu, c = Math.abs(dx * -b.u[1] + dz * b.u[0]) - b.hv; return a > 0 || c > 0 ? Math.hypot(Math.max(a, 0), Math.max(c, 0)) : Math.max(a, c); };
/** How deep two boxes overlap: the least overlap over their four axes (nothing or less: apart). */
const overlap = (a: Box, b: Box) => { let least = Infinity; for (const ax of [a.u, v(a.u), b.u, v(b.u)]) { const r = (q: Box) => q.hu * Math.abs(ax[0] * q.u[0] + ax[1] * q.u[1]) + q.hv * Math.abs(ax[0] * -q.u[1] + ax[1] * q.u[0]), d = Math.abs((b.c[0] - a.c[0]) * ax[0] + (b.c[1] - a.c[1]) * ax[1]); least = Math.min(least, r(a) + r(b) - d); } return least; };
/** Things kept by 10 m cells, for asking what is near. */
class Near<T> { private m = new Map<number, T[]>(); constructor(private reach: (t: T) => [number, number, number, number]) {}
  private key(i: number, j: number) { return (j + 1000) * 4000 + i + 1000; }
  add(t: T) { const [x0, x1, z0, z1] = this.reach(t); for (let j = Math.floor(z0 / 10); j <= Math.floor(z1 / 10); j++) for (let i = Math.floor(x0 / 10); i <= Math.floor(x1 / 10); i++) { const k = this.key(i, j); (this.m.get(k) ?? this.m.set(k, []).get(k)!).push(t); } return this; }
  at(x: number, z: number) { return this.m.get(this.key(Math.floor(x / 10), Math.floor(z / 10))) ?? []; } }
const reachOf = (b: Box): [number, number, number, number] => { const r = b.hu + b.hv; return [b.c[0] - r, b.c[0] + r, b.c[1] - r, b.c[1] + r]; };

/** One square as the page has it: facts, made ground, decks with their runs, and its ways as the driving engine gets them. */
export async function built(src: Src, i: number, j: number) {
  const facts: Facts = await src.packs.get(i, j) ?? nothing(i, j), m = await make(facts, src.survey), bed: Bed = { steps: m.bed, base: m.place.base };
  const decks = m.place.decks.map((d) => { const run = [0]; for (let k = 1; k < d.line.length; k++) run.push(run.at(-1)! + Math.hypot(d.line[k]![0] - d.line[k - 1]![0], d.line[k]![1] - d.line[k - 1]![1])); return { ...d, run, half: d.width / 2 }; });
  const ways = kerbsOf(facts.roads.map((r) => { const w = wayOf(r, i, j), k = m.onto.get(wayKey(r)); return k ? { ...w, decks: k } : w; }));
  return { i, j, facts, made: m, bed, decks, ways };
}
type Built = Awaited<ReturnType<typeof built>>;

/** The page's way of reading heights (../country.ts): a place's ground and decks from the square it lies in. */
export function underOf(squares: Built[]): Under & { owner: (e: number, n: number) => Built | undefined } {
  const by = new Map(squares.map((s) => [s.i + "/" + s.j, s])), owner = (e: number, n: number) => by.get(Math.floor(e / 1000) + "/" + Math.floor(n / 1000)), local = (s: Built, e: number, n: number): P => [e - s.i * 1000 - 500, s.j * 1000 + 500 - n];
  return { owner, kerb: KERB,
    ground: (e, n) => { const s = owner(e, n); return s && bedHeight(s.bed, ...local(s, e, n)); },
    deck: (e, n) => { const s = owner(e, n); if (!s) return undefined; const [px, pz] = local(s, e, n); let best: { h: number; off: number } | undefined;
      for (const d of s.decks) for (let k = 1; k < d.line.length; k++) { const a = d.line[k - 1]!, b = d.line[k]!, dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), u = ((px - a[0]) * dx + (pz - a[1]) * dz) / (l || 1), off = Math.abs((px - a[0]) * dz - (pz - a[1]) * dx) / (l || 1); if (u < -DECK_END || u > l + DECK_END || off > d.half) continue; if (!best || off < best.off) best = { h: deckAt(d, d.run[k - 1]! + u, d.run.at(-1)!), off }; }
      return best?.h; } };
}

const lengthOf = (l: ArrayLike<number>) => { let s = 0; for (let k = 2; k < l.length; k += 2) s += Math.hypot(l[k]! - l[k - 2]!, l[k + 1]! - l[k - 1]!) / 100; return s; };
/** A drive along ways one after the other, each forwards (1) or back (-1) between `from` and `to` metres of it: way, how far along it, where, and a place beside it (right of the heading over 4 m). */
export function route(list: { w: Way; dir: 1 | -1; from?: number; to?: number }[]) {
  const parts = list.map(({ w, dir, from = 0, to = Infinity }) => { const L = lengthOf(w.line); return { w, dir, L, from: Math.max(0, from), to: Math.min(L, to) }; }), T = parts.reduce((s, p) => s + p.to - p.from, 0);
  const on = (s: number) => { s = Math.max(0, Math.min(T, s)); for (const p of parts) { const l = p.to - p.from; if (s <= l || p === parts.at(-1)) { const d = p.from + Math.min(s, l), along = p.dir > 0 ? d : p.L - d, q = pointAlong(p.w.line, along); return { w: p.w, along, e: q.e, n: q.n }; } s -= l; } throw new Error("route: past its end"); };
  return { T, at: (s: number) => { const p = on(s), a = on(s - 2), b = on(s + 2), dx = b.e - a.e, dy = b.n - a.n, l = Math.hypot(dx, dy) || 1; return { ...p, right: (d: number) => ({ e: p.e + dy / l * d, n: p.n - dx / l * d }) }; } };
}

/** Findings of one check that lie within `merge` metres of each other, one to the next, are one place: the largest of them, its note naming the
 * other kinds found there. Only `inside` keeps its kinds apart (a tree in a car and a car in a building at one place are two faults). */
export function merged(all: Finding[], merge: number = BARS.merge): Finding[] {
  const up = all.map((_, k) => k), root = (k: number): number => up[k] === k ? k : (up[k] = root(up[k]!)), cells = new Map<string, number[]>(), key = (f: Finding, a: number, b: number) => `${f.check}|${f.check === "inside" ? f.what : ""}|${Math.floor(f.e / merge) + a}|${Math.floor(f.n / merge) + b}`;
  all.forEach((f, k) => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) for (const o of cells.get(key(f, a, b)) ?? []) if (Math.hypot(all[o]!.e - f.e, all[o]!.n - f.n) < merge) up[root(o)] = root(k); const own = key(f, 0, 0); (cells.get(own) ?? cells.set(own, []).get(own)!).push(k); });
  const best = new Map<number, Finding>(); all.forEach((f, k) => { const r = root(k), b = best.get(r); if (!b || f.value > b.value || f.value === b.value && (f.e < b.e || f.e === b.e && f.n < b.n)) best.set(r, f); });
  const kinds = new Map<number, Set<string>>(); all.forEach((f, k) => { const r = root(k); (kinds.get(r) ?? kinds.set(r, new Set()).get(r)!).add(f.what); });
  return [...best.entries()].map(([r, f]) => { const also = [...kinds.get(r)!].filter((w) => w !== f.what).sort(); return also.length ? { ...f, note: `${f.note ? f.note + "; " : ""}also ${also.join(", ")} here` } : f; }).sort((a, b) => b.value - a.value || a.e - b.e || a.n - b.n);
}
/** The seam at one edge of square `a` (east or north) against its neighbour `b`: the ground as each draws it, every metre along the edge. */
export function groundSeam(a: { i: number; j: number; bed: Bed }, b: { i: number; j: number; bed: Bed }, eastward: boolean) {
  const f: Finding[] = []; let n = 0, largest = 0;
  for (let t = 0; t <= 1000; t += 1) { const e = eastward ? (a.i + 1) * 1000 : a.i * 1000 + t, nn = eastward ? a.j * 1000 + t : (a.j + 1) * 1000, ha = bedHeight(a.bed, e - a.i * 1000 - 500, a.j * 1000 + 500 - nn), hb = bedHeight(b.bed, e - b.i * 1000 - 500, b.j * 1000 + 500 - nn), d = Math.abs(ha - hb); n++; largest = Math.max(largest, d);
    if (d > BARS.seam) f.push({ check: "seams", what: "ground", value: d, e, n: nn, note: `this square ${ha.toFixed(2)} m, its neighbour ${hb.toFixed(2)} m` }); }
  return { n, largest, findings: f };
}
/** |h(k) - 2 h(k-1) + h(k-2)|: the step of a profile at its middle point, for each point that has two before it. */
export function stepsOf(h: (number | undefined)[]): (number | undefined)[] { return h.map((x, k) => k < 2 || x === undefined || h[k - 1] === undefined || h[k - 2] === undefined ? undefined : Math.abs(x - 2 * h[k - 1]! + h[k - 2]!)); }
/** A place beside a way's line: `d` metres right of it (heading over 4 m), `s` metres along it. */
const beside = (w: Way, s: number, d: number) => { const p = pointAlong(w.line, s), a = pointAlong(w.line, s - 2), b = pointAlong(w.line, s + 2), dx = b.e - a.e, dy = b.n - a.n, l = Math.hypot(dx, dy) || 1; return { e: p.e + dy / l * d, n: p.n - dx / l * d }; };
const r1 = (x: number) => x.toFixed(1);

/** One square's water as the page draws it (../water.ts, the square's own kilometre, in its frame): the surface over a place, and the surface
 * and distance of the drawn edge nearest a place within `within`. */
export function waterNet(water: { pos: ArrayLike<number>; idx: ArrayLike<number> }) {
  const { pos, idx } = water, tri = new Near<number>((k) => { const xs = [0, 1, 2].map((m) => pos[idx[k + m]! * 3]!), zs = [0, 1, 2].map((m) => pos[idx[k + m]! * 3 + 2]!); return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]; }); for (let k = 0; k < idx.length; k += 3) tri.add(k);
  const surface = (x: number, z: number) => { for (const k of tri.at(x, z)) { const a = idx[k]! * 3, b = idx[k + 1]! * 3, c = idx[k + 2]! * 3, side = (p: number, q: number) => (pos[q]! - pos[p]!) * (z - pos[p + 2]!) - (pos[q + 2]! - pos[p + 2]!) * (x - pos[p]!), s = side(a, b), t = side(b, c), u = side(c, a); if (s >= 0 && t >= 0 && u >= 0 || s <= 0 && t <= 0 && u <= 0) return pos[a + 1]!; } return undefined; };
  const near = (x: number, z: number, within: number) => { let best: { d: number; h: number } | undefined; const done = new Set<number>(), reach = Math.ceil(within / 10);
    for (let b = -reach; b <= reach; b++) for (let a = -reach; a <= reach; a++) for (const k of tri.at(x + a * 10, z + b * 10)) { if (done.has(k)) continue; done.add(k);
      for (let m = 0; m < 3; m++) { const p = idx[k + m]! * 3, q = idx[k + (m + 1) % 3]! * 3, dx = pos[q]! - pos[p]!, dz = pos[q + 2]! - pos[p + 2]!, t = Math.max(0, Math.min(1, ((x - pos[p]!) * dx + (z - pos[p + 2]!) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(pos[p]! + dx * t - x, pos[p + 2]! + dz * t - z); if (d <= within && (!best || d < best.d)) best = { d, h: pos[p + 1]! }; } }
    return best; };
  return { surface, near };
}
export type WaterNet = ReturnType<typeof waterNet>;
/** A tree's trunk as the page draws it (../plants.ts): a circle at its foot, 1.35 x trunk thickness x crown width, the thinnest it draws. */
const THICK = [.021, .0125, .021, .0135], BIG = [.019, .0125, .019, .0135], NAMES = ["tree", "birch", "spruce", "pine"];
const trunkOf = (K: number, tall: number, wide: number) => { const r = 1.35 * (K === 3 || tall > 9 ? BIG : THICK)[K]! * wide, what = NAMES[K] ?? "tree"; return { r, what, me: `${what} ${r1(tall)} m tall, trunk ${(r * 100).toFixed(0)} cm` }; };
/** The water at a place of the national grid: the surface over it in the net of the square it lies in; else, with `within`, the surface of the
 * water drawn nearest it in any square within reach. `nets` by "i/j"; a square that is not in it is not read. */
export function waterAt(nets: Map<string, WaterNet>, e: number, n: number, within = 0) {
  const i = Math.floor(e / 1000), j = Math.floor(n / 1000), x = (s: number) => e - s * 1000 - 500, z = (s: number) => s * 1000 + 500 - n, at = nets.get(i + "/" + j)?.surface(x(i), z(j)); if (at !== undefined || !within) return at;
  let best: { d: number; h: number } | undefined; for (let b = Math.floor((n - within) / 1000); b <= Math.floor((n + within) / 1000); b++) for (let a = Math.floor((e - within) / 1000); a <= Math.floor((e + within) / 1000); a++) { const r = nets.get(a + "/" + b)?.near(x(a), z(b), within); if (r && (!best || r.d < best.d)) best = r; }
  return best?.h;
}

/** Builds square i/j (and its east and north neighbours, for the seams) and measures it. */
export async function measure(src: Src, i: number, j: number): Promise<Result> {
  const t0 = performance.now(), A = await built(src, i, j), east = await built(src, i + 1, j), north = await built(src, i, j + 1), under = underOf([A, east, north]);
  const E0 = i * 1000 + 500, N0 = j * 1000 + 500, nat = (p: P): [number, number] => [p[0] + E0, N0 - p[1]], loc = (e: number, n: number): P => [e - E0, N0 - n], own = (e: number, n: number) => Math.floor(e / 1000) === i && Math.floor(n / 1000) === j;
  // the builder's own steps (../builder.ts), then every piece at the middle detail for the cars
  setGround(A.bed); setFrame(A.made.place.frame); const plan = prepare(A.made.place), plants = mine(plan), cars: Box[] = [];
  for (let b = 0; b < 8; b++) for (let a = 0; a < 8; a++) { setGround(A.bed); setFrame(plan.frame); const q = square(plan, a, b, 1); const l = q.cars; if (!l) continue; for (let k = 0; k < l.length; k += CAR) { const [w, l2] = BODY[l[k]!]!; cars.push({ c: [l[k + 1]!, l[k + 3]!], u: [l[k + 4]!, l[k + 5]!], hu: w, hv: l2 }); } }
  // the east and north neighbours' cars and trees within EDGE_STRIP of the shared edge, in this square's frame (each square measures its own
  // things against them; its west and south edges are measured with those neighbours)
  const edgeCars: Box[] = [], edgeTrees: { p: P; r: number; what: string; me: string }[] = [];
  for (const [nb, eastward] of [[east, true], [north, false]] as const) { setGround(nb.bed); setFrame(nb.made.place.frame); const np = prepare(nb.made.place), npl = mine(np), dx = (nb.i - i) * 1000, dz = (j - nb.j) * 1000, near = (x: number, z: number) => eastward ? x < 500 + EDGE_STRIP : z > -500 - EDGE_STRIP;
    for (let s = 0; s < 8; s++) { setGround(nb.bed); setFrame(np.frame); const l = square(np, eastward ? 0 : s, eastward ? s : 7, 1).cars; if (!l) continue; for (let k = 0; k < l.length; k += CAR) { const x = l[k + 1]! + dx, z = l[k + 3]! + dz; if (!near(x, z)) continue; const [w, l2] = BODY[l[k]!]!; edgeCars.push({ c: [x, z], u: [l[k + 4]!, l[k + 5]!], hu: w, hv: l2 }); } }
    for (let k = 0; k < npl.trees; k++) { const [x, , z, K, tall, wide] = npl.plants.subarray(k * 7, k * 7 + 6) as unknown as number[]; if (K === 4 || !near(x! + dx, z! + dz)) continue; edgeTrees.push({ p: [x! + dx, z! + dz], ...trunkOf(K!, tall!, wide!) }); } }
  setGround(A.bed); setFrame(plan.frame); const g = (p: P) => bedHeight(A.bed, p[0], p[1]);
  // water as the page draws it (../water.ts), each square's net over its own kilometre, read in the square a place lies in: what is seen at a place
  // is the water drawn over it, or the ground; ground below the sea's edge (SHORE: the bed falls away under the sea) is under the sea where sea is
  // drawn within WATER_NEAR (a wall's foot in the sea, where the sea's net does not reach the very point)
  const squares = new Map<string, Built>([A, east, north].map((s) => [s.i + "/" + s.j, s])), nets = new Map<string, WaterNet>([...squares].map(([k, s]) => [k, waterNet(s.made.place.water)]));
  const needWater = async (e0: number, e1: number, n0: number, n1: number) => { for (let b = Math.floor((n0 - WATER_NEAR) / 1000); b <= Math.floor((n1 + WATER_NEAR) / 1000); b++) for (let a = Math.floor((e0 - WATER_NEAR) / 1000); a <= Math.floor((e1 + WATER_NEAR) / 1000); a++) { const k = a + "/" + b; if (nets.has(k)) continue; const s = await built(src, a, b); squares.set(k, s); nets.set(k, waterNet(s.made.place.water)); } };
  const surface = (x: number, z: number) => waterAt(nets, ...nat([x, z])), seen = (p: P) => { const gp = g(p), over = waterAt(nets, ...nat(p)); if (over !== undefined) return Math.max(gp, over); const sea = gp < SHORE ? waterAt(nets, ...nat(p), WATER_NEAR) : undefined; return sea !== undefined && sea < SHORE ? Math.max(gp, sea) : gp; };
  // buildings as drawn (../town.ts building: the shape's boxes and its wings'; none for an earthwork)
  type Home = { h: any; boxes: Box[]; mine: boolean }; const homes: Home[] = [];
  for (const q of plan.houses) { const h = q.h as any; if (h.earth || !h.shape?.boxes?.length || h.shape.area < 5) continue; const boxes: Box[] = []; for (const part of [h.shape, ...h.shape.wings ?? []]) { const C = Math.cos(part.turn), T = Math.sin(part.turn); for (const b of part.boxes) { const mu = (b.x0 + b.x1) / 2, mv = (b.z0 + b.z1) / 2; boxes.push({ c: [part.at[0] + mu * C - mv * T, part.at[1] + mu * T + mv * C], u: [C, T], hu: (b.x1 - b.x0) / 2, hv: (b.z1 - b.z0) / 2 }); } } homes.push({ h, boxes, mine: !h.halo }); }
  const houseNear = new Near<{ home: Home; b: Box }>((x) => reachOf(x.b)); for (const home of homes) for (const b of home.boxes) houseNear.add({ home, b });
  const inHouse = (p: P) => { let deepest = Infinity, of: Home | undefined; for (const { home, b } of houseNear.at(...p)) { const d = outside(b, p); if (d < deepest) { deepest = d; of = home; } } return { d: deepest, of }; };
  const named = (h?: Home) => h ? `building (${h.h.kind})` : "building";
  /** Where to stand to look at a place: on open ground south of it, looking north (the lab's page faces north after a go), the first of LOOK_BACK
   * metres back and LOOK_SIDE to the side that lies LOOK_CLEAR clear of every building as drawn and not under drawn water (the page moves a
   * walker in water to land); where there is none, in the air 8 m south of it. */
  const lookFrom = (p: P): { at: P; mode: "walk" | "fly" } => { for (const back of LOOK_BACK) for (const s of LOOK_SIDE) { const c: P = [p[0] + s, p[1] + back], w = surface(...c); if (inHouse(c).d >= LOOK_CLEAR && !(w !== undefined && w > g(c))) return { at: c, mode: "walk" }; } return { at: [p[0], p[1] + LOOK_BACK[0]!], mode: "fly" }; };
  // tunnels as the facts have them, for naming the tunnel at an open mouth
  const tunnelWays = A.facts.roads.map((r, k) => ({ r, w: A.ways[k]! })).filter(({ r }) => r.tunnel), tunnelNear = (e: number, n: number) => { let best = "", bd = Infinity; for (const { r, w } of tunnelWays) for (let k = 0; k < w.line.length; k += 2) { const d = Math.hypot(w.line[k]! / 100 - e, w.line[k + 1]! / 100 - n); if (d < bd) { bd = d; best = `tunnel ${r.kind} ${r.id}`; } } return best ? `${best}, ${bd.toFixed(0)} m away` : "no tunnel way near"; };
  // the driving surface: ways the engine drives, as far as they lie in this square
  const driven = A.facts.roads.map((r, k) => ({ r, w: A.ways[k]! })).filter(({ r, w }) => DRIVEN.test(r.kind) && !w.closed), surfaceRoads = driven.filter(({ w }) => !w.bridge && !w.tunnel).map(({ r, w }) => ({ r, half: halfOf(r), line: Array.from({ length: w.line.length / 2 }, (_, k) => loc(w.line[k * 2]! / 100, w.line[k * 2 + 1]! / 100)) }));
  const roadNear = new Near<{ a: P; b: P; half: number; r: (typeof surfaceRoads)[number]["r"] }>((s) => { const r = s.half + 1; return [Math.min(s.a[0], s.b[0]) - r, Math.max(s.a[0], s.b[0]) + r, Math.min(s.a[1], s.b[1]) - r, Math.max(s.a[1], s.b[1]) + r]; }); for (const s of surfaceRoads) for (let k = 1; k < s.line.length; k++) roadNear.add({ a: s.line[k - 1]!, b: s.line[k]!, half: s.half, r: s.r });
  const onRoad = (p: P) => { let deepest = Infinity, of = ""; for (const s of roadNear.at(...p)) { const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], t = Math.max(0, Math.min(1, ((p[0] - s.a[0]) * dx + (p[1] - s.a[1]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(s.a[0] + dx * t - p[0], s.a[1] + dz * t - p[1]) - s.half; if (d < deepest) { deepest = d; of = `${s.r.kind}${s.r.service ? " " + s.r.service : ""} ${s.r.id}`; } } return { d: deepest, of }; };
  const carNear = new Near<Box>(reachOf); for (const c of [...cars, ...edgeCars]) carNear.add(c); const inCar = (p: P) => Math.min(Infinity, ...carNear.at(...p).map((c) => outside(c, p)));
  const ownCars = new Near<Box>(reachOf); for (const c of cars) ownCars.add(c); const inOwnCar = (p: P) => Math.min(Infinity, ...ownCars.at(...p).map((c) => outside(c, p)));
  const checks: Measured[] = [];

  // inside: things standing in each other
  { const f: Finding[] = [], put = (what: string, depth: number, p: P, note: string) => { if (depth > BARS.into) f.push({ check: "inside", what, value: depth, e: nat(p)[0], n: nat(p)[1], note }); }; let things = 0;
    for (let k = 0; k < plants.seeds.length; k++) { const [x, , z, K, tall, wide] = plants.plants.subarray(k * 7, k * 7 + 6) as unknown as number[], p: P = [x!, z!]; things++;
      if (k >= plants.trees || K === 4) { const c = inCar(p), h = inHouse(p); if (c < 0) put("bush in a car", -c, p, "bush"); if (h.d < 0) put("bush in a building", -h.d, p, named(h.of)); continue; }
      const { r, what, me } = trunkOf(K!, tall!, wide!), h = inHouse(p), o = onRoad(p);
      put(`${what} trunk in a car`, r - inCar(p), p, me); put(`${what} trunk in a building`, r - h.d, p, `${me}; ${named(h.of)}`); put(`${what} trunk on a road`, r - o.d, p, `${me}; ${o.of}`); }
    for (const q of edgeTrees) put(`${q.what} trunk in a car`, q.r - inOwnCar(q.p), q.p, `${q.me}, a tree of the neighbouring square`);
    for (const [list, r, what] of [[plan.lamps, .075, "lamp post"], [plan.poles, .13, "pole"]] as const) for (const { f: at } of list) { const p: P = [at.x, at.z]; if (!own(...nat(p))) continue; things++; const h = inHouse(p), o = onRoad(p); put(`${what} in a car`, r - inCar(p), p, what); put(`${what} in a building`, r - h.d, p, named(h.of)); put(`${what} on a road`, r - o.d, p, o.of); }
    const index = new Map([...cars, ...edgeCars].map((c, k) => [c, k])); cars.forEach((c, k) => { things++; for (const o of carNear.at(...c.c)) if (index.get(o)! > k) put("car in a car", overlap(c, o), c.c, "two parked cars"); let deep = 0, of: Home | undefined; for (const { home, b } of houseNear.at(...c.c)) { const d = overlap(c, b); if (d > deep) { deep = d; of = home; } } put("car in a building", deep, c.c, `parked car; ${named(of)}`); });
    checks.push({ check: "inside", measured: things, of: "trees, bushes, lamp posts, poles and cars", findings: f }); }

  // the wheel lines: every driven way of the square, and on through its ends onto the way that leads on most straight
  type Wheel = { at: { e: number; n: number }; h: number | undefined; w: Way; s: number; d: number }; const wheels: Wheel[][] = [], acrossLines: { e: number; n: number; h: (number | undefined)[]; w: Way; s: number }[] = [];
  const halfOfWay = new Map(driven.map(({ r, w }) => [w, halfOf(r)])), lines = (w: Way) => { const half = halfOfWay.get(w) ?? 2.75, out = [INNER, -INNER]; if (half - EDGE_IN > INNER + .1) out.push(half - EDGE_IN, -(half - EDGE_IN)); return out; };
  const read = (w: Way, along: number, at: { e: number; n: number }) => wayHeight(w, along, undefined, under, at), wayNote = (w: Way) => `${w.kind}${w.bridge ? " bridge" : w.tunnel ? " tunnel" : ""} ${w.id}`;
  const sample = (R: ReturnType<typeof route>, offsets: number[]) => offsets.map((d) => { const out: Wheel[] = []; for (let s = 0; s <= R.T; s += DS) { const p = R.at(s), at = p.right(d); out.push({ at, h: read(p.w, p.along, at), w: p.w, s: p.along, d }); } return out; });
  let places = 0, small = 0; const stepFound: Finding[] = [];
  const stepsOn = (profile: Wheel[], count: boolean) => { const st = stepsOf(profile.map((q) => q.h)); st.forEach((x, k) => { if (x === undefined) return; const m = profile[k - 1]!; if (!own(m.at.e, m.at.n)) return; if (count) { places++; if (x > BARS.stepSmall) small++; } if (x > BARS.step) stepFound.push({ check: "steps", what: m.w.bridge ? "step along, on a bridge" : m.w.tunnel ? "step along, in a tunnel" : "step along", value: x, e: m.at.e, n: m.at.n, note: `${wayNote(m.w)}, wheel ${r1(Math.abs(m.d))} m ${m.d > 0 ? "right" : "left"}, ${r1(m.s)} of ${r1(lengthOf(m.w.line))} m along${profile[k]!.w !== m.w || profile[k - 2]!.w !== m.w ? ", where two ways meet" : ""}` }); }); };
  for (const { w } of driven) { const R = route([{ w, dir: 1 }]); for (const prof of sample(R, lines(w))) { stepsOn(prof, true); wheels.push(prof); }
    if (!w.bridge && !w.tunnel) { const half = halfOfWay.get(w)! - EDGE_IN; if (half > .5) for (let s = 0; s <= R.T; s += 1) { const p = R.at(s), h: (number | undefined)[] = []; for (let d = -half; d <= half + 1e-6; d += DS) h.push(read(p.w, p.along, p.right(d))); acrossLines.push({ e: p.e, n: p.n, h, w, s: p.along }); } } }
  { const done = new Set<string>(), end = (w: Way, last: boolean) => last ? [w.line[w.line.length - 2]!, w.line[w.line.length - 1]!] : [w.line[0]!, w.line[1]!];
    for (const { w } of driven) for (const dir of [1, -1] as const) { const E = end(w, dir > 0), B = dir > 0 ? [w.line[w.line.length - 4]!, w.line[w.line.length - 3]!] : [w.line[2]!, w.line[3]!], u = [E[0]! - B[0]!, E[1]! - B[1]!], nu = Math.hypot(u[0]!, u[1]!) || 1; if (!own(E[0]! / 100, E[1]! / 100)) continue; let best: { w: Way; dir: 1 | -1; turn: number } | undefined;
      for (const { w: x } of driven) { if (x === w) continue; for (const d of [1, -1] as const) { const p = end(x, d < 0), q = d > 0 ? [x.line[2]!, x.line[3]!] : [x.line[x.line.length - 4]!, x.line[x.line.length - 3]!]; if (p[0] !== E[0] || p[1] !== E[1]) continue; const vv = [q[0]! - p[0]!, q[1]! - p[1]!], turn = Math.acos(Math.max(-1, Math.min(1, (vv[0]! * u[0]! + vv[1]! * u[1]!) / nu / (Math.hypot(vv[0]!, vv[1]!) || 1)))) * 180 / Math.PI; if (turn <= TURN && (!best || turn < best.turn)) best = { w: x, dir: d, turn }; } }
      if (!best) continue; const key = [wayKey(w) + dir, wayKey(best.w) + -best.dir].sort().join("|"); if (done.has(key)) continue; done.add(key); const L = lengthOf(w.line);
      const R = route([{ w, dir, from: Math.max(0, L - ONWARD) }, { w: best.w, dir: best.dir, to: ONWARD }]); for (const prof of sample(R, lines(w))) stepsOn(prof, false); } }
  { const f: Finding[] = [...stepFound]; for (const q of acrossLines) { if (!own(q.e, q.n)) continue; stepsOf(q.h).forEach((x, k) => { if (x !== undefined && x > BARS.step) f.push({ check: "steps", what: "step across", value: x, e: q.e, n: q.n, note: `${wayNote(q.w)}, ${r1(q.s)} m along, ${r1((k - 1) * DS - (q.h.length - 1) * DS / 2)} m from the middle` }); }); }
    checks.push({ check: "steps", measured: places, of: "wheel places", findings: f, extra: { "share over 0.02, %": places ? +(100 * small / places).toFixed(3) : 0 } }); }

  // houses: floating and buried, along every outer wall as drawn; and how much of a wall stands over a tunnel's open ground
  const tubes = plan.tubes, open = (p: P) => { if (!tubes.length) return false; const c: P = [Math.floor(p[0]) + .5, Math.floor(p[1]) + .5]; return zone(tubes, ...c, g(c)) === 1; };
  const holes: Finding[] = [], MOUTH = "tunnel mouth: ";
  for (const home of homes) if (home.mine) for (const b of home.boxes) { const [x0, x1, z0, z1] = reachOf(b), [e0, n1] = nat([x0, z0]), [e1, n0] = nat([x1, z1]); await needWater(e0, e1, n0, n1); }
  { const f: Finding[] = []; let walls = 0;
    for (const home of homes) { const h = home.h; if (!home.mine || h.posts) continue; const low = Math.min(...(h.ring as P[]).map(g)), eaves = h.ground + h.eave; let gap = { v: -Infinity, p: [0, 0] as P }, up = { v: -Infinity, p: [0, 0] as P }, hole: P | undefined, openWall = 0;
      for (const b of home.boxes) { const vv = v(b.u); for (const [ax, ay, half, len] of [[b.u, vv, b.hv, b.hu], [b.u, vv, -b.hv, b.hu], [vv, b.u, b.hu, b.hv], [vv, b.u, -b.hu, b.hv]] as const) {
        const side: P = [ay[0] * half, ay[1] * half], out: P = [ay[0] * Math.sign(half) * .1, ay[1] * Math.sign(half) * .1], at = (t: number): P => [b.c[0] + side[0] + ax[0] * t, b.c[1] + side[1] + ax[1] * t], foot = Math.min(g(at(-len)), g(at(0)), g(at(len)), low) - .4;
        for (let t = -len; t <= len + 1e-6; t += .5) { const w = at(t), p: P = [w[0] + out[0], w[1] + out[1]]; if (home.boxes.some((o) => o !== b && outside(o, p) < -.05)) continue; walls++; const gp = seen(p); if (foot - gp > gap.v) gap = { v: foot - gp, p }; if (gp - eaves > up.v) up = { v: gp - eaves, p }; if (open(p)) { openWall += .5; hole ??= p; } } } }
      const me = `${h.kind}, ${Math.round(h.size ?? 0)} m², eaves ${r1(h.eave)} m over its ground`;
      if (gap.v > BARS.gap) f.push({ check: "houses", what: "floating", value: gap.v, e: nat(gap.p)[0], n: nat(gap.p)[1], note: me }); if (up.v > BARS.buried) f.push({ check: "houses", what: "buried", value: up.v, e: nat(up.p)[0], n: nat(up.p)[1], note: me });
      if (hole) holes.push({ check: "holes", what: MOUTH + "a building's wall over the tunnel's open ground", value: openWall, e: nat(hole)[0], n: nat(hole)[1], note: `${me}; metres of wall; ${tunnelNear(...nat(hole))}` }); }
    checks.push({ check: "houses", measured: walls, of: "wall places", findings: f }); }

  // a road through a building, a road over a tunnel's open ground, a road under water: on the wheel lines of every way that is no bridge or tunnel
  { const fIn: Finding[] = []; let n = 0;
    // a drive's end inside a building: the drive into it (DRIVE_END), not a road through it
    const intoHouse = new Map<Way, { s: number; of: Home }[]>(); for (const { w } of driven) { if (w.low || w.bridge || w.tunnel) continue; const L = lengthOf(w.line), ends: { s: number; of: Home }[] = []; for (const [s, k] of [[0, 0], [L, w.line.length - 2]] as const) { const h = inHouse(loc(w.line[k]! / 100, w.line[k + 1]! / 100)); if (h.d < 0 && h.of) ends.push({ s, of: h.of }); } if (ends.length) intoHouse.set(w, ends); }
    for (const prof of wheels) { let run: Wheel[] = [];
      const close = () => { if (run.length) { const m = run[run.length >> 1]!; holes.push({ check: "holes", what: MOUTH + "road over the tunnel's open ground", value: run.length * DS, e: m.at.e, n: m.at.n, note: `${wayNote(m.w)}, metres of wheel line; ${tunnelNear(m.at.e, m.at.n)}` }); } run = []; };
      for (const q of prof) { const w = q.w; if (w.bridge || w.tunnel || !own(q.at.e, q.at.n) || q.h === undefined) { close(); continue; } const p = loc(q.at.e, q.at.n); n++;
        const h = inHouse(p); if (-h.d > BARS.roadInHouse && !intoHouse.get(w)?.some((x) => x.of === h.of && Math.abs(q.s - x.s) <= DRIVE_END)) fIn.push({ check: "inside", what: "road through a building", value: -h.d, e: q.at.e, n: q.at.n, note: `${wayNote(w)}${w.low ? "" : " (a drive)"}; ${named(h.of)}` });
        if (open(p)) run.push(q); else close();
        const s = surface(...p); if (s !== undefined && s - q.h > BARS.drowned) holes.push({ check: "holes", what: "road under water", value: s - q.h, e: q.at.e, n: q.at.n, note: wayNote(w) }); }
      close(); }
    // a tunnel's mouth where a building stands
    for (const { r, w } of tunnelWays) for (const [m, k] of [[0, 0], [1, w.line.length - 2]] as const) { if (!((r.mouths ?? 0) & (m ? 2 : 1))) continue; const e = w.line[k]! / 100, nn = w.line[k + 1]! / 100; if (!own(e, nn)) continue; n++; const h = inHouse(loc(e, nn)); if (-h.d > BARS.roadInHouse) holes.push({ check: "holes", what: MOUTH + "inside a building", value: -h.d, e, n: nn, note: `tunnel ${r.kind} ${r.id}; ${named(h.of)}; metres inside` }); }
    checks.find((c) => c.check === "inside")!.findings.push(...fIn); checks.push({ check: "holes", measured: n, of: "wheel places and tunnel mouths", findings: holes }); }

  // seams: the ground at the east and north edges as each side draws it, and the roads that cross them, read just before and just after the edge
  { const f: Finding[] = []; let n = 0, largest = 0;
    for (const [nb, eastward] of [[east, true], [north, false]] as const) { const gs = groundSeam(A, nb, eastward); n += gs.n; largest = Math.max(largest, gs.largest); f.push(...gs.findings);
      const here = underOf([A]), there = underOf([nb]), line = eastward ? (i + 1) * 1000 : (j + 1) * 1000, coord = (q: { e: number; n: number }) => eastward ? q.e : q.n, across = (q: { e: number; n: number }) => eastward ? Math.floor(q.n / 1000) === j : Math.floor(q.e / 1000) === i;
      for (const prof of wheels) for (let k = 1; k < prof.length; k++) { const p = prof[k - 1]!, q = prof[k]!; if (p.w !== q.w || (coord(p.at) - line) * (coord(q.at) - line) > 0 || !across(p.at)) continue;
        // the way's own along where the wheel line meets the edge, then a centimetre either side of it
        const d = p.w.bridge || p.w.tunnel ? 0 : p.d, side = (s: number) => coord(beside(p.w, s, d)) < line, first = side(p.s); if (side(q.s) === first) continue; let lo = p.s, hi = q.s; for (let m = 0; m < 30; m++) { const mid = (lo + hi) / 2; if (side(mid) === first) lo = mid; else hi = mid; }
        const sP = lo - .01, sQ = hi + .01, [sA, sB] = first ? [sP, sQ] : [sQ, sP];   // west of an east edge, south of a north edge: this square
        const ha = wayHeight(p.w, sA, undefined, here, beside(p.w, sA, d)), hb = wayHeight(p.w, sB, undefined, there, beside(p.w, sB, d)); n++; if (ha !== undefined && hb !== undefined) largest = Math.max(largest, Math.abs(ha - hb));
        if (ha !== undefined && hb !== undefined && Math.abs(ha - hb) > BARS.seam) { const at = beside(p.w, (lo + hi) / 2, d); f.push({ check: "seams", what: p.w.bridge ? "bridge" : p.w.tunnel ? "tunnel" : "road", value: Math.abs(ha - hb), e: at.e, n: at.n, note: `${wayNote(p.w)}, wheel ${r1(Math.abs(p.d))} m ${p.d > 0 ? "right" : "left"}: this square ${ha.toFixed(2)} m, its neighbour ${hb.toFixed(2)} m` }); } } }
    checks.push({ check: "seams", measured: n, of: "edge places", findings: f, extra: { "largest difference, m": +largest.toFixed(4) } }); }

  for (const c of checks) c.findings = merged(c.findings);
  for (const c of checks) for (const x of c.findings) await needWater(x.e + Math.min(...LOOK_SIDE), x.e + Math.max(...LOOK_SIDE), x.n - Math.max(...LOOK_BACK), x.n);
  for (const c of checks) c.findings = c.findings.map((x) => { const l = lookFrom(loc(x.e, x.n)); return { ...x, look: nat(l.at), lookMode: l.mode }; });
  return { square: i + "/" + j, checks, seconds: (performance.now() - t0) / 1000, rssMB: Math.round(process.memoryUsage().rss / 1e6), counts: { houses: homes.filter((h) => h.mine).length, cars: cars.length, trees: plants.trees, ways: driven.length } };
}
