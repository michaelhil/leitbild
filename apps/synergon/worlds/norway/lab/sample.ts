// Which squares the sweep (./sweep.ts) builds: drawn by a seed across kinds of place, as many of each, and squares named by place, east,north
// or i/j. The kind of place of a square is the map's own (the bake's kinds.bin: the kind most of its cells have, ../bake/classes.ts); open
// country is split by one rule, from the map and the coarse heights of this Mac (./README.md, "The sweep"). Nothing is downloaded here.
import { inside } from "../boxes.ts"; import type { P } from "../data.ts"; import { PLACES, placeOf } from "../bake/classes.ts"; import { Names, type Table } from "../names.ts"; import type { Packs } from "../packs.ts";
import { Heights } from "../../../packages/ground/heights.ts"; import { COARSE_HEIGHTS, COARSE_LEVEL } from "./paths.ts";

/** The kinds a sample is drawn across, in this order. */
export const KINDS = ["city", "town", "village", "fishing village", "farmland", "cabin area", "coast", "mountain", "forest", "open"] as const;
export type Kind = typeof KINDS[number];
/** The rule for open country: shares of the square's own kilometre. */
export const OPEN = { sea: .05, land: .05, rock: .3, forest: .5 } as const;

/** Of every square of the map, the map's kind of place (open country as "open country"). */
export async function placesOf(file: string): Promise<Map<string, typeof PLACES[number]>> {
  const a = new Int32Array(await Bun.file(file).arrayBuffer()), out = new Map<string, typeof PLACES[number]>(), w = 2 + PLACES.length - 1;
  for (let k = 0; k + w <= a.length; k += w) out.set(a[k] + "/" + a[k + 1], placeOf(Array.from(a.subarray(k + 2, k + w)))); return out;
}

/** Open country by the rule: coast, mountain, forest or open. */
export async function openKind(packs: Packs, coarse: Heights, i: number, j: number): Promise<Kind> {
  const f = await packs.get(i, j); if (!f) return "open"; const G = 25, n = 1000 / G, h = await coarse.over([i * 1000, j * 1000, i * 1000 + 1000, j * 1000 + 1000], COARSE_LEVEL);
  let sea = 0, rock = 0, wood = 0; const rings = (kinds: string[]) => f.areas.filter((a) => kinds.includes(a.kind)).map((a) => a.rings.map((r) => { const o: P[] = []; for (let k = 0; k < r.length; k += 2) o.push([r[k]! / 100, r[k + 1]! / 100]); return o; }));
  const rocky = rings(["bare_rock", "heath", "glacier"]), woody = rings(["forest", "wood"]), within = (all: P[][][], x: number, y: number) => all.some((rs) => { let is = false; for (const r of rs) if (inside(r, x, y)) is = !is; return is; });
  for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const x = (a + .5) * G, y = (b + .5) * G; if (h(i * 1000 + x, j * 1000 + y) < .35) sea++; if (within(rocky, x, y)) rock++; if (within(woody, x, y)) wood++; }
  const all = n * n; return sea >= OPEN.sea * all && all - sea >= OPEN.land * all ? "coast" : rock >= OPEN.rock * all ? "mountain" : wood >= OPEN.forest * all ? "forest" : "open";
}
/** Coarse heights from this Mac's tiles (z0 to z12), read where they lie. */
export const coarseHeights = () => new Heights(async (z, x, y) => { const f = Bun.file(`${COARSE_HEIGHTS}/${z}/${x}/${y}.webp`); return await f.exists() ? new Uint8Array(await f.arrayBuffer()) : undefined; }, 64);

/** A number from 0 to 1, the same for the same seed and count. */
const chance = (seed: number) => { let s = seed >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

/** `n` squares by `seed`, as many of each kind as can be (the first kinds one more where n does not divide). */
export async function draw(n: number, seed: number, places: Map<string, typeof PLACES[number]>, packs: Packs, coarse: Heights): Promise<{ square: string; kind: Kind }[]> {
  const want = new Map(KINDS.map((k, i) => [k, Math.floor(n / KINDS.length) + (i < n % KINDS.length ? 1 : 0)])), by = new Map<string, string[]>(); for (const [sq, p] of places) (by.get(p) ?? by.set(p, []).get(p)!).push(sq);
  const r = chance(seed), shuffled = (l: string[]) => { const a = [...l].sort(); for (let k = a.length - 1; k > 0; k--) { const m = Math.floor(r() * (k + 1)); [a[k], a[m]] = [a[m]!, a[k]!]; } return a; }, out: { square: string; kind: Kind }[] = [];
  for (const k of KINDS.slice(0, 6)) for (const sq of shuffled(by.get(k) ?? []).slice(0, want.get(k))) out.push({ square: sq, kind: k });
  const open = shuffled(by.get("open country") ?? []), got = new Map<Kind, number>(); let tried = 0;
  for (const sq of open) { if (KINDS.slice(6).every((k) => (got.get(k) ?? 0) >= want.get(k)!) || tried > 20_000) break; tried++; const [i, j] = sq.split("/").map(Number) as [number, number]; const k = await openKind(packs, coarse, i, j).catch(() => undefined); if (!k || (got.get(k) ?? 0) >= want.get(k)!) continue; got.set(k, (got.get(k) ?? 0) + 1); out.push({ square: sq, kind: k }); }
  return out.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
}

/** A square named on the command line: i/j, east,north (national grid, metres) or a place's name as the page's search finds it; with the spot named. */
export function named(arg: string, names: Names): { square: string; at?: [number, number]; name?: string } {
  const ij = /^(-?\d+)\/(\d+)$/.exec(arg); if (ij) return { square: `${ij[1]}/${ij[2]}` };
  const en = /^(-?\d+(?:\.\d+)?),\s*(\d+(?:\.\d+)?)$/.exec(arg); if (en) { const e = Number(en[1]), n = Number(en[2]); return { square: `${Math.floor(e / 1000)}/${Math.floor(n / 1000)}`, at: [e, n] }; }
  const f = names.find(arg); if ("place" in f) return { square: `${Math.floor(f.place.east / 1000)}/${Math.floor(f.place.north / 1000)}`, at: [f.place.east, f.place.north], name: f.place.exact };
  throw new Error(`"${arg}": ${"several" in f ? "several places: " + f.several.map((p) => p.exact).join("; ") : "no such place" + (f.near.length ? "; near: " + f.near.join(", ") : "")}`);
}
export const namesOf = async (map: string) => new Names(await Bun.file(map + "/names.json").json() as Table);
/** The kind of a named square, by the same rules. */
export async function kindOf(square: string, places: Map<string, typeof PLACES[number]>, packs: Packs, coarse: Heights): Promise<Kind> {
  const p = places.get(square); if (!p) return "open"; if (p !== "open country") return p as Kind; const [i, j] = square.split("/").map(Number) as [number, number]; return openKind(packs, coarse, i, j);
}
