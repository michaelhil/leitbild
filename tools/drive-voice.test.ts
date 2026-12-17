// The operator's breath (viewer/src/drive-voice.ts), judged by numbers: each take is played by say() into an offline audio context in a headless, muted
// browser, as the drive plays it, and measured: how long it lasts, how loud it gets, that it neither begins nor ends with a click, that it is coloured like
// a man's "s", and that no two plays are the same.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TAKES } from "../viewer/src/drive-voice.ts";
import { Browser, type Page } from "./render.ts";

/** Samples a second; when the take is told to begin, s; the loudest a breath may be (drive-voice.ts: 6 dB under the hardest blow). */
const RATE = 48000, WHEN = .1, CEILING = .075;
const dir = mkdtempSync(join(tmpdir(), "synergon-voice-")), entry = join(dir, "entry.ts"); let browser: Browser, page: Page;
writeFileSync(entry, `import { say, TAKES } from ${JSON.stringify(join(import.meta.dir, "../viewer/src/drive-voice.ts"))};
/** One second of take i, begun at ${WHEN} s, with chance from a seed; how long say() said it lasts, and the samples (base64 of 32-bit floats). */
window.play = async (i, seed) => {
  const ctx = new OfflineAudioContext(1, ${RATE}, ${RATE}); let s = seed; const lasts = say(ctx, ctx.destination, ${WHEN}, TAKES[i], () => (s = s * 16807 % 2147483647) / 2147483647);
  const d = (await ctx.startRendering()).getChannelData(0), url = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(new Blob([d])); });
  return [lasts, url.slice(url.indexOf(",") + 1)];
};`);
beforeAll(async () => {
  const made = await Bun.build({ entrypoints: [entry], target: "browser", format: "iife" }); if (!made.success) throw new Error(made.logs.join("\n"));
  browser = await Browser.launch(); page = await browser.page("data:text/html,<body>"); await page.evaluate(await made.outputs[0]!.text() + ";0");
}, 30_000);
afterAll(async () => { await browser?.close(); rmSync(dir, { recursive: true, force: true }); });

const kept = new Map<string, { lasts: number; d: Float32Array }>(), floats = (b64: string): Float32Array => new Float32Array(Uint8Array.from(Buffer.from(b64, "base64")).buffer);
/** Take i played with chance from this seed, rendered once. */
async function play(i: number, seed: number) {
  const key = `${i} ${seed}`; if (!kept.has(key)) { const [lasts, b64] = await page.evaluate(`play(${i}, ${seed})`) as [number, string]; kept.set(key, { lasts, d: floats(b64) }); }
  return kept.get(key)!;
}
const at = (s: number) => Math.round(s * RATE), peak = (d: Float32Array) => d.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
const jump = (d: Float32Array, a: number, b: number) => { let m = 0; for (let i = Math.max(1, at(a)); i < at(b); i++) m = Math.max(m, Math.abs(d[i]! - d[i - 1]!)); return m; };
const level = (d: Float32Array, a: number, b: number) => 10 * Math.log10(d.subarray(at(a), at(b)).reduce((s, x) => s + x * x, 0) / (at(b) - at(a)) + 1e-30);
/** Power at these frequencies over a piece of the sound, summed over windows of 1024 samples. */
const spectrum = (d: Float32Array, a: number, b: number, hz: number[]) => { const n = 1024, p = hz.map(() => 0);
  for (let s = at(a); s + n <= at(b); s += n / 2) hz.forEach((f, j) => { let x = 0, y = 0; for (let i = 0; i < n; i++) { const w = d[s + i]! * (1 - Math.cos(2 * Math.PI * i / n)), q = 2 * Math.PI * f * i / RATE; x += w * Math.cos(q); y += w * Math.sin(q); } p[j]! += x * x + y * y; });
  return p; };
const SEEDS = [11, 23, 37, 41, 53, 67, 79, 97];

test("each take lasts as long as say() says, as long as a breath: silent before it begins and after it ends", async () => {
  for (const [i, take] of TAKES.entries()) for (const seed of SEEDS.slice(0, 4)) {
    const { lasts, d } = await play(i, seed); expect(lasts).toBeWithin(.25, .75); if (take.id === "breath-plain") expect(lasts).toBeWithin(.35, .6); // the wiki: about 0.45 s
    expect(peak(d.subarray(0, at(WHEN)))).toBe(0); expect(peak(d.subarray(at(WHEN + lasts) + 1))).toBe(0); expect(level(d, WHEN + lasts - .1, WHEN + lasts - .05)).toBeGreaterThan(-90);
  }
}, 60_000);
test("at its loudest it stays in the background, and is heard", async () => {
  for (const i of TAKES.keys()) for (const seed of SEEDS) expect(peak((await play(i, seed)).d)).toBeWithin(.06, CEILING + 1e-6);
}, 60_000);
test("nothing clicks: where it begins and ends no step between two samples is larger than inside it; it begins with the teeth parting", async () => {
  for (const i of TAKES.keys()) for (const seed of SEEDS.slice(0, 4)) {
    const { lasts, d } = await play(i, seed), end = WHEN + lasts, inside = jump(d, WHEN + .03, end - .05);
    // as for every other sound of the drive (tools/drive-sound.test.ts); the "ts" is a sound of its own, so its steps may be as large as the hiss's (at most 1.03 times in 450 plays)
    expect(jump(d, WHEN - .01, WHEN + .005) / inside).toBeLessThan(1.25); expect(jump(d, end - .02, end + .01) / inside).toBeLessThan(1.25);
    expect(level(d, WHEN, WHEN + .005) - level(d, WHEN + .006, WHEN + .012)).toBeGreaterThan(2); // the "ts" stands out from what follows it (at least 3 dB in 450 plays)
  }
}, 60_000);
test("it is coloured like a man's \"s\": strongest between 4 and 6.4 kHz, little below 1.5 kHz, and the hiss rises as the air gets faster", async () => {
  const hz = Array.from({ length: 46 }, (_, i) => 500 + 250 * i), centre = (p: number[]) => p.reduce((s, v, i) => s + v * hz[i]!, 0) / p.reduce((s, v) => s + v, 0);
  for (const [i, take] of TAKES.entries()) {
    const early = hz.map(() => 0), late = hz.map(() => 0), held = .8 * take.breath.hold;
    for (const seed of SEEDS.slice(0, 6)) { const { d } = await play(i, seed); spectrum(d, WHEN + .01, WHEN + .06, hz).forEach((v, j) => early[j]! += v); spectrum(d, WHEN + held - .07, WHEN + held, hz).forEach((v, j) => late[j]! += v); }
    // the strongest kilohertz, so a single frequency's chance does not decide
    const band = late.map((_, j) => late.slice(Math.max(0, j - 2), j + 2).reduce((s, v) => s + v, 0)), top = hz[band.indexOf(Math.max(...band))]!;
    expect(top).toBeWithin(4000, 6400);
    expect(10 * Math.log10(late.filter((_, j) => hz[j]! < 1500).reduce((s, v) => s + v, 0) / late.reduce((s, v) => s + v, 0))).toBeLessThan(-25);
    expect(centre(late) - centre(early)).toBeGreaterThan(50);
  }
}, 60_000);
test("no two plays are the same, though the same chance gives the same breath", async () => {
  for (const i of TAKES.keys()) {
    const a = (await play(i, SEEDS[0]!)), b = (await play(i, SEEDS[1]!)), again = await page.evaluate(`play(${i}, ${SEEDS[0]}).then(([, b]) => b)`) as string;
    expect(floats(again)).toEqual(a.d);
    let ab = 0, aa = 0, bb = 0; for (let j = 0; j < a.d.length; j++) { ab += a.d[j]! * b.d[j]!; aa += a.d[j]! ** 2; bb += b.d[j]! ** 2; }
    expect(Math.abs(ab / Math.sqrt(aa * bb))).toBeLessThan(.2); expect(a.lasts).not.toBe(b.lasts);
  }
}, 60_000);
