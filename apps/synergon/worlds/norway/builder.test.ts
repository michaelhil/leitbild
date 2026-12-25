import { expect, test } from "bun:test"; import { join } from "node:path"; import { madeTile } from "../../packages/ground/made-tiles.ts"; import type { Told } from "./builder.ts"; import { part } from "./serve.ts";
const FIX = join(import.meta.dir, "fixtures"), sea = madeTile(0, 0, 0, () => 0);
/** A builder beside this test, reading the small edition (./fixtures) from a server of its own; beyond the fixtures' heights lies the sea. `kept`: it stands behind the lab's keeping, which keeps there. */
async function builder(kept?: Map<string, Uint8Array>) {
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", async fetch(q) { const p = new URL(q.url).pathname; if (p === "/keep") return new Response("start"); if (p.startsWith("/keep/")) { const n = p.split("/").at(-1)!; if (q.method === "PUT") kept!.set(n, new Uint8Array(await q.arrayBuffer())); return new Response(kept!.get(n) as BodyInit, { status: kept!.has(n) ? 200 : 204 }); } if (p.startsWith("/facts/")) return part(join(FIX, p.slice(7)), q); const tile = join(FIX, "heights", p.slice(9)); return Bun.file(tile).size ? part(tile, q) : new Response(sea as BodyInit); } });
  const base = `http://127.0.0.1:${server.port}`, w = new Worker(new URL(kept ? "./lab/builder.ts" : "./builder.ts", import.meta.url).href, kept && { preload: [`data:text/javascript,globalThis.KEEP="${base}/keep"`] });
  const ask = (m: unknown, done: (t: Told) => boolean) => new Promise<Told>((ok, fail) => { const on = ({ data }: MessageEvent<Told>) => { if ("failed" in data) fail(new Error(data.failed)); else if (done(data)) { w.removeEventListener("message", on); ok(data); } }; w.addEventListener("message", on); w.postMessage(m); });
  w.postMessage({ start: { facts: base + "/facts", heights: base + "/heights", level: 12 } });
  return { ask, end: () => { w.terminate(); server.stop(true); } };
}
// 295/6660, a town of the fixtures: palette "south", houses of the region "east". 295/7400 lies north of 65°: palette "north". Far pieces are the quickest.
test("a piece has the colours of its own square, also when its builder has made a square of another region since", async () => {
  const b = await builder(), A: [number, number] = [295, 6660], opened = (t: Told) => "opened" in t || "left" in t;
  try {
    const pieces = async () => { const out: string[] = []; for (let k = 0; k < 64; k++) { const t = await b.ask({ piece: [...A, k % 8, Math.floor(k / 8), 0] }, (t) => "piece" in t); if ("piece" in t) out.push(JSON.stringify(t.piece, (key, v) => key === "ms" ? 0 : ArrayBuffer.isView(v) ? Array.from(v as Uint8Array) : v)); } return out; };
    await b.ask({ open: A }, opened); const own = await pieces();
    await b.ask({ open: [295, 7400] }, opened); const after = await pieces();
    expect(after.filter((p, k) => p !== own[k]).length).toBe(0);
  } finally { b.end(); }
}, 60_000);
// what is kept is exact: a square, a piece of it, and a piece first asked for after the square came back as kept (its plan is made from what was kept) are what a builder that keeps nothing makes
test("a kept square and its pieces are the same to the last bit, also a piece nobody had asked for", async () => {
  const kept = new Map<string, Uint8Array>(), A: [number, number] = [295, 6660], text = (t: Told) => JSON.stringify(t, (key, v) => key === "ms" ? 0 : ArrayBuffer.isView(v) ? Array.from(v as Uint8Array) : v);
  const run = async (keep: boolean, pieces: [number, number, number][]) => { const b = await builder(keep ? kept : undefined); try { const out = [text(await b.ask({ open: A }, (t) => "opened" in t))]; for (const p of pieces) out.push(text(await b.ask({ piece: [...A, ...p] }, (t) => "piece" in t))); const names = [A.join("_"), A.join("_") + "_made", ...pieces.map((p) => [...A, ...p].join("_"))], until = Date.now() + 20_000; while (keep && !names.every((n) => kept.has(n))) { if (Date.now() > until) throw new Error("not kept after 20 s: " + names.filter((n) => !kept.has(n)).join(", ")); await Bun.sleep(5); } return out; } finally { b.end(); } };
  const [plain, first] = await Promise.all([run(false, [[3, 3, 0], [4, 3, 2]]), run(true, [[3, 3, 0]])]); expect(first).toEqual(plain.slice(0, 2)); expect([...kept.keys()].sort()).toEqual(["295_6660", "295_6660_3_3_0", "295_6660_made"]);
  const again = await run(true, [[3, 3, 0], [4, 3, 2]]); expect(again.map((t, k) => t === plain[k])).toEqual([true, true, true]); expect(kept.has("295_6660_4_3_2")).toBe(true);
}, 60_000);
