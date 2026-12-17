// What a driver hears (viewer/src/drive-sound.ts), judged by numbers: the sound is worked out without a loudspeaker (an offline audio context) in a
// headless, muted browser, for a machine made here. Then its switch, and that nothing sounds before the first start, while it waits or afterwards.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Browser, type Page } from "./render.ts";

const dir = mkdtempSync(join(tmpdir(), "synergon-sound-")), entry = join(dir, "entry.ts"); let browser: Browser, page: Page;
writeFileSync(entry, `import { driveSound, voices } from ${JSON.stringify(join(import.meta.dir, "../viewer/src/drive-sound.ts"))};
const RATE = 48000, NAMES = ["beat", "effort", "rolls", "slips", "gravel", "knock", "blow", "struck", "scrapes", "wince", "horn", "back"], ALL = Object.fromEntries(NAMES.map((n) => [n, "its " + n])), cut = (d, a, b) => d.subarray(Math.round(a * RATE), Math.round(b * RATE));
/** So many seconds of sound, told 60 times a second how the run stands; nothing: it waits. */
window.sound = async (seconds, at, sounds = ALL) => {
  const ctx = new OfflineAudioContext(1, seconds * RATE, RATE), tell = voices(ctx, sounds), say = (t) => { const is = at(t); if (is !== null) tell(is && Object.fromEntries(NAMES.map((n) => ["its " + n, is[n] ?? 0]))); }; say(0);
  for (let i = 1; i < seconds * 60; i++) void ctx.suspend(i / 60).then(() => { say(i / 60); ctx.resume(); }); return (await ctx.startRendering()).getChannelData(0);
};
window.level = (d, a, b) => 10 * Math.log10(cut(d, a, b).reduce((s, x) => s + x * x, 0) / (b - a) / RATE + 1e-12);
/** Where a piece of the sound lies on average, Hz: the loudness of how fast it changes against its own. */
window.centre = (d, a, b) => { const c = cut(d, a, b); let x = 0, y = 0; for (let i = 1; i < c.length; i++) { x += c[i] * c[i]; y += (c[i] - c[i - 1]) ** 2; } return Math.sqrt(y / x) * RATE / 2 / Math.PI; };
/** How alike two pieces of the sound are that begin at a and at b seconds, as they are best laid on each other: 1 is the same. */
window.alike = (d, a, b, long) => { const p = cut(d, a, a + long), q = cut(d, b - .005, b + long + .005), dot = (x, y, k) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * y[i + k]; return s; }, pp = dot(p, p, 0); let most = 0; for (let k = 0; k + p.length <= q.length; k++) most = Math.max(most, dot(p, q, k) / Math.sqrt(pp * dot(q.subarray(k, k + p.length), q.subarray(k, k + p.length), 0))); return most; };
/** How loud the hiss of a piece of the sound is, dB: what is left of it when each sample has its two before taken off, which keeps little below some 2 kHz. */
window.hiss = (d, a, b) => { const c = cut(d, a, b); let s = 0; for (let i = 2; i < c.length; i++) s += (c[i] - 2 * c[i - 1] + c[i - 2]) ** 2; return 10 * Math.log10(s / (b - a) / RATE + 1e-12); };
/** Where the hiss in a piece of the sound begins and ends (its hundredths of a second within 40 dB of the loudest): the largest step between two samples there, and between. */
window.edges = (d, a, b) => { const c = cut(d, a, b), n = Math.round(RATE / 100), loud = []; for (let i = 0; i + n <= c.length; i += n) { let s = 0; for (let k = i + 2; k < i + n; k++) s += (c[k] - 2 * c[k - 1] + c[k - 2]) ** 2; loud.push(s); }
  const top = Math.max(...loud), on = loud.findIndex((x) => x > top * 1e-4), off = loud.findLastIndex((x) => x > top * 1e-4), step = (i, j) => { let m = 0; for (let k = Math.max(1, i * n); k < Math.min(c.length, j * n); k++) m = Math.max(m, Math.abs(c[k] - c[k - 1])); return m; };
  return [step(on - 1, on + 1), step(off, off + 2), step(on + 1, off)]; };
window.peak = (d) => d.reduce((m, x) => Math.max(m, Math.abs(x)), 0); window.jump = (d, a, b) => { const c = cut(d, a, b); let m = 0; for (let i = 1; i < c.length; i++) m = Math.max(m, Math.abs(c[i] - c[i - 1])); return m; };
/** How strong one frequency is in a piece of the sound, dB. */
window.tone = (d, hertz, a, b) => { const c = cut(d, a, b); let x = 0, y = 0; c.forEach((v, i) => { const w = v * (1 - Math.cos(2 * Math.PI * i / c.length)), p = 2 * Math.PI * hertz * i / RATE; x += w * Math.cos(p); y += w * Math.sin(p); }); return 20 * Math.log10(2 * Math.hypot(x, y) / c.length + 1e-9); };
const kept = {}; Object.defineProperty(window, "localStorage", { value: { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } } });
window.made = []; const Real = AudioContext; window.AudioContext = class extends Real { constructor(...a) { super(...a); made.push(this); } };
window.start = () => { window.drive = driveSound(ALL); document.body.replaceChildren(drive.at); }; window.told = 0; window.tell = () => { clearInterval(told); told = setInterval(() => drive.hear({ "its beat": 80, "its effort": 1 }), 16); };`);
beforeAll(async () => {
  const made = await Bun.build({ entrypoints: [entry], target: "browser", format: "iife" }); if (!made.success) throw new Error(made.logs.join("\n"));
  browser = await Browser.launch(); page = await browser.page("data:text/html,<body>"); await page.evaluate(await made.outputs[0]!.text() + ";0");
}, 30_000);
afterAll(async () => { await browser?.close(); rmSync(dir, { recursive: true, force: true }); });
/** Seconds of sound of these readings, and what is measured on it (`d`). */
const heard = (seconds: number, at: string, what: string) => page.evaluate(`sound(${seconds}, (t) => (${at})).then((d) => [${what}])`) as Promise<number[]>;

test("the engine beats half as often as its cylinders fire, an octave lower, from idle to its highest speed, and nothing near it is as strong", async () => {
  for (const hertz of [37.5, 80, 95]) { const [beat, ...beside] = await heard(3, `{ beat: ${hertz}, effort: .5 }`, [1, .8, .9, 1.1, 1.2, 4 / 3, 2].map((k) => `tone(d, ${hertz / 2 * k}, 1, 3)`).join()); for (const x of beside) expect(beat! - x).toBeGreaterThan(3); }
}, 60_000);
test("under load it is louder, and all of it stays in the background; without a reading there is no voice", async () => {
  const of = async (is: string) => (await heard(2, is, "level(d, 1, 2)"))[0]!, light = await of("{ beat: 80, effort: .1 }"), half = await of("{ beat: 80, effort: .5 }"), full = await of("{ beat: 80, effort: 1 }");
  expect(half - light).toBeGreaterThan(2); expect(full - half).toBeGreaterThan(2); expect(full).toBeWithin(-32, -22);
  for (const is of ["{ rolls: 30 }", "{ slips: 2 }", "{ gravel: 3000 }", "{ horn: 1 }", "{ back: -1 }", "{ knock: t > .9 ? 1 : 0, blow: 1 }", "{ scrapes: 1 }"]) expect(await of(is)).toBeWithin(-62, -26); for (const is of ["{}", "{ back: 2 }", "{ slips: .2 }", "{ knock: 3 }"]) expect(await of(is)).toBeLessThan(-100);
  expect(await page.evaluate("sound(1, () => ({ beat: 80, effort: 1, horn: 1 }), { rolls: 'its rolls' }).then((d) => peak(d))")).toBe(0);
}, 60_000);
test("nothing clicks: where a voice begins or ends no step between two samples is larger than in the sound itself; all at once stay below what a loudspeaker can", async () => {
  for (const is of ["{ beat: 80, effort: 1 }", "{ beat: 40, effort: .1 }", "{ horn: 1 }", "{ rolls: 25 }", "{ slips: 2 }", "{ scrapes: 1 }"]) { const [begins, ends, inside] = await heard(4, `t >= 1 && t < 3 ? ${is} : {}`, "jump(d, .9, 1.2), jump(d, 2.95, 3.3), jump(d, 1.3, 2.9)"); expect(Math.max(begins!, ends!) / inside!).toBeLessThan(1.25); }
  const [waits, inside] = await heard(3, "t < 2 ? { beat: 80, effort: 1, horn: 1 } : undefined", "jump(d, 1.95, 2.3), jump(d, 1, 1.9)"); expect(waits! / inside!).toBeLessThan(1.25);
  for (const struck of [0, 1, 2]) expect((await heard(1.5, `{ knock: t > .5 ? 1 : 0, blow: 2.5, struck: ${struck} }`, "jump(d, 0, 1.5)"))[0]).toBeLessThan(.06);
  // all at once, with the stones as chance has them, and with every stone as large as it can be
  const most = async () => (await heard(8, "{ beat: 95, effort: 1, rolls: 30, slips: 5, gravel: 9000, knock: Math.floor(t), blow: 9, struck: Math.floor(t) % 3, scrapes: 5, wince: Math.floor(t), horn: 1, back: -1 }", "peak(d)"))[0]; expect(await most()).toBeWithin(.1, .6);
  await page.evaluate("window.chance = Math.random; Math.random = () => chance() < .5 ? 0 : 1; 0"); expect(await most()).toBeLessThan(.9); await page.evaluate("Math.random = chance; 0");
}, 60_000);
test("a blow is as loud as it is hard: a light touch is soft, the hardest clearly louder and never harsh; nothing before it", async () => {
  // each blow has its own numbers: in 30 of each, a touch of 0.2 m/s lay 11 to 19 dB under the hardest, and two of the hardest up to 4.6 dB apart
  const hit = (blow: number, struck: number) => heard(1.5, `{ knock: t > .5 ? 1 : 0, blow: ${blow}, struck: ${struck} }`, "level(d, .5, 1), peak(d), level(d, 0, .5)");
  for (const struck of [0, 1, 2]) { const [light, , before] = await hit(.2, struck), [hard, most] = await hit(2.5, struck), [harder] = await hit(9, struck); expect(hard! - light!).toBeGreaterThan(8); expect(light).toBeGreaterThan(-75); expect(most).toBeLessThan(.4); expect(Math.abs(harder! - hard!)).toBeLessThan(6); expect(before).toBeLessThan(-100); }
}, 60_000);
test("what is struck is heard: a steel panel rings on, concrete is a short dull thud, lower than steel; and no two blows are the same", async () => {
  // how far it has died away from its first tenth of a second to the time between 0.6 and 1.3 s after the blow, dB; where it lies in its first twentieth, Hz
  const on = (struck: number) => heard(1.8, `{ knock: t > .5 ? 1 : 0, blow: 1.5, struck: ${struck} }`, "level(d, .52, .62) - level(d, 1.12, 1.8), centre(d, .52, .57)"), [ring, high] = await on(0), [dull, low] = await on(2);
  expect(ring).toBeLessThan(45); expect(dull! - ring!).toBeGreaterThan(20); expect(high! / low!).toBeGreaterThan(1.5);
  const [one, two, same] = await heard(2.6, "{ knock: t > 1.5 ? 2 : t > .5 ? 1 : 0, blow: 1, struck: 0 }", "level(d, .5, 1.4), level(d, 1.5, 2.4), alike(d, .51, 1.51, .5)"); expect(Math.abs(one! - two!)).toBeLessThan(4); expect(same).toBeLessThan(.97);
}, 60_000);
test("scraping follows how fast it slides, quietly, and lies lower on concrete than on a steel panel", async () => {
  const of = async (is: string) => await heard(2, is, "level(d, 1, 2), centre(d, 1, 2)"), [slow] = await of("{ scrapes: .2, struck: 0 }"), [fast, steel] = await of("{ scrapes: 1, struck: 0 }"), [, concrete] = await of("{ scrapes: 1, struck: 2 }");
  expect(fast! - slow!).toBeGreaterThan(4); expect(fast).toBeWithin(-55, -30); expect(steel! / concrete!).toBeGreaterThan(1.3);
}, 60_000);
test("after a hard blow whoever drives draws breath, a moment later: not after one that is not hard, not again within the gap, never with a click, and under the ceiling", async () => {
  // a hard blow on concrete, a short one, at half a second: with the driver's wince, and without; a breath is the only hiss there is a fifth of a second after it
  const blow = (wince: string) => heard(2, `{ knock: t > .5 ? 1 : 0, blow: 2.5, struck: 2, wince: ${wince} }`, "hiss(d, .52, .7), hiss(d, .7, 1.5), peak(d), ...edges(d, .7, 2)"), [soon, breath, most, begins, ends, inside] = await blow("t > .5 ? 1 : 0"), [quiet, none] = await blow("0");
  expect(breath! - none!).toBeGreaterThan(20); expect(soon! - quiet!).toBeLessThan(10); expect(most).toBeLessThan(.4); expect(Math.max(begins!, ends!) / inside!).toBeLessThan(1.25);
  // three hard blows: the second, four seconds after the first, goes without; the third, fourteen seconds after, gets its breath
  const [first, second, third] = await heard(16, "{ knock: [.5, 4.5, 14.5].filter((x) => t > x).length, blow: 2.5, struck: 2, wince: [.5, 4.5, 14.5].filter((x) => t > x).length }", "hiss(d, .7, 1.5), hiss(d, 4.7, 5.5), hiss(d, 14.7, 15.5)");
  expect(first! - none!).toBeGreaterThan(20); expect(second! - none!).toBeLessThan(5); expect(third! - none!).toBeGreaterThan(20);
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
