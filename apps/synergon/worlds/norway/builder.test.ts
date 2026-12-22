import { expect, test } from "bun:test"; import { join } from "node:path"; import { madeTile } from "../../packages/ground/made-tiles.ts"; import type { Told } from "./builder.ts"; import { part } from "./serve.ts";
const FIX = join(import.meta.dir, "fixtures"), sea = madeTile(0, 0, 0, () => 0);
/** A builder beside this test, reading the small edition (./fixtures) from a server of its own; beyond the fixtures' heights lies the sea. */
async function builder() {
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch(q) { const p = new URL(q.url).pathname; if (p.startsWith("/facts/")) return part(join(FIX, p.slice(7)), q); const tile = join(FIX, "heights", p.slice(9)); return Bun.file(tile).size ? part(tile, q) : new Response(sea as BodyInit); } });
  const w = new Worker(new URL("./builder.ts", import.meta.url).href), base = `http://127.0.0.1:${server.port}`;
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
