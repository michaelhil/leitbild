// window.lab: the drive lab's commands in the lab's page, for an agent or for the owner in the browser's console. `lab.help()` lists them.
// Only the lab's page has it (./page.ts, built by ./serve.ts in place of ../page.ts); the released page never includes this file.
// Every command returns plain data; those that take time return a promise that settles when the thing is done. Every command but help, log
// and play that did not fail is written to `lab.log()`, which `lab.play(list)` runs again: how a session is repeated after a reload.
// Settings changed here are kept for this browser tab (sessionStorage) and taken again when the page loads, before the world is made.
import { Color } from "three"; import { change, defaults, settings, SETTINGS, type Name } from "../settings.ts";
import type { Found } from "../names.ts"; import { World } from "../world.ts";
import { named, show } from "../register.ts"; import { bearingOf, eyeAsked, keysOf, logged, textOf, turns, type Entry } from "./rules.ts"; import { CHANNEL, type Heard } from "./watch.ts"; import { frameFigures, middle, timingOf } from "./timing.ts"; import { fillOf, greyOf, skyOf, WIDE, type Seen } from "./fill.ts"; import { listen, now as clock, take, type Ev } from "../trace.ts";

/** What the page itself offers (../visit.ts sets it once the map's names have come). */
interface Visiting { go(e: number, n: number, title: string): Promise<void>; find(name: string): Found; readonly world?: World; readonly live: boolean; readonly at: { east: number; north: number; turn: number }; readonly way: string; hold(turn: number, tilt: number, high: number): void }
const page = () => (window as { visiting?: Visiting }).visiting;
const KEEP = "norway-lab.settings", RESUME = "norway-lab.resume", WAYS = ["Walk", "Drive", "Fly"];
const $ = (id: string) => document.getElementById(id)!, text = (id: string) => { const e = $(id); return e.hidden ? "" : e.textContent ?? ""; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

// what went wrong: console errors and warnings, uncaught errors, failed requests, of the page and (by ./watch.ts) of its builders
const all: Heard[] = []; let fresh: Heard[] = [];
const hear = (h: Heard) => { all.push(h); fresh.push(h); if (all.length > 500) all.shift(); if (fresh.length > 500) fresh.shift(); };
new BroadcastChannel(CHANNEL).onmessage = ({ data }: MessageEvent<Heard>) => hear({ ...data, from: "builder" });
for (const kind of ["error", "warn"] as const) { const was = console[kind].bind(console); console[kind] = (...a: unknown[]) => { hear({ kind: "console " + kind, text: a.map(textOf).join(" ").slice(0, 500), from: "page" }); was(...a); }; }
addEventListener("error", (e: ErrorEvent) => hear({ kind: "error", text: `${e.message} (${e.filename}:${e.lineno})`, from: "page" }));
addEventListener("unhandledrejection", (e: PromiseRejectionEvent) => hear({ kind: "unhandled rejection", text: String((e.reason as Error)?.message ?? e.reason), from: "page" }));
{ const was = fetch.bind(window); window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => { const url = String(input instanceof Request ? input.url : input); try { const r = await was(input, init); if (r.status >= 400) hear({ kind: "request", text: `${r.status} ${url}`, from: "page" }); return r; } catch (e) { if ((e as Error).name !== "AbortError") hear({ kind: "request", text: `failed ${url}: ${(e as Error).message}`, from: "page" }); throw e; } }) as typeof fetch; }

// the page's timing marks (../trace.ts), on from before the page starts: those of the last go, for KEEP_MS from it at most, when the place
// it opened settled (every square within reach at its detail), and the draws of a frames measure while one runs
listen(); const KEEP_MS = 300_000, FLUSH_MS = 600; let marks: Ev[] = [], settledAt: number | undefined, drawing: number[] | undefined;
const gather = () => { const got = take(), k = got.findLastIndex((e) => e.k === "go.start"); if (k >= 0) { marks = got.slice(k); settledAt = undefined; } else if (marks.length) { const end = marks[0]!.s + KEEP_MS; for (const e of got) if (e.s <= end) marks.push(e); } if (drawing) for (const e of got) if (e.k === "draw") drawing.push(e.e - e.s); };

// what is done round every picture the page draws, while a command wants it: the graphics card's clock (frames), a small copy of the picture (fill)
let around: { before?: (w: World) => void; after?: (w: World) => void } | undefined; { const was = World.prototype.draw; World.prototype.draw = function (whole) { around?.before?.(this); was.call(this, whole); around?.after?.(this); }; }
/** The graphics card's own milliseconds for each picture, by its timer (EXT_disjoint_timer_query_webgl2), round the whole picture with its shadow; nothing where the browser has no such timer. */
function cardClock(gl: WebGL2RenderingContext) {
  const x = gl.getExtension("EXT_disjoint_timer_query_webgl2") as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null; if (!x) return undefined; const asked: WebGLQuery[] = [], ms: number[] = []; let on = false;
  const read = () => { const broken = gl.getParameter(x.GPU_DISJOINT_EXT) as boolean; while (asked.length && gl.getQueryParameter(asked[0]!, gl.QUERY_RESULT_AVAILABLE)) { const q = asked.shift()!; if (!broken) ms.push(gl.getQueryParameter(q, gl.QUERY_RESULT) as number / 1e6); gl.deleteQuery(q); } };
  return { ms, before() { read(); if ((on = asked.length < 16)) { const q = gl.createQuery()!; asked.push(q); gl.beginQuery(x.TIME_ELAPSED_EXT, q); } }, after() { if (on) gl.endQuery(x.TIME_ELAPSED_EXT); }, async rest() { for (let k = 0; k < 20 && asked.length; k++) { await sleep(20); read(); } } };
}
/** A small copy of the picture just drawn, read in the same task (the page keeps no drawing buffer): its dots, red, green, blue, alpha. */
const small = (() => { let c: OffscreenCanvasRenderingContext2D | undefined; return (w: World) => { const from = w.renderer.domElement, high = Math.round(WIDE * from.height / from.width); if (c?.canvas.height !== high) { c = new OffscreenCanvas(WIDE, high).getContext("2d", { willReadFrequently: true })!; c.imageSmoothingQuality = "high"; } c!.drawImage(from, 0, 0, WIDE, high); return c!.getImageData(0, 0, WIDE, high).data; }; })();

// frames and motion, picture by picture
const frames: number[] = [], track: [number, number, number][] = [];
const tick = (t: number) => { requestAnimationFrame(tick); gather(); if (settledAt === undefined && marks.length && page()?.live && page()!.world?.country.settled) settledAt = clock(); frames.push(t); while (frames[0]! < t - 5000) frames.shift(); const v = page(); if (v?.live) { track.push([t, v.at.east, v.at.north]); while (track[0]![0] < t - 1000) track.shift(); } else track.length = 0; };
requestAnimationFrame(tick);

// settings kept for this tab, taken before the page makes its world
const kept = () => { const d = defaults(), out: Record<string, unknown> = {}; for (const [k, v] of Object.entries(settings)) if (v !== d[k as Name]) out[k] = v; return out; };
const keep = () => sessionStorage.setItem(KEEP, JSON.stringify(kept()));
try { for (const [k, v] of Object.entries(JSON.parse(sessionStorage.getItem(KEEP) ?? "{}") as Record<string, unknown>)) change(k, v); } catch (e) { console.warn("drive lab: the kept settings were not taken: " + (e as Error).message); sessionStorage.removeItem(KEEP); }

/** The page, once it has its names and its picture (waits for both). */
async function ready(ms = 60_000) { const t0 = performance.now(); for (;;) { const v = page(); if (v) return v; if (performance.now() - t0 > ms) throw new Error("the page has not started (no map?): " + text("wait")); await sleep(50); } }
const wayOf = (mode: string) => { const w = WAYS.find((t) => t.toLowerCase() === String(mode).toLowerCase()); if (!w) throw new Error(`mode is ${WAYS.join(", ").toLowerCase()}`); return w; };
type Spot = { east: number; north: number; turn: number };
const where = (at: Spot) => ({ east: round(at.east), north: round(at.north), heading: round(((at.turn * 180 / Math.PI) % 360 + 360) % 360) });
/** The last place that stood, and its mode: what mode, state and rebuild go by while no place is shown (a go runs, or the last one failed). */
let last: Spot & { mode: string } | undefined;
const here = (v: Visiting) => v.live ? { east: v.at.east, north: v.at.north, turn: v.at.turn, mode: v.way } : last;
/** The settings marked "rebuild" as the world was made with them; those that differ now show only after lab.rebuild(). */
const REBUILT = Object.keys(SETTINGS).filter((k) => SETTINGS[k as Name].shows === "rebuild") as Name[]; const snapshot = () => Object.fromEntries(REBUILT.map((k) => [k, settings[k]])) as Partial<Record<Name, unknown>>;
let made = snapshot();   // until the world is made (by a go of the lab or of the page), the settings of now are what it will be made with
const stale = () => page()?.world ? REBUILT.filter((k) => settings[k] !== made[k]) : [];
const nextGo = turns();
/** Goes, and settles when the first picture stands. */
async function travel(v: Visiting, e: number, n: number, mode: string) {
  const t0 = performance.now(), mine = nextGo(); if (!v.world) made = snapshot(); await v.go(e, n, mode);
  if (!mine()) throw new Error("replaced by a later go"); if (!v.live) throw new Error(`the place did not open: ${text("wait") || "no picture came"}`); last = { ...v.at, mode: v.way };
  return { mode: v.way, place: text("here"), ...where(v.at), seconds: round((performance.now() - t0) / 1000, 2) }; }

/** The eye as the camera has it now: above the sea and the ground, and the pitch of its look (degrees, negative looks down). */
const eyeNow = (w: World) => { const eye = w.camera.position, m = w.camera.matrixWorld.elements; return { eyeAboveSea: round(eye.y), eyeAboveGround: round(eye.y - w.ground(eye.x, eye.z, eye.y)), pitch: round(bearingOf(-m[8]!, -m[9]!, m[10]!).pitch) }; };
/** Waits until the squares round the eye stand and the picture has all its detail (the page's own `settled` and `framed`), three looks running; says so after `ms`. */
async function detailed(w: World, ms = 120_000) { const t0 = performance.now(); for (let calm = 0; calm < 3; await sleep(100)) { if (w.country.failed) throw new Error("the map stopped loading: " + w.country.failed); if (performance.now() - t0 > ms) throw new Error(`the squares in view did not all stand in detail within ${ms / 1000} s (${w.country.state.coming.length} squares coming, ${w.pieces.late} pieces late): ${text("wait") || "no word on the page"}`); calm = w.country.settled && w.country.framed && w.standing.settled ? calm + 1 : 0; } }

type Command = { args: string; what: string; example: string; run: (...a: never[]) => unknown };
const commands: Record<string, Command> = {
  help: { args: "", what: "Every command with its arguments and one line.", example: "lab.help()", run: () => Object.entries(commands).map(([name, c]) => ({ command: `lab.${name}(${c.args})`, what: c.what, example: c.example })) },
  go: { args: "place | [east, north], mode?", what: "Goes to a place by its name (as the page's search finds it; \"Nes, Gran\" picks one of several) or to east, north on the national grid, on foot, by car or in the air (mode: walk, drive, fly; left out: as now). Settles when the first picture stands, with the seconds it took.", example: "await lab.go(\"Lillehammer\", \"drive\")",
    run: async (to: string | [number, number] | { east: number; north: number }, mode?: string) => {
      const v = await ready(), way = mode === undefined ? v.way : wayOf(mode); let e: number, n: number, found: object | undefined;
      if (typeof to === "string") { const f = v.find(to); if ("none" in f) throw new Error(`no place is called "${to}"${f.near.length ? "; nearly the same: " + f.near.join(", ") : ""}`); const p = "place" in f ? f.place : f.several[0]!; found = { name: p.name, kind: p.kind, municipality: p.municipality, county: p.county, ...("several" in f ? { others: f.several.slice(1).map((q) => q.exact) } : {}) }; e = p.east; n = p.north; }
      else if (Array.isArray(to)) [e, n] = to; else ({ east: e, north: n } = to);
      if (!Number.isFinite(e) || !Number.isFinite(n)) throw new Error("go takes a name, [east, north] or { east, north }"); return { asked: to, ...(found ? { found } : {}), ...await travel(v, e, n, way) };
    } },
  eye: { args: "{ east, north, above | aboveSea, heading?, pitch? | lookAt? }", what: "Puts the eye in the air at east, north, `above` metres over the ground there (or `aboveSea`), looking along heading (degrees clockwise from north, 0 left out) and pitch (degrees, negative looks down, 0 left out) or at lookAt [east, north, metres above the ground there?], and holds it until a key or the next command moves it. Settles when the squares in view stand in detail; says the eye as placed.", example: "await lab.eye({ east: -33882, north: 6731426, above: 8, lookAt: [-33882, 6731486, 2] })",
    run: async (ask: unknown) => {
      const a = eyeAsked(ask), v = await ready(), t0 = performance.now(); await travel(v, a.east, a.north, wayOf("fly")); const w = v.world!, c = w.country, ground = (e: number, n: number) => c.height(...c.into(e, n));
      const g = ground(a.east, a.north) ?? 0, high = a.above ?? a.aboveSea! - g, eyeSea = g + high, put = (heading: number, pitch: number) => v.hold(heading * Math.PI / 180, pitch * Math.PI / 180, high);
      if (a.at) { const at = a.at, aim = () => bearingOf(at[0] - a.east, (ground(at[0], at[1]) ?? g) + at[2] - eyeSea, at[1] - a.north); put(aim().heading, aim().pitch); await detailed(w); put(aim().heading, aim().pitch); }   // the ground at the target is known only once its square stands
      else put(a.heading, a.pitch);
      await detailed(w); await new Promise((r) => requestAnimationFrame(r)); await new Promise((r) => requestAnimationFrame(r)); last = { ...v.at, mode: v.way };
      return { ...where(v.at), ...eyeNow(w), seconds: round((performance.now() - t0) / 1000, 2) };
    } },
  mode: { args: "walk | drive | fly", what: "Walks, drives or flies on from where the visitor is now; settles when the picture stands.", example: "await lab.mode(\"fly\")",
    run: async (mode: string) => { const way = wayOf(mode), v = await ready(), at = here(v); if (!at) throw new Error("no place has stood yet: go somewhere first"); return travel(v, at.east, at.north, way); } },
  set: { args: "name?, value?", what: "Sets one setting (lab.settings() lists them); without a value sets it back to its default, without a name sets all back. Says whether the change shows now or after lab.rebuild().", example: "await lab.set(\"fog\", 0.001)",
    run: async (name?: string, value?: number | boolean) => {
      if (name === undefined) { const before = kept(); for (const [k, s] of Object.entries(SETTINGS)) change(k, s.value); keep(); if (!page()?.world) made = snapshot(); return { reset: Object.keys(before), shows: Object.keys(before).some((k) => SETTINGS[k as Name].shows === "rebuild") ? "rebuild" : "now" }; }
      const r = change(name, value === undefined && Object.hasOwn(SETTINGS, name) ? SETTINGS[name as Name].value : value); keep(); if (!page()?.world) made = snapshot(); return { ...r, ...(r.shows === "rebuild" ? { note: page()?.world ? "shows after lab.rebuild()" : "shows with the first go" } : {}) };
    } },
  settings: { args: "", what: "Every setting: its value now, default, range, what it does and when a change shows.", example: "lab.settings()",
    run: () => Object.fromEntries(Object.entries(SETTINGS).map(([k, s]) => [k, { value: settings[k as Name], ...(settings[k as Name] !== s.value ? { changed: true } : {}), default: s.value, ...("min" in s ? { min: s.min, max: s.max } : {}), ...("whole" in s ? { whole: true } : {}), what: s.what, shows: s.shows }])) },
  rebuild: { args: "", what: "Loads the page again with the settings of now and comes back to the same spot and mode: how a setting marked \"rebuild\" shows. Then lab.ready settles with what the go back says.", example: "lab.rebuild()",
    run: () => { const v = page(), at = v && here(v); keep(); sessionStorage.setItem(RESUME, JSON.stringify({ log, heard: { all, fresh }, ...(at ? { east: at.east, north: at.north, mode: at.mode } : {}) })); setTimeout(() => location.reload(), 50); return { reloading: true, settings: kept(), back: at ? { mode: at.mode, ...where(at) } : "no place has stood yet: the page opens at its map" }; } },
  state: { args: "", what: "What the page is doing: place, mode, position and heading, speed, height, squares built and waited for, builders busy, frames per second over the last 5 s, the bar's words, settings changed.", example: "await lab.state()",
    run: async () => {
      const v = page(), at = v && here(v), w = v?.world, c = w?.country, gaps = frames.slice(1).map((t, k) => t - frames[k]!), span = (frames.at(-1)! - frames[0]!) / 1000, a = track[0], b = track.at(-1);
      const eye = w?.camera.position, s = c?.state;
      return { live: !!v?.live, ...(v?.live ? {} : { note: at ? "no place is shown now (a go runs, or the last failed): mode and position are of the last place that stood" : "no place has stood yet" }), mode: at?.mode, place: text("here"), ...(at ? where(at) : {}), speedKmh: a && b && b[0] > a[0] ? round(Math.hypot(b[1] - a[1], b[2] - a[2]) / ((b[0] - a[0]) / 1000) * 3.6) : 0,
        ...(eye && w ? eyeNow(w) : {}), bar: [...document.querySelectorAll<HTMLElement>(".dr-says, .dr-reads")].filter((e) => !e.hidden).map((e) => e.innerText.replace(/\s+/g, " ").trim()).filter(Boolean).join(" · "), waiting: text("wait"), lost: text("gone"),
        squares: s ? { built: s.squares.length, coming: s.coming.length, settled: c!.settled, latePieces: w!.pieces.late } : undefined, builders: w ? { busy: c!.working, of: w.pieces.working.length } : undefined,
        fps: span > 0 ? round((frames.length - 1) / span) : 0, slowestFrameMs: gaps.length ? round(Math.max(...gaps)) : 0, ...(c?.failed ? { failed: c.failed } : {}), settingsChanged: kept(), ...(stale().length ? { needRebuild: stale() } : {}) };
    } },
  stands: { args: "sets?", what: "What stands in the special places within reach, once all of it has come: each part with its place, set and component, whether it is drawn, and for its first unit its spot on the national grid, its height above the sea (y), and the ground and the water there. `sets` (\"incident\", \"<place>/afloat\") are shown from now on beside what always stands; left out: as now.", example: "await lab.stands([\"incident\"])",
    async run(sets) { const v = await ready(); if (sets) show(named([sets].flat() as string[])); if (!v.world) throw new Error("nowhere yet: lab.go first"); await sleep(200); await detailed(v.world); return v.world.standing.state; } },
  errors: { args: "all?", what: "Console errors and warnings, uncaught errors and failed requests (of the page and its builders) since last asked; lab.errors(true): since the page opened (across lab.rebuild: the first page).", example: "await lab.errors()",
    run: async (everything?: boolean) => { const out = everything ? [...all] : fresh; fresh = []; return out; } },
  picture: { args: "{ width?, type?, quality? }", what: "The 3-D view as a data address (image/jpeg or image/png), `width` dots wide (default 960), as tall as the view's shape asks.", example: "(await lab.picture({ width: 640 })).data",
    run: async ({ width = 960, type = "jpeg", quality = .85 }: { width?: number; type?: "jpeg" | "png"; quality?: number } = {}) => {
      const w = page()?.world; if (!w) throw new Error("there is no 3-D view yet: go somewhere first"); if (type !== "jpeg" && type !== "png") throw new Error("type is jpeg or png");
      await new Promise((r) => requestAnimationFrame(r)); const from = w.renderer.domElement, out = Object.assign(document.createElement("canvas"), { width: Math.round(width), height: Math.round(width * from.height / from.width) });
      w.draw(true); out.getContext("2d")!.drawImage(from, 0, 0, out.width, out.height);   // read in the same task as it was drawn: the page keeps no drawing buffer
      return { width: out.width, height: out.height, type: "image/" + type, data: out.toDataURL("image/" + type, quality) };
    } },
  keys: { args: "key | [keys], ms?, times?", what: "Presses the page's own keys (as KeyboardEvent.code names them: KeyW, ArrowUp, Space, ShiftLeft) and holds them for ms (0: a tap), `times` over; says how far the visitor went. Any other key name is refused with the list.", example: "await lab.keys(\"KeyW\", 4000)",
    run: async (keys: string | string[], ms = 0, times = 1) => {
      const list = keysOf(keys), v = await ready(); if (!v.live) throw new Error("the page takes keys only while a place is shown: go somewhere first"); const from = where(v.at), t0 = performance.now();
      const send = (type: string, code: string) => dispatchEvent(new KeyboardEvent(type, { code, key: code === "Space" ? " " : code.replace(/^Key/, "").toLowerCase(), bubbles: true }));
      for (let k = 0; k < times; k++) { for (const code of list) send("keydown", code); await sleep(ms); for (const code of [...list].reverse()) send("keyup", code); if (k < times - 1) await sleep(120); }
      await new Promise((r) => requestAnimationFrame(r)); const to = where(v.at); return { keys: list, ms, times, seconds: round((performance.now() - t0) / 1000, 2), from, to, metres: round(Math.hypot(to.east - from.east, to.north - from.north)) };
    } },
  timing: { args: "ms?", what: "Where the seconds of the last go went: seconds from the pick to the first picture and to settled (every square within reach stands at its detail), the steps before the first picture, and before it and after it the builders' thread-seconds by part, the waits on files and the page's own seconds by part (the README says what each figure means). Waits until settled, ms at most (120000 left out).", example: "await lab.timing()",
    run: async (ms = 120_000) => {
      const v = await ready(), t0 = performance.now(); while (settledAt === undefined && performance.now() - t0 < ms) { if (v.world?.country.failed) throw new Error("the map stopped loading: " + v.world.country.failed); await sleep(50); }
      await sleep(Math.max(0, (settledAt ?? clock()) + FLUSH_MS - clock())); gather();   // the builders send their marks four times a second
      return { ...timingOf(marks, settledAt), ...(settledAt === undefined ? { note: `not settled within ${ms / 1000} s` } : {}) };
    } },
  fill: { args: "place | [east, north], mode?", what: "Goes as lab.go does and says how fast the picture fills, over the land in it alone (the sky does not count): seconds from the pick until anything is drawn, until the land looks half and nine tenths as it does once everything stands, and `index`, the seconds spent looking at what was still missing (less is better). It copies ten small pictures a second meanwhile, so take the start-up times from a go without it.", example: "await lab.fill(\"Lillehammer\", \"drive\")",
    run: async (to: never, mode: never) => {
      const seen: { s: number; grey: Uint8Array }[] = []; let next = 0; if (around) throw new Error("another measure runs");
      around = { after(w) { const t = clock(); if (t < next) return; next = t + 100; seen.push({ s: t, grey: greyOf(small(w)) }); } };
      try {
        const went = await commands.go!.run(to, mode) as object, v = page()!, w = v.world!; for (const t0 = performance.now(); settledAt === undefined && performance.now() - t0 < 120_000; ) { if (w.country.failed) throw new Error("the map stopped loading: " + w.country.failed); await sleep(50); } if (settledAt === undefined) throw new Error("not settled within 120 s");
        around = undefined; await new Promise((r) => requestAnimationFrame(r)); w.draw(true); const last = greyOf(small(w)), sky = w.scene.children.find((o) => (o as { isSky?: boolean }).isSky)!, r = w.renderer, was = r.getClearColor(new Color()), alpha = r.getClearAlpha();
        sky.visible = false; r.setClearColor(0xff00ff, 1); w.draw(true); const open = skyOf(small(w)); sky.visible = true; r.setClearColor(was, alpha); w.draw(true);
        const G0 = marks[0]!.s; return { ...went, settled: round((settledAt - G0) / 1000, 2), fill: fillOf(seen.filter((s) => s.s >= G0).map((s): Seen => ({ t: s.s - G0, grey: s.grey })), last, open, WIDE) };
      } finally { around = undefined; }
    } },
  frames: { args: "{ seconds?, move? }", what: "Runs the page for so long (10 s left out) standing still (move \"still\", left out), driving with W held (\"drive\") or flying straight on (\"fly\"; both from here, in that mode), and says the frame times (ms between pictures: middle, 95th percentile, worst, count), the page's draw call's own ms, the graphics card's own ms (gpuMs, by its timer; null where the browser has none), draw calls and triangles by the renderer's counters, the graphics card, and whether the page was hidden or without focus (a browser may slow such a page).", example: "await lab.frames({ seconds: 10, move: \"drive\" })",
    run: async ({ seconds = 10, move = "still" }: { seconds?: number; move?: string } = {}) => {
      const MOVES: Record<string, string | undefined> = { still: undefined, drive: "Drive", fly: "Fly" }; if (!Object.hasOwn(MOVES, move)) throw new Error("move is still, drive or fly"); if (!(seconds > 0 && seconds <= 120)) throw new Error("seconds from 0 to 120");
      const v = await ready(); if (!v.live) throw new Error("frames are measured while a place is shown: go somewhere first"); const way = MOVES[move]; if (way && v.way !== way) await travel(v, v.at.east, v.at.north, way);
      const w = v.world!, info = w.renderer.info.render, gaps: number[] = [], calls: number[] = [], triangles: number[] = [], from = where(v.at); let last = 0, on = true; const ticks = cardClock(w.renderer.getContext() as WebGL2RenderingContext); if (around) throw new Error("another measure runs"); around = ticks; drawing = [];
      const frame = (t: number) => { if (!on) return; if (last) { gaps.push(t - last); calls.push(info.calls); triangles.push(info.triangles); } last = t; requestAnimationFrame(frame); }; requestAnimationFrame(frame);
      try { if (way) await commands.keys!.run("KeyW" as never, seconds * 1000 as never); else await sleep(seconds * 1000); } finally { around = undefined; on = false; } await ticks?.rest(); const draws = drawing; drawing = undefined;
      const gl = w.renderer.getContext(), card = gl.getExtension("WEBGL_debug_renderer_info"), to = where(v.at), most = (l: number[]) => l.reduce((a, b) => Math.max(a, b), 0);
      return { move, seconds, frames: frameFigures(gaps), fps: round(gaps.length / (gaps.reduce((a, b) => a + b, 0) / 1000 || 1)), drawMs: frameFigures(draws), gpuMs: ticks ? frameFigures(ticks.ms) : null, drawCalls: { middle: middle(calls), most: most(calls) }, triangles: { middle: middle(triangles), most: most(triangles) },
        gpu: String(card ? gl.getParameter(card.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)), hidden: document.hidden, focused: document.hasFocus(), metres: round(Math.hypot(to.east - from.east, to.north - from.north)) };
    } },
  wait: { args: "ms", what: "Waits so long: for a batch that wants the page to go on by itself for a while.", example: "await lab.wait(2000)", run: async (ms: number) => { await sleep(ms); return { waited: ms }; } },
  log: { args: "", what: "Every command given since the page opened (across lab.rebuild: since the first page), as a list lab.play takes.", example: "copy(JSON.stringify(lab.log()))", run: () => log.map((c) => [...c]) },
  play: { args: "list", what: "Runs a list of commands again, one after the other, as lab.log() gave it ([[\"go\", \"Voss\"], [\"keys\", \"KeyW\", 3000]]); stops at the first that fails. A rebuild in it is skipped where the world was made with the settings of now; where a setting marked rebuild differs, play stops there and gives the rest to play after lab.rebuild(). Says what each returned.", example: "await lab.play(list)",
    run: async (list: Entry[]) => { const out: unknown[] = []; for (const [k, [name, ...a]] of list.entries()) {
      if (name === "rebuild") { const differ = stale(); if (differ.length) { out.push({ command: name, failed: `${differ.join(", ")} differ from what the world was made with: run lab.rebuild(), then play the rest`, rest: list.slice(k + 1) }); break; } out.push({ command: name, skipped: "the world was made with the settings of now" }); continue; }
      try { out.push({ command: name, result: await call(name, a) }); } catch (e) { out.push({ command: name, failed: (e as Error).message }); break; } } return out; } },
};
const UNLOGGED = new Set(["help", "log", "play"]);
let log: Entry[] = [];
function call(name: string, a: unknown[]) { const c = commands[name]; if (!c) throw new Error(`no command "${name}"; lab.help() lists them`); const run = () => (c.run as (...x: unknown[]) => unknown)(...a); return UNLOGGED.has(name) ? run() : logged(log, [name, ...a], run); }

/** After lab.rebuild: the log of before, and back to the same spot and mode. */
const resume = (() => { const r = sessionStorage.getItem(RESUME); if (!r) return undefined; sessionStorage.removeItem(RESUME); try { return JSON.parse(r) as { log: [string, ...unknown[]][]; heard?: { all: Heard[]; fresh: Heard[] }; east?: number; north?: number; mode?: string }; } catch { return undefined; } })();
/** A spot named in the address, as the sweep's findings give it (./sweep.ts): ?go=<east>,<north>&mode=walk|drive|fly. Gone after a lab.rebuild, which goes back to where the visitor was. */
const spot = (() => { const q = new URLSearchParams(location.search), g = q.get("go")?.split(",").map(Number); return g?.length === 2 && g.every(Number.isFinite) ? { east: g[0]!, north: g[1]!, mode: q.has("mode") ? wayOf(q.get("mode")!) : undefined } : undefined; })();
if (resume) { log = resume.log ?? []; all.unshift(...resume.heard?.all ?? []); fresh.unshift(...resume.heard?.fresh ?? []); }
const lab = { ...Object.fromEntries(Object.keys(commands).map((name) => [name, (...a: unknown[]) => call(name, a)])),
  /** Settles when the page is ready for commands; after lab.rebuild, with what the go back to the same spot said. */
  ready: (async () => { const v = await ready(120_000); return resume?.east !== undefined ? travel(v, resume.east, resume.north!, resume.mode ?? v.way) : spot ? travel(v, spot.east, spot.north, spot.mode ?? v.way) : { ready: true }; })() };
lab.ready.catch((e: Error) => console.warn("drive lab: " + e.message));
Object.assign(window, { lab }); console.info("drive lab: window.lab is here; lab.help() lists the commands");
