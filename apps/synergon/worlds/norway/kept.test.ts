import { expect, test } from "bun:test"; import type { Ask, Start, Told } from "./builder.ts"; import { keeping, type Own, type Store } from "./kept.ts"; import { browserStore, type Browser } from "./store.ts"; import { settings } from "./settings.ts";
const START = { facts: "f", heights: "h", level: 15, keep: "builder.0123456789.js {}" } as Start, tick = () => new Promise((r) => setTimeout(r, 5));
/** A builder that only says what it was asked, behind the keeping; what the page hears of it. */
function worker(store: (s: Start) => Store | undefined | Promise<Store | undefined>) {
  const did: string[] = [], heard: Told[] = [], held = new Set<string>(), own: Own = { onmessage: null, postMessage: (m) => { heard.push(m as Told); } }, word = (i: number, j: number) => ({ place: { i, j, trees: [[1, .1]] }, bed: new Int16Array([i, j]), onto: new Map([["a", [{ y: 1 }]]]) });
  own.onmessage = async ({ data }) => {
    if ("open" in data) { const [i, j] = data.open; did.push((data.from ? "plan " : "make ") + data.open); await tick(); held.add(i + "/" + j); if (data.from) { expect(data.from as unknown).toEqual(word(i, j)); return; } data.made?.(word(i, j) as never); own.postMessage({ opened: { i, j, bed: { steps: new Int16Array([i, j]), base: 0 } } }); }
    else if ("piece" in data) { const [i, j, a, b, level] = data.piece; if (!held.has(i + "/" + j)) throw new Error("not open"); did.push("draw " + data.piece); own.postMessage({ i, j, piece: { i: a, j: b, level, parts: {}, tufts: new Float32Array([a, b]) } }); }
    else if ("close" in data) { held.delete(data.close.join("/")); did.push("close " + data.close); } };
  keeping(own, store); const ask = async (m: Ask) => { await own.onmessage!({ data: m }); }; return { did, heard, ask };
}
/** A browser's store in memory, as much of it as ./store.ts asks of; `room`: bytes it takes. */
function memory(room = Infinity) {
  const all = new Map<string, Map<string, { b: ArrayBuffer; h: [string, string][] }>>(), size = () => [...all.values()].reduce((s, c) => s + [...c.values()].reduce((n, e) => n + e.b.byteLength, 0), 0), at = { now: 0 };
  const caches = { keys: async () => [...all.keys()], delete: async (n: string) => all.delete(n), match: async (u: string, o: { cacheName: string }) => { const e = all.get(o.cacheName)?.get(u); return e && new Response(e.b.slice(0), { headers: e.h }); },
    open: async (n: string) => ({ put: async (u: string, r: Response) => { const b = await r.arrayBuffer(); if (size() + b.byteLength > room) throw new DOMException("no room", "QuotaExceededError"); if (!all.has(n)) all.set(n, new Map()); all.get(n)!.set(u, { b, h: [...r.headers] }); } }) };
  return { at, squares: () => [...all.keys()].map((n) => n.split("/").at(-1)), size, browser: (agent = "one"): Browser => ({ caches: caches as unknown as CacheStorage, used: async () => size(), now: () => at.now, agent }) };
}
const day = 864e5, open = async (m: ReturnType<typeof memory>, s = START, agent?: string) => { const said: string[] = [], store = await browserStore(s, (w) => said.push(w), () => m.browser(agent)); return { said, store: store! }; };
const some = (n: number) => new Uint8Array(n);

test("what was made is handed on as it was made, and a new piece of a kept square costs its plan alone, once", async () => {
  const m = memory(), first = worker((s) => browserStore(s, () => {}, () => m.browser())); await first.ask({ start: START }); await first.ask({ open: [3, 4] }); await first.ask({ piece: [3, 4, 0, 1, 2] }); await tick(); expect(first.did).toEqual(["make 3,4", "draw 3,4,0,1,2"]);
  const again = worker((s) => browserStore(s, () => {}, () => m.browser())); await again.ask({ start: START }); await again.ask({ open: [3, 4] }); await again.ask({ piece: [3, 4, 0, 1, 2] }); expect(again.did).toEqual([]); expect(again.heard).toEqual(first.heard);
  await Promise.all([again.ask({ piece: [3, 4, 5, 5, 0] }), again.ask({ piece: [3, 4, 6, 5, 0] })]); expect(again.did).toEqual(["plan 3,4", "draw 3,4,5,5,0", "draw 3,4,6,5,0"]); expect(again.heard.filter((t) => "opened" in t).length).toBe(1);
  await again.ask({ close: [3, 4] }); expect(again.did.at(-1)).toBe("close 3,4");
});
test("a kept square whose maker's word is gone is made again whole, and the page is told of it once", async () => {
  const kept = new Map<string, Uint8Array>(), store: Store = { read: async (n) => kept.get(n)?.slice().buffer, write: (n, b) => { kept.set(n, b); } }, first = worker(() => store); await first.ask({ start: START }); await first.ask({ open: [3, 4] }); expect([...kept.keys()]).toEqual(["3_4_made", "3_4"]); kept.delete("3_4_made");
  const again = worker(() => store); await again.ask({ start: START }); await again.ask({ open: [3, 4] }); await again.ask({ piece: [3, 4, 0, 0, 0] }); expect(again.did).toEqual(["make 3,4", "draw 3,4,0,0,0"]); expect(again.heard.filter((t) => "opened" in t).length).toBe(1);
});
test("where nothing is kept everything is made, in the order it was asked for", async () => {
  const w = worker(() => undefined); w.ask({ start: START }); w.ask({ open: [1, 1] }); await tick(); await tick(); await w.ask({ piece: [1, 1, 0, 0, 0] }); await w.ask({ close: [1, 1] }); expect(w.did).toEqual(["make 1,1", "draw 1,1,0,0,0", "close 1,1"]);
});
test("a square eight days old is made again; another map, builder or browser finds nothing, and the old goes", async () => {
  const m = memory(), a = await open(m); a.store.write("1_1", some(5)); await tick(); expect((await a.store.read("1_1"))!.byteLength).toBe(5); m.at.now = 8 * day; expect(await a.store.read("1_1")).toBeUndefined(); expect(m.squares()).toEqual([]);
  a.store.write("2_2", some(5)); await tick(); const other = await open(m, { ...START, places: [] }); await tick(); expect(await other.store.read("2_2")).toBeUndefined(); expect(m.squares()).toEqual(["2_2"]);   // another start of the same builder leaves it
  await open(m, START, "two"); await tick(); expect(m.squares()).toEqual([]); expect(a.said).toEqual(["on"]);
});
test("over the cap the square made longest ago goes whole, never the one being kept", async () => {
  const was = settings.keepMost; settings.keepMost = 25e-9; try { const m = memory(), { store, said } = await open(m); for (const [k, n] of ["1_1", "2_2", "3_3"].entries()) { m.at.now = k + 1; store.write(n, some(8)); store.write(n + "_0_0_1", some(1)); await tick(); } expect(m.squares()).toEqual(["2_2", "3_3"]); store.write("4_4", some(40)); await tick(); expect(m.squares()).toEqual(["4_4"]); expect(said).toEqual(["on", "full"]); } finally { settings.keepMost = was; }
});
test("a browser that refuses says so once and nothing more is asked of it; short of room, the oldest goes first", async () => {
  const m = memory(20), { store, said } = await open(m); store.write("1_1", some(15)); await tick(); m.at.now = 1; store.write("2_2", some(15)); await tick(); expect(m.squares()).toEqual(["2_2"]); expect(said).toEqual(["on", "full"]); store.write("3_3", some(50)); store.write("3_3_made", some(50)); await tick(); expect(said).toEqual(["on", "full", "refused: no room"]);
  const none: string[] = []; expect(await browserStore(START, (w) => none.push(w), () => { throw new Error("no store here"); })).toBeUndefined(); expect(await browserStore({ ...START, keep: undefined }, (w) => none.push(w))).toBeUndefined(); expect(none).toEqual(["refused: no store here", "off"]);
});
test("the far land is asked of the builder itself, whether scenery is kept or not", async () => {
  for (const store of [undefined, { read: async () => undefined, write: () => {} } satisfies Store]) { const own: Own = { onmessage: null, postMessage: () => {} }, asked: Ask[] = []; own.onmessage = ({ data }) => { asked.push(data); }; keeping(own, () => store); await own.onmessage!({ data: { start: START } }); await own.onmessage!({ data: { land: [250_000, 6_700_000], out: 35_000, few: false } }); expect(asked.at(-1)).toEqual({ land: [250_000, 6_700_000], out: 35_000, few: false }); }
});
