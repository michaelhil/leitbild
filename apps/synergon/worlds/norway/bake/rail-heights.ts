// bun worlds/norway/bake/rail-heights.ts <rails.json> <out folder> --pieces <file> [--tiles <folder>]     writes <out folder>/rail-heights.json
// The ground's height along the railway of rails.ts, so that a trip can be laid without asking anybody for heights. <file> lists the pieces wanted; those the out folder's file has already,
// for the same rails, are kept. --tiles: a folder the height tiles are kept in, so that none is asked for twice.
//
//   form, about, of { date, sha256 } of the rails.json it belongs to, credit, every
//   pieces     [piece, h, h, …]: centimetres above the sea at even steps of at most `every` metres from the piece's start to its end, both ends included. It is the ground's height, not the
//              rail's: over a tunnel that of the hill (of its two ends only), under a bridge that of the valley. Whoever lays a line evens it out.
import { dirname, join } from "node:path"; import { mkdirSync } from "node:fs";
import { national } from "../../../packages/ground/frame.ts"; import { Heights, tilesAt, type Tiles } from "../../../packages/ground/heights.ts"; import { step, type CountryRails } from "./rails.ts";

export const EVERY = 10; /** m of ground looked up together: small, so that no tile is asked for that the rails do not touch. */ const CELL = 100; /** The level of the height tiles: points about 0.6 m apart. */ const LEVEL = 15;
export interface RailHeights { form: 1; about: string; of: { date: string; sha256: string }; credit: string; every: number; pieces: number[][] }

/** Where along a piece heights are asked for: longitude and latitude in degrees. */
export function placesOf(rails: Pick<CountryRails, "ways" | "joints" | "pieces">, piece: number): [number, number][] {
  const row = rails.pieces[piece]; if (!row) throw new Error(`there is no piece ${piece}`); const [way, a, b, ...steps] = row as [number, number, number, ...number[]], from = rails.joints[a]!, to = rails.joints[b]!, line: [number, number][] = [[from[1], from[2]]];
  for (let k = 0; k < steps.length; k += 2) { const last = line.at(-1)!; line.push([last[0] + steps[k]!, last[1] + steps[k + 1]!]); } line.push([to[1], to[2]]);
  const at = [0]; for (let k = 1; k < line.length; k++) at.push(at[k - 1]! + Math.hypot(...step(...line[k - 1]!, ...line[k]!)));
  const long = at.at(-1)!, n = rails.ways[way]!.tunnel ? 1 : Math.max(1, Math.ceil(long / EVERY)), out: [number, number][] = []; let k = 1;
  for (let q = 0; q <= n; q++) { const m = long * q / n; while (k < line.length - 1 && at[k]! < m) k++; const u = Math.min(1, (m - at[k - 1]!) / (at[k]! - at[k - 1]! || 1)), p = line[k - 1]!, r = line[k]!; out.push([(p[0] + (r[0] - p[0]) * u) / 1e7, (p[1] + (r[1] - p[1]) * u) / 1e7]); }
  return out;
}
/** Centimetres above the sea at each place. */
export async function heightsAt(places: readonly [number, number][], tiles: Tiles): Promise<number[]> {
  const heights = new Heights(tiles, 256), squares = new Map<string, number[]>(), flat = places.map(([lon, lat]) => national(lon, lat)), out = new Array<number>(places.length);
  flat.forEach(([e, n], q) => { const k = `${Math.floor(e / CELL)}/${Math.floor(n / CELL)}`, l = squares.get(k); if (l) l.push(q); else squares.set(k, [q]); });
  for (const all of squares.values()) { let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity; for (const q of all) { const [x, y] = flat[q]!; w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
    const h = await heights.over([w - 4, s - 4, e + 4, n + 4], LEVEL); for (const q of all) { const [x, y] = flat[q]!; out[q] = Math.round((h(x, y) * 2 + h(x + 1, y) + h(x - 1, y) + h(x, y + 1) + h(x, y - 1)) / 6 * 100); } }
  return out;
}
/** A server's tiles, asked for one after another, and each kept in a folder once it has come. */
export const keptIn = (folder: string, from: Tiles, count = { asked: 0, bytes: 0 }): Tiles => { let last: Promise<unknown> = Promise.resolve(); return (z, x, y) => { const mine = last.then(() => one(z, x, y)); last = mine.catch(() => undefined); return mine; };
 async function one(z: number, x: number, y: number): Promise<Uint8Array | undefined> {
  const path = join(folder, `${z}/${x}/${y}.webp`), kept = Bun.file(path); if (await kept.exists()) { const b = await kept.bytes(); return b.length ? b : undefined; }
  const got = await from(z, x, y); count.asked++; count.bytes += got?.length ?? 0; mkdirSync(dirname(path), { recursive: true }); await Bun.write(path, got ?? new Uint8Array()); return got;
 } };
export const written = (c: RailHeights): string => { const { pieces, ...head } = c; return `${JSON.stringify(head).slice(0, -1)},\n"pieces": [\n${pieces.map((p) => JSON.stringify(p)).join(",\n")}\n]}\n`; };

if (import.meta.main) {
  const [file, out] = process.argv.slice(2), after = (word: string) => { const k = process.argv.indexOf(word); return k > 0 ? process.argv[k + 1] : undefined; }, wanted = after("--pieces"), folder = after("--tiles");
  if (!file || !out || !wanted) { console.error("bun worlds/norway/bake/rail-heights.ts <rails.json> <out folder> --pieces <file> [--tiles <folder>]"); process.exit(1); }
  const { PUBLIC_HEIGHTS } = await import("../lab/paths.ts"), t0 = performance.now(), text = await Bun.file(file).text(), rails = JSON.parse(text) as CountryRails, of = { date: rails.source.date, sha256: new Bun.CryptoHasher("sha256").update(text).digest("hex") }, path = join(out, "rail-heights.json");
  const had = await Bun.file(path).exists() ? await Bun.file(path).json() as RailHeights : undefined, rows = new Map((had && had.of.sha256 === of.sha256 ? had.pieces : []).map((r) => [r[0]!, r])), count = { asked: 0, bytes: 0 }, base = tilesAt(PUBLIC_HEIGHTS);
  const add = [...new Set(await Bun.file(wanted).json() as number[])].filter((p) => !rows.has(p)), places = add.map((p) => placesOf(rails, p)), h = await heightsAt(places.flat(), folder ? keptIn(folder, base, count) : base); let k = 0;
  add.forEach((p, i) => { rows.set(p, [p, ...h.slice(k, k += places[i]!.length)]); });
  const all: RailHeights = { form: 1, about: "The ground's height along pieces of the country's railway; made by apps/synergon/worlds/norway/bake/rail-heights.ts, which describes the form.", of, credit: "Heights © Kartverket, CC BY 4.0, through Mapterhorn", every: EVERY, pieces: [...rows.values()].sort((a, b) => a[0]! - b[0]!) }, w = written(all);
  await Bun.write(path, w); console.log(JSON.stringify({ seconds: Math.round((performance.now() - t0) / 1000), added: add.length, pieces: rows.size, places: h.length, tiles: count.asked, megabytes: Math.round(count.bytes / 1e5) / 10, bytes: w.length, packed: Bun.gzipSync(Buffer.from(w)).length }));
}
