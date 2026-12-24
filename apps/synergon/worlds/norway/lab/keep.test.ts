import { expect, test } from "bun:test"; import { mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { join, relative, resolve } from "node:path";
import { pack, unpack } from "../pack.ts"; import { keptScenery } from "./serve.ts";
const WORLD = join(import.meta.dir, "..");

test("a builder's word comes back exactly, what JSON cannot say and arrays cut from a larger buffer too", () => {
  const word = { opened: { i: 3, bed: { steps: new Float32Array([1.5, -0, NaN]).subarray(1), base: -0 }, line: [[1, 2.25], [Infinity, NaN]], half: new Uint16Array([7]), none: new Uint8Array(0), left: undefined, deep: [null, true, "æ\"\\"] } };
  const b = pack(word), back = unpack(b.buffer) as typeof word; expect(back).toStrictEqual(word); expect(Object.is(back.opened.bed.base, -0)).toBe(true); expect("left" in back.opened).toBe(true); expect(back.opened.bed.steps.buffer.byteLength).toBe(8);
  expect(() => pack({ a: new Map() })).toThrow("cannot be kept"); expect(() => pack({ $: 1 })).toThrow("cannot be kept");
});
test("another builder script has another name, and so has another start, however long; what was handed in comes back, what was not is no content; the build longest unused goes first", async () => {
  const dir = mkdtempSync(join(tmpdir(), "norway-lab-scenery-")); try {
    const k = keptScenery(dir), at = k.of("a"); expect(k.of("b")).not.toBe(at); expect(k.of("a")).toBe(at); const start = async (body: string) => (await k.answer(at, new Request("http://x/", { method: "POST", body }))).text(), line = "9".repeat(1e6), name = await start(line); expect(name).toMatch(/^[0-9a-f]{16}$/); expect(await start(line)).toBe(name); expect(await start(line + "8")).not.toBe(name);
    const p = `${at}/${name}/3_4_0_1_2`;
    expect((await k.answer(p, new Request("http://x/"))).status).toBe(204); expect((await k.answer(p, new Request("http://x/", { method: "PUT", body: "abc" }))).status).toBe(204); const r = await k.answer(p, new Request("http://x/")); expect([r.status, await r.text()]).toEqual([200, "abc"]);
    expect((await k.answer(`${at}/map/edition.json`, new Request("http://x/"))).status).toBe(404); expect(k.count).toEqual({ served: 1, kept: 1 });
    mkdirSync(join(dir, "old/m"), { recursive: true }); writeFileSync(join(dir, "old/m/1_1"), "abcd"); utimesSync(join(dir, "old/m"), 1, 1); keptScenery(dir, 5); expect(readdirSync(dir)).toEqual([at.slice(6)]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test("a builder reads no setting that changes what it makes: only how many height tiles it holds and how much is kept", async () => {
  const r = await Bun.build({ entrypoints: [join(WORLD, "builder.ts")], target: "browser", format: "esm", metafile: true, external: ["three", "three/*"] } as Bun.BuildConfig) as unknown as { metafile: { inputs: Record<string, unknown> } }, files = Object.keys(r.metafile.inputs).map((f) => resolve(process.cwd(), f)).filter((f) => f.endsWith(".ts") && relative(WORLD, f) !== "settings.ts");
  expect(files.length).toBeGreaterThan(10); const read = new Set<string>(); for (const f of files) for (const m of (await Bun.file(f).text()).matchAll(/\bsettings(?:\.(?!ts\b)(\w+)|\[)/g)) read.add(m[1] ?? "[…]"); expect([...read]).toEqual(["heightTiles", "keepMost"]);
});
