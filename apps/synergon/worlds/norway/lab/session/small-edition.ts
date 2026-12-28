// A small edition of the map for an engine's tests and for a try on one computer: the squares round a few places, cut out of a whole edition, each with
// its roads alone. The files have the names and the form of the whole edition's (a region's `<name>.facts`, and `edition.json` that lists them with
// their SHA-256), so whoever reads the whole edition reads this one the same way, and a square's roads are those the page draws there.
//   bun worlds/norway/lab/session/small-edition.ts --out <folder> --area 11.39,59.125,2000 [--area …] [--map national] [--round 1000]
import { mkdirSync } from "node:fs"; import { join } from "node:path";
import { national } from "../../../../packages/ground/frame.ts";
import { pack, type Facts } from "../../facts.ts"; import { bind, Packs, regionOf, REGION, type Edition, type Read } from "../../packs.ts";
import { flags } from "../flags.ts"; import { DEFAULT_MAP, MAPS } from "../paths.ts";

const SQUARE = 1000, hex = (b: Uint8Array) => new Bun.CryptoHasher("sha256").update(b).digest("hex");
/** A file of an edition on disk, as a page reads it over the net. */
const onDisk = (folder: string): Read => async (file, from, to) => { const f = Bun.file(join(folder, file)); return await f.exists() ? new Uint8Array(await f.slice(from, to).arrayBuffer()) : undefined; };

if (import.meta.main) {
  const { opt, all } = flags("bun worlds/norway/lab/session/small-edition.ts --out <folder> --area <lon>,<lat>,<metres> [--area …] [--map national] [--round 1000]\n  cuts the squares round each area out of an edition of the map, each with its roads alone, into an edition of the same form\n  --round  metres more than an area's own, so that the roads at its edge know what meets at their far ends", { values: ["--out", "--area", "--map", "--round"], repeat: ["--area"] });
  const out = opt("--out"), areas = all("--area").map((a) => a.split(",").map(Number)), round = Number(opt("--round") ?? 1000), from = MAPS[opt("--map") ?? DEFAULT_MAP];
  if (!out || !areas.length || areas.some((a) => a.length !== 3 || a.some((v) => !Number.isFinite(v))) || !from || !(round >= 0)) { console.error("say --out, and --area <lon>,<lat>,<metres> at least once; --map is one of " + Object.keys(MAPS).join(", ")); process.exit(2); }
  const whole = await Bun.file(join(from, "edition.json")).json() as Edition, packs = new Packs(onDisk(from)), regions = new Map<string, Map<number, Uint8Array>>(), wanted = new Set<string>();
  for (const [lon, lat, r] of areas) { const [e, n] = national(lon!, lat!), reach = r! + round; for (let j = Math.floor((n - reach) / SQUARE); j <= Math.floor((n + reach) / SQUARE); j++) for (let i = Math.floor((e - reach) / SQUARE); i <= Math.floor((e + reach) / SQUARE); i++) wanted.add(i + "/" + j); }
  let squares = 0, roads = 0, bytes = 0;
  for (const key of wanted) {
    const [i, j] = key.split("/").map(Number) as [number, number], f = await packs.facts(i, j); if (!f) continue;
    // Its roads as they are, and what a square cannot be packed without; no house, area, line, deck or thing.
    const only: Facts = { i: f.i, j: f.j, classes: f.classes, towns: f.towns, houses: [], roads: f.roads, decks: [], areas: [], lines: [], things: [] }, b = pack(only), { name, at } = regionOf(i, j);
    let region = regions.get(name); if (!region) regions.set(name, region = new Map()); region.set(at, b); squares++; roads += f.roads.length; bytes += b.length;
  }
  mkdirSync(out, { recursive: true }); const files: Record<string, string> = {};
  for (const [name, region] of [...regions].sort(([a], [b]) => a < b ? -1 : 1)) { const file = await bind(region); await Bun.write(join(out, `${name}.facts`), file); files[`${name}.facts`] = hex(file); }
  // The list says what it is cut from; whoever reads an edition reads `form`, `west` and `files`.
  const edition: Edition & { cut: string } = { made: whole.made, trial: whole.trial, licence: whole.licence, sources: whole.sources, west: whole.west, form: whole.form, squares, files, cut: `the roads alone of ${squares} squares of ${REGION} km regions, round ${areas.map((a) => a.join(",")).join(" and ")} (lon, lat, metres) and ${round} m more` };
  await Bun.write(join(out, "edition.json"), JSON.stringify(edition, null, 1) + "\n");
  console.log(JSON.stringify({ out, squares, roads, "kB as numbers": Math.round(bytes / 1000), files: Object.keys(files) }));
}
