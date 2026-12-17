// Is the ground the same to the last bit in every engine? Bun works out heights and positions, then headless Chrome, WebKit and
// Firefox do the same from the same files; every 64-bit number is compared.
//   bun packages/ground/bits.ts <folder of z/x/y.webp> [more folders] [--out numbers.json]
// Points: 10,000 places over all of Norway's grid (position, and a scene's metres to the grid and back); 10,000 heights in the folders' tiles, one in five within half a
// point of a tile's edge; and 2,000 from one level finer than the folders have, which come from the coarser level.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { A_PLACE, answers, type Asked } from "./bits-work.ts";
import { HALF, lonLat, national } from "./frame.ts";
import { ACROSS } from "./webp.ts";

const args = process.argv.slice(2), o = args.indexOf("--out"), to = o < 0 ? undefined : args.splice(o, 2)[1], folders = args;
if (!folders.length) throw new Error("usage: bun packages/ground/bits.ts <folder of z/x/y.webp> [more folders] [--out numbers.json]");
let seed = 20261217; const chance = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
const asked: Asked = { places: Array.from({ length: 10_000 }, () => [-120_000 + chance() * 1_270_000, 6_400_000 + chance() * 1_580_000]), areas: [] };
// the tiles whose eight neighbours are there too, so that a point at their edge has ground on both sides
const inner: { z: number; x: number; y: number }[][] = folders.map((f) => readdirSync(f).filter((z) => /^\d+$/.test(z)).flatMap((z) => {
  const all = new Set(readdirSync(join(f, z)).flatMap((x) => readdirSync(join(f, z, x)).map((y) => `${x}/${parseInt(y)}`)));
  return [...all].map((t) => t.split("/").map(Number) as [number, number]).filter(([x, y]) => [-1, 0, 1].every((a) => [-1, 0, 1].every((b) => all.has(`${x + a}/${y + b}`)))).map(([x, y]) => ({ z: +z, x, y }));
}));
const EACH = 500, spots = 20;
for (let i = 0; i < spots + 4; i++) {
  const finer = i >= spots, tiles = inner[i % folders.length]!, t = tiles[Math.floor(chance() * tiles.length)]!, m = 2 * HALF / (ACROSS * 2 ** t.z), points: number[][] = [];
  for (let q = 0; q < EACH; q++) {
    let x = chance() * ACROSS, y = chance() * ACROSS; if (q % 5 === 0) { const near = chance() * .5 + (chance() < .5 ? 0 : ACROSS - .5); if (chance() < .5) x = near; else y = near; }
    points.push(national(...lonLat((t.x * ACROSS + x) * m - HALF, HALF - (t.y * ACROSS + y) * m)));
  }
  const es = points.map((p) => p[0]!), ns = points.map((p) => p[1]!);
  asked.areas.push({ area: [Math.min(...es), Math.min(...ns), Math.max(...es), Math.max(...ns)], z: t.z + (finer ? 1 : 0), points });
}

const built = await Bun.build({ entrypoints: [join(import.meta.dir, "bits-page.ts")], target: "browser", format: "esm" }); if (!built.success) throw new Error(built.logs.join("\n"));
const script = await built.outputs[0]!.text(); let got: Float64Array | undefined;
const server = Bun.serve({ port: 0, hostname: "127.0.0.1", maxRequestBodySize: 1 << 27, async fetch(q) {
  const p = new URL(q.url).pathname, tile = p.match(/^\/tiles\/(\d+)\/(\d+)\/(\d+)\.webp$/);
  if (tile) { const f = folders.map((d) => join(d, tile[1]!, tile[2]!, tile[3]! + ".webp")).find((x) => existsSync(x)); return f ? new Response(Bun.file(f)) : new Response("none", { status: 404 }); }
  if (p === "/page.js") return new Response(script, { headers: { "content-type": "text/javascript" } });
  if (p === "/asked.json") return Response.json(asked);
  if (p === "/answers") { got = new Float64Array(await q.arrayBuffer()); return new Response("thanks"); }
  return new Response("<!doctype html><title>bits</title><script type=module src=/page.js></script>", { headers: { "content-type": "text/html" } });
} });
const url = `http://127.0.0.1:${server.port}`, t0 = performance.now(), truth = await answers(asked, url + "/tiles"), here = new BigUint64Array(truth.buffer);
const positions = asked.places.length * A_PLACE, heights = truth.length - positions, report: any = { made: new Date().toISOString(), folders: folders.length, positions, heights, not_a_number: truth.filter((v) => !Number.isFinite(v)).length, bun: { version: Bun.version, ms: Math.round(performance.now() - t0) }, engines: {} };
let bad = report.not_a_number;
const { chromium, firefox, webkit } = await import("playwright"); const { findChrome } = await import("../../tools/render.ts");
for (const [name, kind] of Object.entries({ chrome: chromium, webkit, firefox })) {
  got = undefined; const b = await kind.launch({ headless: true, ...(name === "chrome" ? { args: ["--mute-audio"], executablePath: findChrome() } : {}) });
  try {
    const page = await b.newPage(); await page.goto(url); await page.waitForFunction("window.done !== undefined || window.failed", null, { timeout: 180_000 });
    const failed = await page.evaluate("window.failed || null"); if (failed) throw new Error(`${name}: ${failed}`);
    const there = new BigUint64Array(got!.buffer), count = (from: number, until: number) => { let d = 0; for (let i = from; i < until; i++) if (there[i] !== here[i]) d++; return d; };
    const e = { version: b.version(), ms: await page.evaluate("window.done"), numbers: there.length, positions_differ: count(0, positions), heights_differ: count(positions, truth.length) };
    report.engines[name] = e; bad += e.positions_differ + e.heights_differ + Math.abs(there.length - truth.length); console.log(name, JSON.stringify(e));
  } finally { await b.close(); }
}
server.stop(true); console.log(JSON.stringify(report)); if (to) await Bun.write(to, JSON.stringify(report, null, 1));
console.log(bad ? `NOT the same: ${bad} numbers differ or are missing` : `the same to the last bit: ${truth.length} numbers in ${1 + Object.keys(report.engines).length} engines`); process.exit(bad ? 1 : 0);
