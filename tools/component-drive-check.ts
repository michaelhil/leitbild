// bun tools/component-drive-check.ts [component] — every machine that is steered can be driven by keys alone, in headless Chrome; none is named
// here. On its Run tab it stands still until Start; then F and W drive it, D turns it and K raises something of it, seen on the model as it is drawn and
// not in the run's own numbers; the drawn pedal goes down and comes back; a window that is left stops the run with every lever at rest. The overlay
// with the levers hides nothing and leaves no window, opened and closed, at three sizes; closed it stays small; it moves and grows by the mouse and
// is found there again after the page is loaded anew.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SIMULATIONS } from "../simulations/index.ts";
import { Browser } from "./render.ts";

const only = process.argv[2], steered: string[] = [], wrong: string[] = [], sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
for (const [id, s] of Object.entries(SIMULATIONS)) if ((!only || id === only) && (await s.load()).simulation.controls) steered.push(id);
if (only && !steered.length) { console.log(`${only} is not steered: nothing to check`); process.exit(0); }
// only what is steered has to be built, where that is one and nothing is built yet
if (steered.length === 1 && !process.env.SYNERGON_EDITIONS) process.env.SYNERGON_ASSET ??= steered[0];
const { serveRoom } = await import("./room-serve.ts"), temp = mkdtempSync(join(tmpdir(), "synergon-drive-")), service = await serveRoom({ port: 0, dataDir: temp }), browser = await Browser.launch();
/** Where the model stands in the picture, which way it looks, and how high each of its parts is above it. */
const STANDS = `(() => { const { yard } = __drive, root = yard.model.holder; root.updateWorldMatrix(true, true); const m = root.matrixWorld.elements, high = {}; for (const [id, o] of yard.model.objects) high[id] = o.matrixWorld.elements[13] - m[13]; return { x: m[12], z: m[14], way: Math.atan2(-m[2], m[0]), high }; })()`;
/** What lies over what: the overlay, the line and the button above the picture; and the pieces of the overlay. */
const OVER = `(() => { const box = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetWidth && getComputedStyle(e).visibility !== 'hidden').map((e) => [(e.className || e.textContent).slice(0, 30), e.getBoundingClientRect()]), out = [];
  for (const set of [box('.dr-hud, .dr-says, .dr-about'), box('.dr-hud > :not(.dr-size)'), box('.dr-marks > *, .dr-again > *'), box('.dr-hands > *')]) set.forEach(([a, r], i) => { if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(a + ' leaves the window'); for (const [b, q] of set.slice(i + 1)) if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 1) out.push(a + ' lies over ' + b); }); return out; })()`;
/** Where the overlay is: its middle, its size, a point of its own ground to take hold of, its corner, and its share of the picture. */
const HUD = `(() => { const e = document.querySelector('.dr-hud'), r = e.getBoundingClientRect(), c = e.querySelector('.dr-size').getBoundingClientRect(); let hold; for (let x = r.left + 2; x < r.right && !hold; x += 3) for (let y = r.top + 2; y < r.bottom; y += 3) if (document.elementFromPoint(x, y) === e) { hold = [x, y]; break; } return { x: r.left + r.width / 2, y: r.bottom, wide: r.width, high: r.height, hold, corner: [c.left + c.width / 2, c.top + c.height / 2], share: r.width * r.height / innerWidth / innerHeight, size: parseFloat(getComputedStyle(e).fontSize), open: e.classList.contains('dr-open') }; })()`;
interface Hud { x: number; y: number; wide: number; high: number; hold?: [number, number]; corner: [number, number]; share: number; size: number; open: boolean }
interface Stands { x: number; z: number; way: number; high: Record<string, number> }
try {
  for (const id of steered) {
    const p = await browser.page("about:blank"), say = (ok: boolean, what: string) => { if (!ok) wrong.push(`${id}: ${what}`); }; await p.viewport(1440, 900);
    const key = (code: string, down: boolean) => p.evaluate(`void window.dispatchEvent(new KeyboardEvent('${down ? "keydown" : "keyup"}', { code: '${code}', bubbles: true }))`), tap = async (code: string) => { await key(code, true); await key(code, false); }, stands = () => p.evaluate(STANDS) as Promise<Stands>;
    /** A key held until the model has done what it should, or too long. */
    const hold = async (code: string, what: string, done: (now: Stands, was: Stands) => boolean, ms = 8000) => { const was = await stands(); await key(code, true); let ok = false; for (const t0 = Date.now(); !ok && Date.now() - t0 < ms;) { await sleep(60); ok = done(await stands(), was); } return { ok: (say(ok, what), ok), release: () => key(code, false) }; };
    const gone = (a: Stands, b: Stands) => Math.hypot(a.x - b.x, a.z - b.z), time = () => p.evaluate("__drive.run.time") as Promise<number>, main = () => p.evaluate("document.querySelector('.dr-hud .cp-main').textContent") as Promise<string>;
    await p.call("Page.navigate", { url: `${service.url.origin}/components/#${id}?tab=run` }); await p.waitFor("document.querySelector('.cp-stage')?.dataset.state === 'ready' && !!window.__drive", "the yard of " + id, 30_000);
    const first = await stands(); await key("KeyW", true); await sleep(400); await key("KeyW", false); say(gone(await stands(), first) === 0 && await time() === 0, "it moves before Start");
    const hud = () => p.evaluate(HUD) as Promise<Hud>, sizes = [[740, 727], [390, 780], [1440, 900]] as const, lies = async (what: string) => { for (const [w, h] of sizes) { await p.viewport(w, h); await sleep(250); for (const x of await p.evaluate(OVER) as string[]) say(false, `${what}, ${w} x ${h}: ${x}`); const { share } = await hud(); if (what === "closed" && w === 740) say(share <= .07, `closed, the overlay takes ${(share * 100).toFixed(1)} % of a picture of ${w} x ${h}`); } };
    const drag = async ([x, y]: readonly [number, number], dx: number, dy: number) => { const mouse = (type: string, k: number, more: object) => p.call("Input.dispatchMouseEvent", { type, x: x + dx * k, y: y + dy * k, button: "left", clickCount: 1, ...more }); await mouse("mousePressed", 0, { buttons: 1 }); for (const k of [.3, .7, 1]) await mouse("mouseMoved", k, { buttons: 1 }); await mouse("mouseReleased", 1, { buttons: 0 }); await sleep(80); };
    say((await hud()).open, "the overlay is not open before the first start"); await lies("open");
    await p.evaluate("document.querySelector('.dr-hud .cp-main').click()"); if (await p.evaluate("__drive.run.settings['parking-brake'] === 'on'")) await tap("KeyP"); await tap("KeyF");
    const drive = await hold("KeyW", "W does not drive it", (a, b) => gone(a, b) > 1), pedals = "Math.max(...[...document.querySelectorAll('.dr-pedal i')].map((e) => parseFloat(e.style.height) || 0))"; say(await p.evaluate(pedals) as number > 90, "W is down and no drawn pedal is");
    const turn = await hold("KeyD", "D does not turn it to the right", (a, b) => { const d = Math.atan2(Math.sin(a.way - b.way), Math.cos(a.way - b.way)); return d < -.05; }); await turn.release(); await drive.release();
    const raise = await hold("KeyK", "K raises nothing of it", (a, b) => Object.keys(a.high).some((k) => a.high[k]! - b.high[k]! > .3)); await raise.release(); await sleep(400); say(await p.evaluate(pedals) as number < 1, "a drawn pedal stays down when the key is let go");
    say(!(await hud()).open, "the overlay does not close when the run starts"); await lies("closed");
    await key("KeyW", true); await sleep(200); await p.evaluate("void window.dispatchEvent(new Event('blur'))"); await sleep(150); const t = await time(); await sleep(300); say(await time() === t && await main() !== "Pause", "the run goes on when the window is left");
    await p.evaluate("document.querySelector('.dr-hud .cp-main').click()"); await sleep(400); say(await p.evaluate(pedals) as number < 1, "a pedal is still down after the window was left");
    // by the mouse: moved by its own ground, made larger at its corner, and the same after the page is loaded anew
    const was = await hud(); if (!was.hold) say(false, "there is nowhere to take hold of the overlay"); else {
      await drag(was.hold, -180, -260); const moved = await hud(); say(Math.abs(moved.x - was.x + 180) < 4 && Math.abs(moved.y - was.y + 260) < 4, `dragged by -180, -260 the overlay goes ${Math.round(moved.x - was.x)}, ${Math.round(moved.y - was.y)}`);
      await drag(moved.corner, 90, -20); const large = await hud(); say(large.size > moved.size * 1.08, "its corner does not make it larger"); await p.call("Page.reload"); await sleep(300); await p.waitFor("document.querySelector('.cp-stage')?.dataset.state === 'ready' && !!window.__drive", "the yard again", 30_000); if ((await hud()).open) await p.evaluate("document.querySelector('.dr-more').click()"); await sleep(200);
      const again = await hud(); say(Math.abs(again.x - large.x) < 3 && Math.abs(again.y - large.y) < 3 && Math.abs(again.size - large.size) < .1, `loaded anew the overlay is at ${[again.x, again.y, again.size].map(Math.round)}, not ${[large.x, large.y, large.size].map(Math.round)}`);
    }
    for (const e of new Set(p.errors)) say(false, e.slice(0, 300));
  }
} finally { await browser.close(); service.close(); rmSync(temp, { recursive: true, force: true }); }
for (const w of wrong) console.log(w); console.log(wrong.length ? `driving: ${wrong.length} wrong` : `driving: ${steered.length} machine${steered.length === 1 ? "" : "s"} driven by keys, all as it should be`); process.exit(wrong.length ? 1 : 0);
