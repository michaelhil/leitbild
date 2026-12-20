// Cuts a small edition out of a big one, for the browser check of the page (../check-page.ts): a square, the eight round it and the coarse heights under them.
//   bun worlds/norway/bake/small.ts <edition> <heights, z/x/y.webp> <i> <j> <out folder>
// To be run again when the form of the facts changes (../facts.ts VERSION): the page then refuses the small edition as it would any old one.
import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs"; import { join } from "node:path";
import { HALF, mercator } from "../../../packages/ground/frame.ts"; import { SIDE } from "../facts.ts"; import { bindRoads, isDriven, Packs, regionOf, REGION, type Edition } from "../packs.ts";
/** The level of the heights kept: cells of 10 m, so that four tiles reach 2.4 km to every side. Where a finer tile is missing, the page goes to a coarser one. */
const LEVEL = 12, LENGTHS = REGION * REGION;
const [from, heights, a, b, out] = process.argv.slice(2), I = Number(a), J = Number(b); if (!from || !heights || !out || !Number.isInteger(I) || !Number.isInteger(J)) { console.error("usage: bun worlds/norway/bake/small.ts <edition> <heights> <i> <j> <out folder>"); process.exit(2); }
const squares = [-1, 0, 1].flatMap((dj) => [-1, 0, 1].map((di): [number, number] => [I + di, J + dj])); rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
// the squares' own bytes as they are, in files of the same names (../packs.ts: the lengths, then the squares)
for (const name of new Set(squares.flatMap(([i, j]) => [".facts", ".forest"].map((k) => regionOf(i, j).name + k)))) {
  if (!existsSync(join(from, name))) continue; const big = await Bun.file(join(from, name)).bytes(), had = new DataView(big.buffer, big.byteOffset), lengths = new Uint32Array(LENGTHS), parts: Uint8Array[] = []; let at = LENGTHS * 4;
  for (let k = 0; k < LENGTHS; k++) { const l = had.getUint32(k * 4, true); if (squares.some(([i, j]) => { const r = regionOf(i, j); return r.at === k && name.startsWith(r.name + "."); })) { lengths[k] = l; parts.push(big.subarray(at, at + l)); } at += l; }
  await Bun.write(join(out, name), new Blob([lengths, ...parts] as BlobPart[]));
}
const packs = new Packs(async (f, s, e) => existsSync(join(out, f)) ? Bun.file(join(out, f)).slice(s, e).bytes() : undefined), driven: [number, number][] = []; for (const [i, j] of squares) if ((await packs.roads(i, j)).some(isDriven)) driven.push([i, j]);
await Bun.write(join(out, "roads.bin"), await bindRoads(driven)); await Bun.write(join(out, "names.json"), JSON.stringify({ counties: [], municipalities: [], places: [] }));
const e = await Bun.file(join(from, "edition.json")).json() as Edition; await Bun.write(join(out, "edition.json"), JSON.stringify({ ...e, trial: false, squares: squares.length, files: {}, middle: [(I + .5) * SIDE, (J + .5) * SIDE] }, null, 1) + "\n");
const [x, y] = mercator((I + .5) * SIDE, (J + .5) * SIDE), k = 2 ** LEVEL / (2 * HALF), X = Math.round((x + HALF) * k), Y = Math.round((HALF - y) * k);
for (const [u, v] of [[X - 1, Y - 1], [X, Y - 1], [X - 1, Y], [X, Y]] as const) { const to = join(out, "heights", String(LEVEL), String(u)); mkdirSync(to, { recursive: true }); copyFileSync(join(heights, String(LEVEL), String(u), v + ".webp"), join(to, v + ".webp")); }
console.log(`${squares.length} squares, ${driven.length} with a road to begin on`);
