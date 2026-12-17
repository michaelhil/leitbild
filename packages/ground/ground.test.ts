import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import * as own from "./exact.ts";
import { HALF, lonLat, mercator, national, patches } from "./frame.ts";
import { Heights, type Tiles } from "./heights.ts";
import { madeTile } from "./made-tiles.ts";
import { heightsOf } from "./webp.ts";

/** The same numbers every time, spread evenly from 0 to 1. */
const chance = (seed: number) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
const near = (a: number, b: number, within: number) => { if (!(Math.abs(a - b) <= within)) throw new Error(`${a} is not within ${within} of ${b}`); };
// Norway in national metres, with the sea and the border land a horizon needs.
const [W, S, E, N] = [-120_000, 6_400_000, 1_150_000, 7_980_000];

test("own sine, logarithm and the rest agree with the engine's to the last digits", () => {
  const r = chance(1);
  for (let i = 0; i < 20_000; i++) {
    const a = r() * 24 - 12, [s, c] = own.sinCos(a); near(s, Math.sin(a), 4e-16); near(c, Math.cos(a), 4e-16);
    const b = r() * 6 - 3; near(own.exp(b) / Math.exp(b), 1, 1e-15); near(own.atan(b), Math.atan(b), 5e-16); near(own.asinh(b), Math.asinh(b), 1e-15); near(own.tanh(b), Math.tanh(b), 1e-15);
    const p = r() * 40 + .01; near(own.log(p), Math.log(p), 1e-15); near(own.atanh(p / 41), Math.atanh(p / 41), 4e-15);
  }
});

test("national metres and Web Mercator metres: the known formulas, everywhere in Norway, within a tenth of a millimetre", () => {
  const r = chance(2);
  for (let i = 0; i < 5_000; i++) {
    const lon = 4 + r() * 28, lat = 57.5 + r() * 14, [e, n] = national(lon, lat), [x, y] = mercator(e, n), [lo, la] = lonLat(x, y);
    near(x, 6378137 * lon * Math.PI / 180, 1e-4); near(y, 6378137 * Math.asinh(Math.tan(lat * Math.PI / 180)), 1e-4); near(lo, lon, 1e-9); near(la, lat, 1e-9);
  }
  const [e, n] = national(15, 0); near(e, 500_000, 1e-6); near(n, 0, 1e-6);   // the middle line's foot on the equator
  near(national(15, 60)[1], 6_651_411.19, .01);   // 0.9996 of the meridian arc to 60 degrees on GRS80, 6 654 072.819 m
});

test("the fast way between the two maps keeps the exact one's micrometre, and a point on a line between squares has one place", () => {
  const r = chance(3), fast = patches();
  for (let i = 0; i < 5_000; i++) { const e = W + r() * (E - W), n = S + r() * (N - S), [x, y] = mercator(e, n), m = fast(e, n); near(m[0]!, x, 1e-6); near(m[1]!, y, 1e-6); }
  const once = [...fast(262_000, 6_652_000)]; for (let i = 0; i < 100; i++) fast(W + i * 1000, S); expect([...fast(262_000, 6_652_000)]).toEqual(once);
});

test("a real height tile decodes to the heights a second decoder found", async () => {
  const dir = join(import.meta.dir, "fixtures"), [file] = readdirSync(dir).filter((f) => f.endsWith(".webp")), h = heightsOf(await Bun.file(join(dir, file!)).bytes());
  expect(h.length).toBe(512 * 512); expect(new Bun.CryptoHasher("sha256").update(h).digest("hex")).toBe("721065755836a7b2640a422dd841f62d7ff3dd8331c73ecd22a29f5c68d16b44");
});
test("a picture that is not a lossless height tile is refused", () => {
  expect(() => heightsOf(new Uint8Array(40))).toThrow("not a WebP file");
  const t = madeTile(0, 0, 0, () => 0); t[15] = 32; expect(() => heightsOf(t)).toThrow("only simple lossless WebP");
});

/** A pyramid of made ground; `finest`: below it the pyramid has no tiles. It counts what is asked of it. */
const made = (high: (x: number, y: number) => number, finest: number) => { const asked: string[] = [], tiles: Tiles = async (z, x, y) => { asked.push(`${z}/${x}/${y}`); return z > finest ? undefined : madeTile(z, x, y, high); }; return { tiles, asked }; };
const [e0, n0] = national(10, 60).map((v) => Math.round(v)) as [number, number];
const [mx, my] = mercator(e0, n0), slope = (x: number, y: number) => 200 + (x - mx) * .05 - (y - my) * .03;

test("an even slope is read back everywhere, across tile edges too", async () => {
  const { tiles } = made(slope, 15), g = new Heights(tiles), at = await g.over([e0 - 700, n0 - 700, e0 + 700, n0 + 700], 15), r = chance(4);
  for (let i = 0; i < 20_000; i++) { const e = e0 - 700 + r() * 1400, n = n0 - 700 + r() * 1400, [x, y] = mercator(e, n); near(at(e, n), slope(x, y), 1 / 256); }
}, 20_000);
test("where the finest level has no tile, the ground goes on from the coarser one without a hole", async () => {
  const { tiles, asked } = made(slope, 13), at = await new Heights(tiles).over([e0 - 300, n0 - 300, e0 + 300, n0 + 300], 15), r = chance(5);
  for (let i = 0; i < 5_000; i++) { const e = e0 - 300 + r() * 600, n = n0 - 300 + r() * 600, [x, y] = mercator(e, n); near(at(e, n), slope(x, y), 1 / 256); }
  expect(new Set(asked).size).toBe(asked.length);   // each tile is fetched once
}, 20_000);
test("two areas that overlap read the same bits in the land they share", async () => {
  const rough = (x: number, y: number) => 100 + 30 * Math.sin(x / 40) * Math.cos(y / 55), { tiles } = made(rough, 15), g = new Heights(tiles, 2);
  const [a, b] = await Promise.all([g.over([e0 - 500, n0 - 500, e0 + 100, n0 + 500], 15), g.over([e0 - 100, n0 - 500, e0 + 500, n0 + 500], 15)]), r = chance(6);
  for (let i = 0; i < 5_000; i++) { const e = e0 - 100 + r() * 200, n = n0 - 500 + r() * 1000; expect(a(e, n)).toBe(b(e, n)); }
  expect(() => a(e0 + 3000, n0)).toThrow("outside the area");
}, 20_000);
test("a fetch that fails is told, and tried again the next time", async () => {
  let broken = true; const { tiles } = made(() => 5, 15), g = new Heights(async (z, x, y) => { if (broken) throw new Error("no line"); return tiles(z, x, y); }), area = [e0, n0, e0 + 10, n0 + 10] as const;
  await expect(g.over(area, 15)).rejects.toThrow("no line"); broken = false; expect((await g.over(area, 15))(e0 + 5, n0 + 5)).toBe(5);
});
test("the world's width is the tiles' own", () => near(HALF, 20037508.342789244, 1e-8));
