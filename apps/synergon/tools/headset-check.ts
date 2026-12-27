// The headset (viewer/src/headset.ts) on the actual local viewer, in headless Chrome with a headset made up here: a small
// WebXR runtime put into the page before it loads, as a Quest's browser offers it (a projection layer with two eyes side by
// side in pictures of its own, a head and two controllers this script moves, and the page's own animation frames held while
// it shows the page). A scene: the buttons only where the browser has a headset; standing on the floor at the wearer's height, seated exactly in the operator's eye; walking, turning in steps,
// back to the start; nothing to hold; mixed reality without the room's walls; the page as it was afterwards. A component:
// the same, a floor and a sky in virtual reality, and a grip that moves and turns the model about its middle.
import { strict as assert } from "node:assert";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CardList } from "../shared/component-card.ts";
import { hrefOf } from "../viewer/src/component-address.ts";
import { freeFloor } from "../shared/room-geometry.ts";
import { Browser, type Page } from "./render.ts";
import { serveRoom } from "./room-serve.ts";
import { readScene, releasesAt } from "./scene-read.ts";

/** The made-up headset: 960 × 960 pixels an eye, 90° across, eyes 64 mm apart, the head 1.6 m above the floor,
 *  off the middle of the wearer's own space and turned in it, as it will be.
 *  As a Quest's browser does, it runs none of the page's own animation frames from the moment a session is asked for until
 *  it ends; they run after it. It hands out its pictures in turn, each empty, and keeps no depth between two drawings of a
 *  frame (`ignoreDepthValues`), and its controllers are a list to go through, not an array. `picture()`: the next frame as a canvas, the wearer's own room a plain grey where it shows. */
const FAKE = `(() => {
  const raf = window.requestAnimationFrame.bind(window), unraf = window.cancelAnimationFrame.bind(window), E = 960, HEIGHT = 1.6, IPD = .064;
  const held = new Map();
  window.requestAnimationFrame = (cb) => { xr.requests++; const id = raf((t) => { if (xr.session) held.set(id, cb); else cb(t); }); return id; };
  window.cancelAnimationFrame = (id) => { if (!held.delete(id)) unraf(id); };
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
  const pose = (p, q) => { const [x, y, z, w] = q, o = new Float32Array(16);
    o.set([1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0, 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, p[0], p[1], p[2], 1]); return o; };
  const inverse = (m) => { const o = new Float32Array(16); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[c * 4 + r] = m[r * 4 + c];
    for (let r = 0; r < 3; r++) o[12 + r] = -(o[r] * m[12] + o[4 + r] * m[13] + o[8 + r] * m[14]); o[15] = 1; return o; };
  const turn = (yaw, pitch = 0) => { const a = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], b = [Math.sin(pitch / 2), 0, 0, Math.cos(pitch / 2)];
    return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]; };
  const space = (origin) => ({ origin, getOffsetReferenceSpace(t) { return space(mul(origin, t.matrix)); }, addEventListener() {}, removeEventListener() {} });
  const button = () => ({ pressed: false, touched: false, value: 0 });
  const hand = (handedness, p) => { const h = { handedness, targetRayMode: 'tracked-pointer', profiles: ['oculus-touch'], p, q: turn(.9),
    gamepad: { mapping: 'xr-standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 7 }, button), connected: true } };
    h.gripSpace = { hand: h }; h.targetRaySpace = { hand: h }; return h; };
  const xr = window.__xr = { frames: 0, requests: 0, session: null, head: { p: [.7, HEIGHT, -.4], yaw: .9 }, hands: [hand('left', [.23, 1.3, -.52]), hand('right', [.47, 1.3, -.84])],
    /** A hand \`aside\` metres along x from where it was at first, turned by \`yaw\` more about the vertical. */
    move(i, aside, yaw) { const h = xr.hands[i]; h.first ??= h.p; h.p = [h.first[0] + aside, h.first[1], h.first[2]]; h.q = turn(.9 + yaw); },
    press(i, index, on) { const b = xr.hands[i].gamepad.buttons[index]; b.pressed = b.touched = on; b.value = on ? 1 : 0; },
    stick(i, x, y) { xr.hands[i].gamepad.axes = [0, 0, x, y]; }, end() { return xr.session?.end(); },
    asked: [], picture() { return new Promise((done) => xr.asked.push(done)); } };
  /** Reads the picture just drawn (its first row is the lowest), if somebody asked, and empties it. */
  const show = ({ gl, pictures, at }) => {
    const was = gl.getParameter(gl.FRAMEBUFFER_BINDING), mask = gl.getParameter(gl.COLOR_WRITEMASK), clear = gl.getParameter(gl.COLOR_CLEAR_VALUE), scissor = gl.isEnabled(gl.SCISSOR_TEST), f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pictures[at].color, 0);
    if (xr.asked.length) {
      const px = new Uint8Array(8 * E * E), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 2 * E; c.height = E; gl.readPixels(0, 0, 2 * E, E, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const image = g.createImageData(2 * E, E); let clear = 0, sum = 0;
      for (let y = 0; y < E; y++) for (let x = 0; x < 2 * E; x++) { const i = ((E - 1 - y) * 2 * E + x) * 4, o = (y * 2 * E + x) * 4, a = px[i + 3]; if (a < 8) clear++;
        for (let k = 0; k < 3; k++) { image.data[o + k] = px[i + k] + (255 - a) * .62; sum = (sum * 31 + px[i + k]) % 1000000007; } image.data[o + 3] = 255; }
      g.putImageData(image, 0, 0); for (const done of xr.asked.splice(0)) done({ clear: clear / (2 * E * E), sum, png: () => c.toDataURL('image/png').split(',')[1] });
    }
    gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.colorMask(...mask); gl.clearColor(...clear); if (scissor) gl.enable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, was); gl.deleteFramebuffer(f);
  };
  class Frame { constructor(session) { this.session = session; }
    getViewerPose(s) { const head = mul(inverse(s.origin), pose(xr.head.p, turn(xr.head.yaw))), n = .05, f = 1000, proj = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0]);
      return { transform: { matrix: head }, views: ['left', 'right'].map((eye, i) => { const m = mul(head, pose([(i ? 1 : -1) * IPD / 2, 0, 0], [0, 0, 0, 1])); return { eye, projectionMatrix: proj, transform: { matrix: m, inverse: { matrix: inverse(m) } } }; }) }; }
    getPose(target, s) { return target?.hand ? { transform: { matrix: mul(inverse(s.origin), pose(target.hand.p, target.hand.q)) }, emulatedPosition: false } : null; } }
  class Session extends EventTarget {
    constructor(mode, features) { super(); this.mode = mode; this.enabledFeatures = features; this.environmentBlendMode = mode === 'immersive-ar' ? 'alpha-blend' : 'opaque'; this.visibilityState = 'visible';
      this.renderState = { layers: [], depthNear: .1, depthFar: 1000 }; this.inputSources = { get length() { return xr.hands.length; }, [Symbol.iterator]: () => xr.hands[Symbol.iterator]() }; this.waiting = new Map(); this.id = 0; this.ended = false; }
    updateRenderState(s) { Object.assign(this.renderState, s); }
    async requestReferenceSpace(type) { if (!this.enabledFeatures.includes(type)) throw new DOMException('not enabled: ' + type, 'NotSupportedError'); return space(pose([0, 0, 0], [0, 0, 0, 1])); }
    requestAnimationFrame(cb) { const id = ++this.id; this.waiting.set(id, cb); if (!this.loop) this.loop = raf((t) => this.tick(t)); return id; }
    cancelAnimationFrame(id) { this.waiting.delete(id); }
    tick(t) { this.loop = 0; if (this.ended) return; const due = [...this.waiting.values()]; this.waiting.clear(); xr.frames++; const frame = new Frame(this); for (const cb of due) cb(t, frame); const layer = this.renderState.layers?.[0]; if (layer) { show(layer); layer.at = (layer.at + 1) % layer.pictures.length; } }
    async end() { if (this.ended) return; this.ended = true; xr.session = null; this.dispatchEvent(new Event('end')); const later = [...held.values()]; held.clear(); for (const cb of later) raf(cb); } }
  window.XRWebGLBinding = class { constructor(session, gl) { this.gl = gl; }
    createProjectionLayer({ colorFormat, depthFormat }) {
      const gl = this.gl, was = gl.getParameter(gl.TEXTURE_BINDING_2D), texture = (format) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, format, 2 * E, E); return t; };
      const pictures = [0, 1, 2].map(() => ({ color: texture(colorFormat), depth: texture(depthFormat) })); gl.bindTexture(gl.TEXTURE_2D, was);
      return { gl, pictures, at: 0, textureWidth: 2 * E, textureHeight: E, ignoreDepthValues: true, fixedFoveation: 0 }; }
    getViewSubImage(layer, view) { const p = layer.pictures[layer.at]; return { colorTexture: p.color, depthStencilTexture: p.depth, viewport: { x: view.eye === 'left' ? 0 : E, y: 0, width: E, height: E } }; } };
  WebGL2RenderingContext.prototype.makeXRCompatible = WebGLRenderingContext.prototype.makeXRCompatible = () => Promise.resolve();
  Object.defineProperty(navigator, 'xr', { configurable: true, value: { addEventListener() {}, removeEventListener() {},
    isSessionSupported: async (mode) => mode === 'immersive-vr' || mode === 'immersive-ar',
    requestSession: async (mode, init) => { if (xr.session) throw new DOMException('a session is running', 'InvalidStateError');
      const features = ['viewer', 'local', ...(init?.requiredFeatures ?? []), ...(init?.optionalFeatures ?? [])].filter((f) => ['viewer', 'local', 'local-floor'].includes(f));
      return xr.session = new Session(mode, features); } } });
})()`;

const temp = mkdtempSync(join(tmpdir(), "synergon-headset-"));
const service = await serveRoom({ port: 0, dataDir: temp }), site = service.url.origin;
const browser = await Browser.launch();
const sleep = (ms: number) => Bun.sleep(ms);
async function open(url: string, headset = true) {
  const page = await browser.page("about:blank");
  await page.viewport(1280, 800);
  if (headset) await page.call("Page.addScriptToEvaluateOnNewDocument", { source: FAKE });
  await page.call("Page.navigate", { url });
  return page;
}
const H = "window.__synergonHeadset";
const near = (a: number[], b: number[], by: number) => a.every((x, i) => Math.abs(x - b[i]!) <= by);
interface Look { clear: number; sum: number }
const flat = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[2]! - b[2]!);
/** The share of the component page's canvas that is clear (the page shows there). */
const CLEAR = "(() => { const d = document.createElement('canvas'); d.width = 160; d.height = 80; const g = d.getContext('2d'); g.drawImage(document.querySelector('.cp-canvas canvas'), 0, 0, 160, 80); let n = 0; g.getImageData(0, 0, 160, 80).data.forEach((x, i) => { if (i % 4 === 3 && x < 8) n++; }); return n / 12800; })()";
/** What both eyes see in the headset: the share of it that is clear (the wearer's own room shows there) and a sum of its colours, which
 *  any change of it changes. Kept as a picture if a name is given. */
async function seen(p: Page, name?: string): Promise<Look> {
  const { png, ...look } = await p.evaluate(`window.__xr.picture().then(({ clear, sum, png }) => ({ clear, sum, png: ${!!name} && png() }))`) as Look & { png: string | false };
  if (png) await Bun.write(join(temp, name!), Buffer.from(png, "base64"));
  return look;
}
/** Into the headset by the button; what the page asked a frame for just before runs in the headset. */
async function enter(p: Page, click: string, what: string) {
  await p.evaluate(`window.__before = 0; requestAnimationFrame(() => window.__before++); void (${click})`);
  await p.waitFor(`${H}?.on() && ${H}.frames() > 20 && window.__xr.frames > 20`, "the headset showing " + what, 30_000);
  assert.equal(await p.evaluate("window.__before"), 1, what + ": a frame the page asked for before the headset did not run in it");
}
async function leave(p: Page) {
  await p.evaluate("window.__xr.end()");
  await p.waitFor(`!${H}.on()`, "the page after the headset", 10_000);
  await sleep(300);
}
/** The controller's stick held for `ms`. */
async function stick(p: Page, hand: 0 | 1, x: number, y: number, ms: number) { await p.evaluate(`window.__xr.stick(${hand}, ${x}, ${y})`); await sleep(ms); await p.evaluate(`window.__xr.stick(${hand}, 0, 0)`); await sleep(120); }
async function press(p: Page, hand: 0 | 1, button: number) { await p.evaluate(`window.__xr.press(${hand}, ${button}, true)`); await sleep(150); await p.evaluate(`window.__xr.press(${hand}, ${button}, false)`); await sleep(150); }
const head = (p: Page) => p.evaluate(`${H}.head()`) as Promise<number[]>, look = (p: Page) => p.evaluate(`${H}.look()`) as Promise<number[]>;
/** How far two directions are apart round the vertical, in degrees. */
const heading = (a: number[], b: number[]) => { const d = Math.atan2(a[0]!, a[2]!) - Math.atan2(b[0]!, b[2]!); return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 180 / Math.PI; };
/** How many of the scripts the page has loaded are the headset's code (found by a button's words). */
const CODE = `(async () => { const all = [...new Set(performance.getEntriesByType('resource').map((r) => r.name))].filter((n) => /\\.js(\\?|$)/.test(n)); return (await Promise.all(all.map((n) => fetch(n).then((r) => r.text())))).filter((t) => t.includes('Show it in the headset, all around you')).length; })()`;
const errors = (p: Page) => p.errors.filter((e) => !/favicon/.test(e));

try {
  // a session of a scene made from the site's Examples scene, at its session link (a session of the Examples scene itself
  // opens in the lighting view, whose lamps' shadows a headset in headless Chromium cannot draw fast enough for people to breathe)
  const post = async (path: string, body: object) => (await (await fetch(site + path, { method: "POST", headers: { "content-type": "application/json", "x-synergon": "1" }, body: JSON.stringify(body) })).json()) as any;
  const { examples } = (await (await fetch(site + "/api/health")).json()) as { examples: string };
  const own = (await post("/api/scenes", { from: examples })) as { scene: string };
  const made = (await post("/api/scenes/" + own.scene + "/sessions", {})) as { session: string; view: string };
  const scene = site + made.view;

  // without a headset nothing is offered
  {
    const page = await open(scene, false);
    await page.waitFor("document.querySelector('.rw-toolbar') && window.__synergonView?.counts()?.renders > 0", "the 3D view without a headset", 60_000);
    await sleep(500);
    assert.equal(await page.evaluate("document.querySelectorAll('.rw-tool[aria-label^=\"Virtual reality\"], .rw-tool[aria-label^=\"Mixed reality\"]').length"), 0, "headset buttons in a browser without a headset");
    assert.equal(await page.evaluate(CODE), 0, "a browser without a headset loaded the headset's code");
    await page.close();
  }

  // a scene
  const page = await open(scene);
  await page.waitFor("document.querySelector('.rw-toolbar') && document.querySelector('.rv-stage')?.dataset.view === '3d' && window.__synergonView?.counts()?.renders > 0", "the 3D view", 60_000);
  await page.waitFor(`(async () => { const a = window.__synergonView.counts().renders; await new Promise((r) => setTimeout(r, 700)); return window.__synergonView.counts().renders === a && !document.querySelector('.rv-progress:not([hidden])') && document.querySelector('.rv-stage').dataset.look === 'full'; })()`, "a still 3D view", 90_000);
  const VR = "document.querySelector('.rw-tool[aria-label^=\"Virtual reality\"]').click()", MR = "document.querySelector('.rw-tool[aria-label^=\"Mixed reality\"]').click()";
  assert.equal(await page.evaluate("document.querySelectorAll('.rw-tool[aria-label^=\"Virtual reality\"], .rw-tool[aria-label^=\"Mixed reality\"]').length"), 2, "the two headset buttons");
  assert.equal(await page.evaluate(CODE), 1, "the headset's code is not the one script it should be");
  const size = "(c => [c.width, c.height])(document.querySelector('.rv-stage canvas'))", sized = await page.evaluate(size);

  // standing, in virtual reality: on the floor at the wearer's height; nothing clear
  await enter(page, VR, "the scene");
  const start = await head(page), from = await page.evaluate("window.__synergonView.headsetStart()") as { at: number[]; look: number[] };
  assert(flat(start, from.at) < .001 && heading(await look(page), from.look) < .001, "standing: the wearer does not start where the view says, facing as it does");
  assert(Math.abs(start[1]! - 1.6) < .01, "standing: the eyes are not at the wearer's height above the floor (" + start[1] + ")");
  // nobody starts inside a thing or a person
  const releases = await releasesAt(site + "/api/catalog"), { view } = await readScene(site + "/api/scenes/" + made.session, releases);
  assert(freeFloor(view, releases, .499)(start[0]!, -start[2]!), "standing: the wearer starts in or against an object or a person (" + start + ")");
  const first = await seen(page, "scene-vr.png");
  assert.equal(first.clear, 0, "virtual reality left part of the picture clear");
  // the left stick walks (1.2 m/s), the right turns 30° a step, A goes back
  await stick(page, 0, 0, -1, 600);
  const walked = flat(await head(page), start);
  assert(walked > .35 && walked < 1.1, "the left stick did not walk at a calm pace (" + walked.toFixed(2) + " m in 0.6 s)");
  assert((await seen(page)).sum !== first.sum, "the picture did not change when the wearer walked");
  const faced = await look(page), stood = await head(page);
  await stick(page, 1, 1, 0, 400);
  const turned = heading(await look(page), faced);
  assert(Math.abs(turned - 30) < .001 && flat(await head(page), stood) < .001, "the right stick did not turn one step of 30° on the spot (" + turned.toFixed(1) + "°)");
  // also after a real step and a real turn of the head
  await page.evaluate("window.__xr.head.p[0] += .5; window.__xr.head.yaw -= 1"); await sleep(150);
  await press(page, 1, 4);
  assert(near(await head(page), start, .001) && heading(await look(page), from.look) < .001, "A did not go back to the start");
  // people breathe: they are drawn anew while the headset shows them
  const bodies = "window.__synergonView.motion()?.body ?? 0", breaths = await page.evaluate(bodies) as number;
  await page.waitFor(`(${bodies}) > ${breaths + 5}`, "the people in the scene breathing in the headset", 10_000);
  // nothing in a room is held
  await page.evaluate("window.__xr.press(1, 1, true)"); await sleep(200); await page.evaluate("window.__xr.move(1, .3, 0)"); await sleep(300);
  assert(near(await page.evaluate(`${H}.held()`), [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], 1e-9), "a grip moved something in a room");
  await page.evaluate("window.__xr.press(1, 1, false); window.__xr.move(1, 0, 0)");
  await leave(page);
  // the page as it was: its own frames, its own size, and it draws again
  const r0 = await page.evaluate("window.__synergonView.counts().renders") as number;
  await page.evaluate("window.__synergonView.redraw()");
  await page.waitFor(`window.__synergonView.counts().renders > ${r0}`, "a drawing after the headset", 10_000);
  assert.deepEqual(await page.evaluate(size), sized, "the canvas did not get its size back");

  // seated: exactly in the operator's eye
  await page.evaluate("document.querySelector('.rw-tool[aria-label=\"Operator’s eye\"]').click()");
  await page.waitFor("window.__synergonView.link().eye === true", "the operator's eye", 30_000);
  await enter(page, VR, "the operator's eye");
  const eye = await head(page), seat = await page.evaluate("window.__synergonView.headsetStart()") as { at: number[]; look: number[] };
  assert(near(eye, seat.at, .001) && heading(await look(page), seat.look) < .001, "seated: the wearer's eyes are not where the operator's are, facing as they do");
  assert(eye[1]! > .9 && eye[1]! < 1.5, "seated: the eyes are not at a seated operator's height (" + eye[1] + ")");
  await seen(page, "eye-vr.png");
  await leave(page);
  await page.evaluate("document.querySelector('.rw-tool[aria-label=\"Operator’s eye\"]').click()");
  await page.waitFor("window.__synergonView.link().eye !== true", "the operator's eye off", 10_000);

  // mixed reality: the room's floor, walls and ceiling are not drawn, and what is not drawn is clear
  await enter(page, MR, "the scene in mixed reality");
  const mixed = await seen(page, "scene-mr.png");
  assert(mixed.clear > .15, "mixed reality: the wearer's room does not show (" + (mixed.clear * 100).toFixed(0) + " % clear)");
  await leave(page);
  assert.deepEqual(errors(page), [], "the page reported errors");
  await page.close();

  // a component: standing back from it, a floor and sky in virtual reality, a grip that takes hold of it
  const list = ((await (await fetch(site + "/components/index.json")).json()) as CardList).filter((c) => c.model);
  assert(list.length, "no component with a model");
  const card = await open(site + "/components/" + hrefOf({ id: list[0]!.id }));
  await card.waitFor("document.querySelector('.cp-stage')?.dataset.state === 'ready' && window.__components?.view?.placed && !window.__components.view.move", "the component", 60_000);
  const tool = (label: string) => `[...document.querySelectorAll('.cp-tools .cp-tool')].find((b) => b.textContent === ${JSON.stringify(label)})`;
  await card.waitFor(`${tool("Virtual reality")} && ${tool("Mixed reality")}`, "the headset buttons on the component page", 10_000);
  await enter(card, `${tool("Virtual reality")}.click()`, "the component");
  const there = await head(card);
  const stands = there[1]! - (await card.evaluate("window.__components.view.floor.position.y") as number);
  assert(Math.abs(stands - 1.6) < .01, "the component: the eyes are not at the wearer's height above its floor (" + stands + ")");
  const look0 = await seen(card, "component-vr.png");
  assert.equal(look0.clear, 0, "the component in virtual reality has no floor or sky");
  const MIDDLE = "(v => v.bounds().getCenter(v.camera.position.clone()).toArray())(window.__components.view)";
  const middle = await card.evaluate(MIDDLE) as number[];
  const held = () => card.evaluate(`${H}.held()`) as Promise<number[]>;
  const apply = (m: number[], p: number[]) => [0, 1, 2].map((r) => m[r]! * p[0]! + m[4 + r]! * p[1]! + m[8 + r]! * p[2]! + m[12 + r]!);
  // a component lower than a worktop stands on a plinth, its top at 0.9 m (the first with a model is)
  const rest = await held(), top = await card.evaluate("(v => v.bounds().max.y - v.floor.position.y)(window.__components.view)") as number;
  assert(near(rest, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, Math.max(0, .9 - top), 0, 1], 1e-9), "the component does not stand on a plinth to 0.9 m (its top " + top.toFixed(2) + " m)");
  // taken hold of with the right grip, the hand moves 0.3 m to its right and turns a quarter about the vertical
  await card.evaluate("window.__xr.press(1, 1, true)"); await sleep(200);
  await card.evaluate("window.__xr.move(1, .3, Math.PI / 2)"); await sleep(300);
  let m = await held();
  assert(Math.abs(Math.hypot(...apply(m, middle).map((x, i) => x - apply(rest, middle)[i]!)) - .3) < .005, "the middle did not move as far as the hand (0.3 m)");
  assert(near([m[0]!, m[2]!, m[8]!, m[10]!], [0, -1, 1, 0], 1e-4) && Math.abs(m[5]! - 1) < 1e-4, "the model did not turn a quarter about the vertical with the hand");
  assert((await seen(card)).sum !== look0.sum, "the picture did not change when the model was moved");
  // let go: it stays; A puts it back
  await card.evaluate("window.__xr.press(1, 1, false)"); await card.evaluate("window.__xr.move(1, 0, 0)"); await sleep(300);
  assert(near(await held(), m, 1e-9), "the model did not stay where it was let go");
  await press(card, 1, 4);
  assert(near(await held(), rest, 1e-9), "A did not put the model back");
  await leave(card);
  // the page as it was: its canvas clear round the model again
  assert(await card.evaluate(CLEAR) as number > .2, "the component page did not get its clear picture back");
  // and at rest again: it asks for no frames. The figure of a person for scale comes some four seconds after the page opened and draws six
  // frames as it arrives: only once that person stands whole, or none was asked for, has the page come to rest. Counting in a fixed half second
  // before that, this row failed wherever the two met (27 December 2026).
  await card.waitFor("(v => !v.asked || !!(v.met && v.someone?.complete))(window.__components.view)", "the person beside the component to stand whole", 60_000);
  assert(await card.evaluate("(async () => { const wait = (ms) => new Promise((r) => setTimeout(r, ms)); await wait(1000); const n = window.__xr.requests; await wait(500); return window.__xr.requests - n; })()") as number < 3, "the page keeps drawing after the headset");
  await enter(card, `${tool("Mixed reality")}.click()`, "the component in mixed reality");
  assert((await seen(card, "component-mr.png")).clear > .3, "the component in mixed reality covers the wearer's room");
  await leave(card);
  assert.deepEqual(errors(card), [], "the component page reported errors");
  await card.close();
  console.log(`Passed the headset: offered only with one; a scene standing (walk, turn, back) and seated in the operator's eye, nothing held there, mixed reality without the room; a component with a floor, moved and turned by a grip, put back; both pages as before afterwards. Pictures: ${temp}`);
} finally {
  await browser.close();
  service.close();
  if (!process.env.SYNERGON_KEEP) rmSync(temp, { recursive: true, force: true });
}

