// What a driver hears (viewer/src/drive-sound.ts), judged by numbers: the sound is worked out without a loudspeaker (an offline audio context) in a
// headless, muted browser, for a machine made here. Then its switch, and that nothing sounds before the first start, while it waits or afterwards.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Browser, type Page } from "./render.ts";

const dir = mkdtempSync(join(tmpdir(), "synergon-sound-")), entry = join(dir, "entry.ts"); let browser: Browser, page: Page;
writeFileSync(entry, `import { driveSound, voices } from ${JSON.stringify(join(import.meta.dir, "../viewer/src/drive-sound.ts"))};
const RATE = 48000, NAMES = ["beat", "effort", "rolls", "slips", "gravel", "knock", "horn", "back", "hum"], ALL = Object.fromEntries(NAMES.map((n) => [n, "its " + n])), cut = (d, a, b) => d.subarray(Math.round(a * RATE), Math.round(b * RATE));
/** So many seconds of sound, told 60 times a second how the run stands; nothing: it waits. */
window.sound = async (seconds, at, sounds = ALL) => {
  const ctx = new OfflineAudioContext(1, seconds * RATE, RATE), tell = voices(ctx, sounds), say = (t) => { const is = at(t); if (is !== null) tell(is && Object.fromEntries(NAMES.map((n) => ["its " + n, is[n] ?? 0]))); }; say(0);
  for (let i = 1; i < seconds * 60; i++) void ctx.suspend(i / 60).then(() => { say(i / 60); ctx.resume(); }); return (await ctx.startRendering()).getChannelData(0);
};
window.level = (d, a, b) => 10 * Math.log10(cut(d, a, b).reduce((s, x) => s + x * x, 0) / (b - a) / RATE + 1e-12);
window.peak = (d) => d.reduce((m, x) => Math.max(m, Math.abs(x)), 0); window.jump = (d, a, b) => { const c = cut(d, a, b); let m = 0; for (let i = 1; i < c.length; i++) m = Math.max(m, Math.abs(c[i] - c[i - 1])); return m; };
/** How strong one frequency is in a piece of the sound, dB. */
window.tone = (d, hertz, a, b) => { const c = cut(d, a, b); let x = 0, y = 0; c.forEach((v, i) => { const w = v * (1 - Math.cos(2 * Math.PI * i / c.length)), p = 2 * Math.PI * hertz * i / RATE; x += w * Math.cos(p); y += w * Math.sin(p); }); return 20 * Math.log10(2 * Math.hypot(x, y) / c.length + 1e-9); };
const kept = {}; Object.defineProperty(window, "localStorage", { value: { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } } });
window.made = []; const Real = AudioContext; window.AudioContext = class extends Real { constructor(...a) { super(...a); made.push(this); } };
window.start = () => { window.drive = driveSound(ALL); document.body.replaceChildren(drive.at); }; window.told = 0; window.tell = () => { clearInterval(told); told = setInterval(() => drive.hear({ "its beat": 80, "its effort": 1 }), 16); };`);
beforeAll(async () => {
  const made = await Bun.build({ entrypoints: [entry], target: "browser", format: "iife" }); if (!made.success) throw new Error(made.logs.join("\n"));
  browser = await Browser.launch(); page = await browser.page("data:text/html,<body>");
  await page.waitFor("location.protocol === 'data:' && document.readyState === 'complete'", "the empty page");   // on a busy Mac the tab still shows about:blank, and a script put there is lost
  await page.evaluate(await made.outputs[0]!.text() + ";0");
}, 30_000);
afterAll(async () => { await browser?.close(); rmSync(dir, { recursive: true, force: true }); });
/** Seconds of sound of these readings, and what is measured on it (`d`). */
const heard = (seconds: number, at: string, what: string) => page.evaluate(`sound(${seconds}, (t) => (${at})).then((d) => [${what}])`) as Promise<number[]>;

test("the engine beats half as often as its cylinders fire, an octave lower, from idle to its highest speed, and nothing near it is as strong", async () => {
  for (const hertz of [37.5, 80, 95]) { const [beat, ...beside] = await heard(3, `{ beat: ${hertz}, effort: .5 }`, [1, .8, .9, 1.1, 1.2, 4 / 3, 2].map((k) => `tone(d, ${hertz / 2 * k}, 1, 3)`).join()); for (const x of beside) expect(beat! - x).toBeGreaterThan(3); }
}, 60_000);
test("an electric motor hums with its turns, faintly also far above that; louder the harder it works, either way round, much quieter than an engine, and not at all at rest", async () => {
  for (const turns of [15, 30, 60]) { const [own, over, ...beside] = await heard(3, `{ hum: ${turns}, effort: .5 }`, [1, 6, .8, .9, 1.1, 1.5].map((k) => `tone(d, ${turns * 8 * k}, 1, 3)`).join()); for (const x of beside) expect(own! - x).toBeGreaterThan(30); expect(own! - over!).toBeWithin(15, 60); }
  const of = async (is: string) => (await heard(2, is, "level(d, 1, 2)"))[0]!, light = await of("{ hum: 30, effort: .1 }"), full = await of("{ hum: 30, effort: 1 }"); expect(full - light).toBeGreaterThan(5); expect(await of("{ hum: -30, effort: 1 }")).toBeCloseTo(full, 1);
  expect(full).toBeWithin(-44, -35); expect(await of("{ beat: 80, effort: 1 }") - full).toBeGreaterThan(6); expect(await of("{ hum: 0, effort: 1 }")).toBeLessThan(-100);
}, 60_000);
test("under load it is louder, and all of it stays in the background; without a reading there is no voice", async () => {
  const of = async (is: string) => (await heard(2, is, "level(d, 1, 2)"))[0]!, light = await of("{ beat: 80, effort: .1 }"), half = await of("{ beat: 80, effort: .5 }"), full = await of("{ beat: 80, effort: 1 }");
  expect(half - light).toBeGreaterThan(2); expect(full - half).toBeGreaterThan(2); expect(full).toBeWithin(-32, -22);
  for (const is of ["{ rolls: 30 }", "{ slips: 2 }", "{ gravel: 3000 }", "{ horn: 1 }", "{ back: -1 }", "{ knock: t > .9 ? 1 : 0 }"]) expect(await of(is)).toBeWithin(-62, -26); for (const is of ["{}", "{ back: 2 }", "{ slips: .2 }", "{ knock: 3 }"]) expect(await of(is)).toBeLessThan(-100);
  expect(await page.evaluate("sound(1, () => ({ beat: 80, effort: 1, horn: 1 }), { rolls: 'its rolls' }).then((d) => peak(d))")).toBe(0);
}, 60_000);
test("nothing clicks: where a voice begins or ends no step between two samples is larger than in the sound itself; all at once stay below what a loudspeaker can", async () => {
  for (const is of ["{ beat: 80, effort: 1 }", "{ beat: 40, effort: .1 }", "{ horn: 1 }", "{ rolls: 25 }", "{ slips: 2 }", "{ hum: 40, effort: 1 }"]) { const [begins, ends, inside] = await heard(4, `t >= 1 && t < 3 ? ${is} : {}`, "jump(d, .9, 1.2), jump(d, 2.95, 3.3), jump(d, 1.3, 2.9)"); expect(Math.max(begins!, ends!) / inside!).toBeLessThan(1.25); }
  const [waits, inside] = await heard(3, "t < 2 ? { beat: 80, effort: 1, horn: 1 } : undefined", "jump(d, 1.95, 2.3), jump(d, 1, 1.9)"); expect(waits! / inside!).toBeLessThan(1.25);
  expect((await heard(1.5, "{ knock: t > .5 ? 1 : 0 }", "jump(d, 0, 1.5)"))[0]).toBeLessThan(.06);
  // all at once, with the stones as chance has them, and with every stone as large as it can be
  const most = async () => (await heard(8, "{ beat: 95, effort: 1, rolls: 30, slips: 5, gravel: 9000, knock: Math.floor(t), horn: 1, back: -1, hum: 60 }", "peak(d)"))[0]; expect(await most()).toBeWithin(.1, .6);
  await page.evaluate("window.chance = Math.random; Math.random = () => chance() < .5 ? 0 : 1; 0"); expect(await most()).toBeLessThan(.9); await page.evaluate("Math.random = chance; 0");
}, 60_000);
test("told nothing more it is silent by itself within half a second, and at once when the run waits; told again it goes on", async () => {
  const is = "{ beat: 80, effort: 1 }", [, left, again] = await heard(4, `t < 1 || t >= 3 ? ${is} : null`, "0, level(d, 1.5, 3), level(d, 3.3, 4)"); expect(left).toBeLessThan(-70); expect(again).toBeGreaterThan(-30);
  expect((await heard(2, `t < 1 ? ${is} : undefined`, "level(d, 1.15, 2)"))[0]).toBeLessThan(-70);
}, 60_000);
test("the sound signal of going back comes and goes", async () => { const [on, off, next] = await heard(2, "{ back: -1 }", "level(d, .1, .45), level(d, .6, .95), level(d, 1.1, 1.45)"); expect(on! - off!).toBeGreaterThan(20); expect(next! - off!).toBeGreaterThan(20); }, 60_000);
test("nothing of the browser's audio before the run goes on; the switch and the key M turn it off and on, and it is remembered; it rests while it waits, and is gone with the drive", async () => {
  const is = () => page.evaluate("[made.length, made.at(-1)?.state, drive.at.getAttribute('aria-pressed')]"), click = async () => { const [x, y] = await page.evaluate("(() => { const r = drive.at.getBoundingClientRect(); return [r.x + 5, r.y + 5]; })()") as [number, number]; for (const type of ["mousePressed", "mouseReleased"]) await page.call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }); }, key = () => page.evaluate("void document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyM', bubbles: true }))");
  await page.evaluate("start()"); expect(await is()).toEqual([0, null, "true"]); await click(); expect(await is()).toEqual([0, null, "false"]); await page.evaluate("tell()"); await Bun.sleep(100); expect(await is()).toEqual([0, null, "false"]);
  await page.evaluate("clearInterval(told); drive.stop(); start()"); expect(await is()).toEqual([0, null, "false"]); await key(); await page.evaluate("tell()"); await page.waitFor("made[0]?.state === 'running'", "the sound to begin"); expect(await is()).toEqual([1, "running", "true"]);
  await page.evaluate("clearInterval(told)"); await page.waitFor("made[0].state === 'suspended'", "the sound to rest"); await page.evaluate("tell()"); await page.waitFor("made[0].state === 'running'", "the sound to go on");
  await page.evaluate("clearInterval(told); drive.stop()"); await page.waitFor("made[0].state === 'closed'", "the sound to be gone"); await key(); expect(await is()).toEqual([1, "closed", "true"]);
}, 60_000);
