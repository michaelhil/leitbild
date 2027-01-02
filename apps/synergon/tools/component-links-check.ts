// bun tools/component-links-check.ts [component,… | --first] — the component page's address always says what is shown, for every component of the
// library, in headless Chrome. No component, part or job is named here. Every component is walked by pressing what its page offers; after each
// press the address and all that is seen are noted. Then: one address never stands for two pictures; the same address opened cold, by Back and
// while the model still loads shows what the press showed, and stays as it is; nothing moves once the page says it is ready; an address of
// something that is not there ends at the nearest thing that is, says so, and is corrected; the copy icon hands over the address in every
// mode; and the panel is resized, folded and opened again without the picture ever being empty.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CardList, ComponentCard } from "../shared/component-card.ts";
import { hrefOf, readAt, type At } from "../viewer/src/component-address.ts";
import { SIMULATIONS } from "../simulations/index.ts";
import { Browser, type Page } from "./render.ts";
import { serveRoom } from "./room-serve.ts";

const temp = mkdtempSync(join(tmpdir(), "synergon-links-")), service = await serveRoom({ port: 0, dataDir: temp }), site = service.url.origin + "/components/", browser = await Browser.launch();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), wrong: string[] = [], text = (x: unknown) => (JSON.stringify(x) ?? "nothing").slice(0, 150);
/** Four at a time: a page mostly waits. */
async function each<T>(all: readonly T[], run: (x: T) => Promise<void>) { const left = [...all]; await Promise.all([0, 1, 2, 3].map(async () => { for (let x; (x = left.shift()) !== undefined;) await run(x); })); }

/** All that is seen. Left out is what time alone decides: the clock and the readings of a simulation, and what they light and mark. */
interface Seen { address: string; at: At; title: string; heading: string; on: string[]; open: string[]; off: string[]; links: string[]; tabs: string[]; play?: string; sliders: number[]; person: boolean; look?: Record<string, unknown>; eye?: number[]; wide: number; gone: string; copy: number; busy: boolean }
const SEEN = `(() => {
  const c = window.__components, v = c?.view, stage = document.querySelector('.cp-stage'), state = stage?.dataset.state, model = !!v?.placed && !document.querySelector('.cp-canvas').hidden, l = model ? c.look() : undefined, run = !!document.querySelector('.cp-run');
  const texts = (s) => [...document.querySelectorAll(s)].map((e) => e.textContent), hrefs = (s) => [...document.querySelectorAll(s)].map((e) => e.getAttribute('href').split(/[?&]/).map((x, i) => i ? ' ' + x : x).sort().join('')), r = (x) => typeof x === 'number' ? Math.round(x * 1000) / 1000 : x, list = (o) => Object.entries(o ?? {}).filter((e) => e[1]).map(([k, x]) => k + ' ' + r(x)).sort(), person = model && !!v.someone?.object()?.visible;
  return { address: location.hash, at: c && Object.fromEntries(Object.entries(c.at()).filter((e) => e[1])), title: document.title, heading: document.querySelector('.cp-panel h1')?.textContent ?? '',
    on: texts('.cp-tabs [aria-current], .cp-panel [aria-pressed=true]:not(.cp-body), .cp-body[aria-pressed=true] strong:first-child, .cp-jobways [aria-current], .cp-works [aria-current], .cp-bar .cp-tool[aria-pressed=true]').filter((t) => !run || !t.endsWith('×')),
    open: texts('.cp-open > .cp-jobstep, .cp-fact[open] > summary .cp-name'), off: texts('.cp-off > a'), links: hrefs('.cp-panel a[href^="#"]'), tabs: [...document.querySelectorAll('.cp-tabs a')].map((e) => e.getAttribute('href')), play: run ? document.querySelector('.cp-bar .cp-main')?.textContent : undefined, sliders: [...document.querySelectorAll('.cp-panel input[type=range], .cp-bar input[type=range]')].map((e) => r(Number(e.value))), person,
    look: l && { part: l.part, rest: l.rest, hidden: [...l.hidden].sort(), cut: l.cut && { ...l.cut, at: r(l.cut.at) }, out: list(l.out), faint: [...l.faint ?? []].sort(), covers: [...l.covers ?? []].sort(), whole: [...l.whole ?? []].sort(), marks: run ? [] : list(l.marks), lit: run ? [] : [...l.lit ?? []].sort(), pose: list(l.pose) }, eye: model ? v.eye() : undefined,
    wide: document.querySelector('.cp-driven') ? 0 : Math.round(document.querySelector('.cp-panel')?.getBoundingClientRect().width ?? 0), gone: document.querySelector('.cp-gone')?.textContent ?? '', copy: document.querySelectorAll('.cp-title button').length,
    busy: !!c?.going || !document.querySelector('.cp-panel h1') || (state !== 'ready' && location.hash.length > 1 && !document.querySelector('.cp-nomodel')) || !!(v?.run || v?.move || v?.held || v?.turning) || (model && (v.asked !== person || window.__coming > 0)) };
})()`;
/** `far`: how far the model reaches towards the edges of the picture and the bar over its foot; 1 is the edge. `bare`: the parts that have no shape as the settings stand (a cover that is off). */
interface Reach { far: number; bare: string[] }
const REACH = `(() => { const v = window.__components.view, c = document.querySelector('.cp-canvas').getBoundingClientRect(), bar = document.querySelector('.cp-bar')?.getBoundingClientRect(), foot = bar ? (c.bottom - bar.top) / c.height * 2 : 0, bare = []; let far = 0;
  for (const m of v.placed.parts) { if (!m.visible) continue; if (!m.geometry.attributes.position.count) { bare.push(m.userData.roomMember); continue; } m.geometry.boundingBox ?? m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox; for (let i = 0; i < 8; i++) { const q = b.min.clone().set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(m.matrixWorld).project(v.camera); if (!Number.isFinite(q.x)) return { far: 99, bare }; far = Math.max(far, Math.abs(q.x), q.y, foot - q.y); } } return { far: Math.round(far * 100) / 100, bare }; })()`;
/** The model has to be inside the picture. A part without a shape is there once some choice of the settings gives it one, and is measured then; else it is gone. */
async function inside(p: Page, what: string) {
  let { far, bare } = await p.evaluate(REACH) as Reach; const CHOICES = "[...document.querySelectorAll('.cp-choices button')]";
  if (bare.length) for (const i of await p.evaluate(`${CHOICES}.flatMap((b, i) => b.getAttribute('aria-pressed') === 'true' ? [] : [i])`) as number[]) {
    await p.evaluate(`${CHOICES}[${i}].click()`); await settled(p, `${what}, choice ${i}`); const now = await p.evaluate(REACH) as Reach; far = Math.max(far, now.far); bare = bare.filter((n) => now.bare.includes(n)); if (!bare.length) break;
  }
  if (far > 1.005) wrong.push(`${what}: the model reaches ${far} of the way to the picture's edge`); if (bare.length) wrong.push(`${what}: ${bare} has no shape, whatever is chosen`);
}
/** In every page from its start: what is copied; how many people are still on their way (the one before stays until the next is there, and the page is ready meanwhile); and, once it is ready for the first time, whatever of the picture then still changes (`__late`). */
const WATCH = `Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t; } } });
  window.__late = []; window.__coming = 0; { let first, known; setInterval(() => { const c = window.__components, v = c?.view; if (v && v !== known) { known = v; const person = v.person; v.person = (...a) => { window.__coming++; return person.apply(v, a).finally(() => window.__coming--); }; } if (document.querySelector('.cp-stage')?.dataset.state !== 'ready' || !v?.placed) return; const l = c.look(), now = JSON.stringify([v.eye().map((x) => Math.round(x * 100) / 100), l.part, l.rest, l.hidden, l.cut, l.out, l.pose]); first ??= now; if (now !== first && window.__late.length < 1) window.__late.push(first + ' became ' + now); }, 16); }`;

/** Models wait until `__let()`. */
const HOLD = `{ const get = window.fetch, waiting = new Promise((r) => { window.__let = r; }); window.fetch = async (x, o) => { if (String(x?.url ?? x).split('?')[0].endsWith('.glb')) { window.__held = true; await waiting; } return get(x, o); }; }`;

async function open(address: string, o: { calm?: boolean; hold?: boolean; size?: [number, number] } = {}): Promise<Page> {
  const p = await browser.page("about:blank"); await p.viewport(...o.size ?? [1440, 900]); await p.call("Page.addScriptToEvaluateOnNewDocument", { source: WATCH });
  if (o.calm) await p.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  if (o.hold) await p.call("Page.addScriptToEvaluateOnNewDocument", { source: HOLD });
  await p.call("Page.navigate", { url: site + address }); await p.waitFor("document.querySelector('.cp-panel h1')", "the page at " + address); return p;
}
/** How long a picture may take. On Windows the page stands still for 17 s when it draws its first person, while Direct3D's compiler makes the
 *  programs (measured on 2026-12-22 on the PC, in a browser that has none kept). */
const READY_MS = process.platform === "win32" ? 40_000 : 12_000;
/** What is seen once the page is ready and two looks at it are the same; `at` is ahead of `address`, which a tool writes when it is at rest. */
async function settled(p: Page, what: string, written = true): Promise<Seen> {
  let last = "", rest = Date.now(), s: Seen | undefined; for (const t0 = Date.now(); Date.now() - t0 < READY_MS; await sleep(30)) { s = await p.evaluate(SEEN) as Seen; s.at ??= readAt(s.address); const now = text({ ...s, look: undefined }) + JSON.stringify(s.look) + s.eye; if (s.busy || now !== last) { last = now; rest = Date.now(); } else if (written ? hrefOf(s.at) === s.address || Date.now() - rest > 800 : true) return s; }
  wrong.push(`${what}: never ready`); return s!;
}
/** Two pictures are one when all that is told and drawn is the same and the camera stands in the same place. */
function same(what: string, got: Seen, want: Seen) {
  for (const k of ["heading", "title", "on", "open", "off", "links", "sliders", "person", "look"] as const) if (JSON.stringify(got[k]) !== JSON.stringify(want[k])) wrong.push(`${what}: ${k} is ${text(got[k])}, not ${text(want[k])}`);
  if (!got.eye || !want.eye) return; const steep = Math.abs(want.eye[1]!) > 80, off = want.eye.map((x, i) => { const d = Math.abs(x - got.eye![i]!); return i ? d : steep ? 0 : Math.min(d, 360 - d); });
  if (off.some((d, i) => d > (i < 2 ? 1 : .02))) wrong.push(`${what}: seen from ${got.eye.map((x) => x.toFixed(2))}, not ${want.eye.map((x) => x.toFixed(2))}`);
}
/** How many pixels of two pictures differ by more than the noise of drawing and of the file (24 levels of 255). */
const differ = (p: Page, a: string, b: string) => p.evaluate(`(async () => { const [x, y] = await Promise.all([${JSON.stringify(a)}, ${JSON.stringify(b)}].map(async (s) => { const i = new Image(); i.src = 'data:image/jpeg;base64,' + s; await i.decode(); const c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0); return c.getImageData(0, 0, i.width, i.height).data; }));
  let n = 0; for (let i = 0; i < x.length; i += 4) if (Math.max(Math.abs(x[i] - y[i]), Math.abs(x[i + 1] - y[i + 1]), Math.abs(x[i + 2] - y[i + 2])) > 24) n++; return n; })()`) as Promise<number>;
const go = (p: Page, address: string) => p.evaluate(`void (location.hash = ${JSON.stringify(address)})`);

/** One round over what a page can offer; what it does not offer is left out, but something in the library has to offer each. [what is
 *  pressed, which of them (by its place, or its words; "twice": one that is there a second time; "other": the second, or the first where the
 *  second is pressed already), how far a slider goes (0 to 1), the name the address then has] */
const tab = (name: string): Press => [`.cp-tabs a[href*="tab=${name}"]`, 0, undefined, "tab"], HOME: Press = [".cp-crumbs a", 1], TOOL = ".cp-bar .cp-tool", PORT = ".cp-ports .cp-fact > summary", WALK: Press[] = [
  tab("connections"), [PORT, "twice", undefined, "fact"], [PORT, -1], tab("parts"), [".cp-tree a", 0, undefined, "part"], [".cp-part button", "With the rest", undefined, "rest"], [".cp-bar .cp-square", 0, undefined, "view"], ["size", 0], [".cp-part button", "Alone", undefined, "rest"], [".cp-part button", "Rest faded"], [".cp-part button", "Hide it", undefined, "hidden"], HOME, [TOOL, "Show 1 hidden"],
  tab("parts"), [".cp-tree .cp-tree a", -1, undefined, "part"], tab("connections"), [PORT, 0, undefined, "fact"], tab("parts"), [TOOL, "Cut open", undefined, "cut"], [TOOL, "Top", undefined, "cut"], [".cp-bar input[type=range]", 0, .3, "cut"], HOME, ["turn", 0, undefined, "view"], ["size", 0], [".cp-bar .cp-square", 0], [TOOL, "Front", undefined, "cut"], [TOOL, "Cut open"],
  [".cp-tabs a", 0], [".cp-facts .cp-fact > summary", 1, undefined, "fact"], [".cp-fold .cp-fact > summary", -1, undefined, "fact"], [".cp-fact[open] > summary", 0], [".cp-adjust input[type=range]", 0, .7, "set."], [".cp-adjust input[type=range]", -1, .25, "set."], [TOOL, "Move", undefined, "move"], [".cp-names a", -1, undefined, "part"],
  // an address names a joint only where it stands otherwise than the page opens with, which may be at either end: so first back to there, then to the other end
  ['.cp-move header button[title="As built"]', 0], [".cp-move .cp-end", "other", undefined, "set."], [".cp-move header button", 0], [TOOL, "Move"], [TOOL, "Cut open", undefined, "cut"], [TOOL, "Cut open"], ["turn", 0, undefined, "view"], [TOOL, "Person", undefined, "person"],
  [TOOL, "Take apart", undefined, "apart"], [".cp-bar .cp-steps", 0, .6, "apart"], [TOOL, "Cut open", undefined, "cut"], [TOOL, "Cut open"], [TOOL, "Take apart", undefined, "apart"], tab("parts"), [".cp-tree .cp-tree a", 0, undefined, "part"], HOME, [TOOL, "Take apart"], [TOOL, "Person"],
  tab("jobs"), [".cp-joblist a", 0, undefined, "job"], [".cp-jobstep", 4, undefined, "step"], [".cp-jobstep", -1, undefined, "step"], [".cp-jobways a", "Briefing", undefined, "briefing"], [".cp-jobstep", 2, undefined, "step"], [".cp-bar .cp-main", 0, undefined, "step"], [".cp-jobways a", "All steps"], HOME,
  tab("jobs"), ['.cp-joblist a[href*="reach="]', -1, undefined, "reach"], [".cp-body:not([aria-pressed=true])", 0, undefined, "who"], [".cp-lanes input", 0, .4, "below"], [".cp-works a:not([aria-current])", 0, undefined, "reach"], HOME, tab("run"), [".cp-starts button", -1, undefined, "start"], [".cp-set .cp-ways button:not([aria-pressed=true]):not([aria-disabled])", 0, undefined, "set."], HOME,
];
type Press = [what: string, which: number | string, to?: number, name?: string];
const PRESS = ([what, which, to]: Press) => `(() => {
  if (${JSON.stringify(what)} === 'turn') { const c = document.querySelector('.cp-canvas:not([hidden]) canvas'); if (!c) return ''; const press = (type) => c.dispatchEvent(new KeyboardEvent(type, { key: 'ArrowLeft', code: 'ArrowLeft', bubbles: true })); press('keydown'); return new Promise((r) => setTimeout(() => { press('keyup'); requestAnimationFrame(() => requestAnimationFrame(() => r('tool'))); }, 250)); }
  const all = [...document.querySelectorAll(${JSON.stringify(what)})], e = ${which === "twice" ? "all.find((x, i) => all.slice(0, i).some((y) => y.textContent === x.textContent))" : which === "other" ? "all.at(1)?.matches('[aria-pressed=true]') ? all[0] : all.at(1)" : typeof which === "string" ? `all.find((x) => x.textContent === ${JSON.stringify(which)})` : `all.at(${which})`}; if (!e) return '';
  const link = e.matches('a, .cp-main'); ${to === undefined ? "e.click();" : `const lo = Number(e.min), hi = Number(e.max); for (const k of [.5, 1]) { e.value = String(lo + (hi - lo) * (${to} * k)); e.dispatchEvent(new Event('input', { bubbles: true })); } e.dispatchEvent(new Event('change', { bubbles: true }));`} return link ? 'link' : 'tool'; })()`;
/** What sort of picture an address is: the names in it, which tab, and whether one fact is open or several. */
const sort = (address: string) => { const at = readAt(address); return Object.keys(at).filter((k) => at[k]).map((k) => k === "tab" ? at.tab : k === "fact" && at.fact!.includes(",") ? "facts" : k.replace(/^set\..*/, "set.")).sort().join(); };

const offered = new Set<Press>(), sorts = new Map<string, string>(), count = { pressed: 0, cold: 0, warm: 0, dead: 0 };
async function walk(c: { id: string; model: boolean }): Promise<void> {
  const p = await open("#" + c.id, { calm: true }), noted = new Map<string, Seen>(), pictures = new Map<string, string>(), entries = () => p.evaluate("history.length") as Promise<number>, depth = await entries(); let wide = 0;
  // the picture, the same twice running; without the word the copy icon has just said
  const shot = async (q: Page) => { await q.evaluate("document.querySelector('.cp-title').style.visibility = 'hidden'"); let last = ""; for (let i = 0; i < 20; i++) { const now = (await q.call("Page.captureScreenshot", { format: "jpeg", quality: 90, clip: { x: 420, y: 0, width: 1020, height: 900, scale: 1 } })).data as string; if (now === last) break; last = now; await sleep(50); } await q.evaluate("document.querySelector('.cp-title').style.visibility = ''"); return last; };
  const note = async (what: string) => {
    const s = await settled(p, `${c.id}, ${what}`, false), copied = await p.evaluate("(async () => { window.__copied = ''; document.querySelector('.cp-title button')?.click(); await new Promise((r) => setTimeout(r)); return window.__copied; })()") as string;
    // the address, what it is made of and where the camera stands, all of the same moment
    const last = await p.evaluate(SEEN) as Seen; Object.assign(s, { address: last.address, at: last.at ?? readAt(last.address), eye: last.eye }); const before = noted.get(s.address), kind = sort(s.address); wide ||= s.wide;
    if (hrefOf(s.at) !== s.address || hrefOf(readAt(s.address)) !== s.address) wrong.push(`${c.id}, ${what}: ${s.address} does not read back to itself (${hrefOf(s.at)})`);
    for (const to of s.tabs.map(readAt)) if (to.tab !== "run") for (const k of Object.keys(s.at)) if (k !== "tab" && k !== "fact" && s.at[k] !== to[k]) wrong.push(`${c.id}, ${what}: the link to ${to.tab ?? "facts"} says ${k} ${to[k]}, the address ${s.at[k]}`);
    if (s.wide && s.wide !== wide) /* over a driven machine's yard it lies on the picture, and has its own width */ wrong.push(`${c.id}, ${what}: the panel is ${s.wide} wide, not ${wide}`); if (s.gone) wrong.push(`${c.id}, ${what}: the page wrote ${s.address} itself and calls it gone`);
    if (s.copy !== 1) wrong.push(`${c.id}, ${what}: ${s.copy} copy icons`); else if (copied !== site + s.address) wrong.push(`${c.id}, ${what}: the icon copies ${copied || "nothing"}, not ${s.address}`);
    if (before) same(`${c.id}, ${what}: ${s.address} stands for two pictures`, s, before); else { noted.set(s.address, s); if (!sorts.has(kind)) { sorts.set(kind, c.id); if (c.model && !/run|view/.test(kind)) pictures.set(s.address, await shot(p)); } }
    return s;
  };
  await note("opened");
  for (const press of WALK) {
    const was = await p.evaluate("location.hash") as string, [what, which, , name] = press, said = `${what} ${which}`;
    // in a window of another size the address still stands for this picture; seen once for each place in the walk
    if (what === "size") { if (!c.model || offered.has(press)) continue; offered.add(press); await p.viewport(1000, 760); await sleep(80); const s = await settled(p, said), q = await open(s.address, { calm: true, size: [1000, 760] }); same(`${s.address} after the window has changed its size`, s, await settled(q, s.address)); await q.close(); await p.viewport(1440, 900); await sleep(80); await settled(p, said); continue; }
    const before = await entries(), stood = await p.evaluate("window.__components.at().view ?? ''") as string, how = await p.evaluate(PRESS(press)) as string; if (!how) continue;
    // a turn is noted when the picture is at rest again, and a model that was only now cut open may take seconds for its first pictures
    if (what === "turn") await p.waitFor(`(window.__components.at().view ?? '') !== ${JSON.stringify(stood)}`, "a hand's turn to be noted", READY_MS).catch(() => { wrong.push(`${c.id}, ${said}: a key that was pressed for a moment does not move the view`); });
    offered.add(press); count.pressed++; const s = await note(said), more = await entries() - before;
    if (name && !Object.keys(readAt(s.address)).some((k) => name.endsWith(".") ? k.startsWith(name) : k === name)) wrong.push(`${c.id}, ${said}: the address ${s.address} says nothing of ${name}`);
    if (more !== (how === "link" && s.address !== was ? 1 : 0)) wrong.push(`${c.id}, ${said}: ${more} Back steps from a ${how}`);
  }
  for (let n = await entries() - depth; n > 0; n--) { await p.evaluate("history.back()"); await sleep(40); const s = await settled(p, `${c.id}, Back`), was = noted.get(s.address); if (was) same(`Back to ${s.address}`, s, was); else wrong.push(`${c.id}, Back: ${s.address} was never shown`); }
  if (p.errors.length) wrong.push(`${c.id}, console: ${p.errors[0]!.slice(0, 150)}`); await p.close();

  // every sort of picture of this component by its address: cold and with all movement allowed, when no component before had that sort, and
  // nothing may move; then all of them one after the other in one page
  const done = new Set<string>(), first = [...noted].filter(([a]) => pictures.has(a) || (!done.has(sort(a)) && done.add(sort(a)))), cold = ([a]: [string, Seen]) => pictures.has(a) || sort(a) === "id" || sorts.get(sort(a)) === c.id, play = new Map<string, string | undefined>();
  await each(first.filter(cold), async ([address, want]) => {
    const q = await open(address), s = await settled(q, `cold ${address}`); count.cold++; play.set(address, s.play); same(`cold ${address}`, s, want); if (s.address !== address) wrong.push(`cold ${address}: the address became ${s.address}`); if (s.gone) wrong.push(`cold ${address}: is called gone`);
    const picture = pictures.get(address), others = picture ? await differ(q, picture, await shot(q)) : 0; if (others > 100) wrong.push(`cold ${address}: ${others} pixels are others than after the press`);
    await sleep(s.person ? 600 : 250); const late = await q.evaluate("window.__late") as string[]; if (late.length) wrong.push(`cold ${address}: moves after it is ready: ${late[0]!.slice(0, 220)}`);
    if (want.look && sort(address) === "id") await inside(q, `cold ${address}`);
    if (q.errors.length) wrong.push(`cold ${address}, console: ${q.errors[0]!.slice(0, 150)}`); await q.close();
  });
  const q = await open("#" + c.id, { calm: true }); await settled(q, c.id);
  for (const [address, want] of first.reverse()) { await go(q, address); const s = await settled(q, `by address ${address}`); count.warm++; same(`by address ${address}`, s, want); if (s.address !== address || s.gone) wrong.push(`by address ${address}: became ${s.address}${s.gone && ", and is called gone"}`); if (play.has(address) && play.get(address) !== s.play) wrong.push(`by address ${address}: the run says ${s.play}, cold ${play.get(address)}`); }
  if (q.errors.length) wrong.push(`${c.id} by address, console: ${q.errors[0]!.slice(0, 150)}`); await q.close();
  // two other addresses in a row while the model still loads
  const [one, two] = [...noted.keys()].filter((a) => sort(a) !== "id").slice(-2); if (!c.model || !one || !two) return;
  const l = await open("#" + c.id, { hold: true, calm: true }); await l.waitFor("window.__held", "the model of " + c.id + " to be asked for"); if (await l.evaluate("document.querySelector('.cp-stage').dataset.state") === "ready") wrong.push(`${c.id}: says it is ready while its model loads`);
  await go(l, one); await sleep(20); await go(l, two); await sleep(20); await l.evaluate("window.__let()"); same(`${two} asked for while the model loads`, await settled(l, `${two} while the model loads`), noted.get(two)!); if (l.errors.length) wrong.push(`${c.id} while loading, console: ${l.errors[0]!.slice(0, 150)}`); await l.close();
}

/** Addresses of what is not there, from the card's own data: `keeps` is all that may be left of it (and the nearest height there is), `says` false: only
 *  a number or a word out of range, which is put right without a word. */
async function dead(c: ComponentCard): Promise<void> {
  const id = c.id, fact = c.facts[0]?.name, jobs: At = c.jobs || c.work ? { tab: "jobs" } : {}, drawn = c.parts.find((p) => p.node)?.id, below = c.parts.find((p) => p.parent), job = c.jobs?.[0], work = c.work?.[0], N = "not-there", p = await open("#" + id, { calm: true }); await settled(p, id);
  const gone: [at: At, keeps: At, says?: false][] = [[{ part: N }, {}], [{ tab: N }, {}], [{ fact: N }, {}], ...(fact ? [[{ fact: N + "," + fact }, { fact }, false] as [At, At, false]] : []), [{ job: N }, jobs], [{ reach: N }, jobs], [{ ["set." + N]: "1" }, {}, false], ...(c.parts.length ? [[{ tab: "parts", fact: N }, { tab: "parts" }] as [At, At]] : []), ...(below ? [[{ part: below.parent + "/" + N }, { part: below.parent }] as [At, At]] : []),
    ...(job ? [[{ job: job.id, step: N }, { job: job.id, eye: job.view }] as [At, At]] : []), ...(work ? [[{ reach: work.id, below: "99" }, { reach: work.id }, false], [{ reach: work.id, who: N }, { reach: work.id }, false]] as [At, At, false][] : []), ...(c.simulation ? [[{ tab: "run", start: N }, { tab: "run" }, false] as [At, At, false]] : []),
    ...(c.release && drawn ? [[{ part: drawn, rest: "hidden", hidden: drawn }, { part: drawn, rest: "hidden" }, false] as [At, At, false]] : []), ...(c.release ? [[{ cut: "-y,7" }, {}, false], [{ apart: N }, {}], [{ hidden: N }, {}], [{ cut: N }, {}, false], [{ rest: N }, {}, false], [{ person: N }, {}, false], [{ view: "1" }, {}, false]] as [At, At, false?][] : [])];
  for (const [at, keeps, says] of gone) {
    const asked = hrefOf({ id, ...at }), before = await p.evaluate("history.length") as number; await go(p, asked); await sleep(20); const s = await settled(p, asked), now = readAt(s.address); count.dead++;
    const nearest = hrefOf({ id, ...keeps, below: at.below && now.below }); if (s.address !== nearest || now.below === at.below && at.below) wrong.push(`${asked}: ends at ${s.address}, not ${nearest}`);
    const name = Object.keys(at).find((k) => at[k]!.includes(N)) ?? "", word = { tab: "view", reach: "piece of work", apart: "part", hidden: "part" }[name] ?? name; if (says === false ? s.gone : !s.gone.includes(` ${word} `)) wrong.push(`${asked}: the page says "${s.gone}"${says === false ? ", and it is only out of range" : `, not that the ${word} is gone`}`); if (await p.evaluate("history.length") as number > before + 1) wrong.push(`${asked}: more than one Back step`);
    await go(p, hrefOf({ id, tab: c.parts.length ? "parts" : undefined, person: "no" })); await sleep(20); await settled(p, id); await go(p, s.address); await sleep(20); const again = await settled(p, s.address); same(`${s.address}, where ${asked} ended`, again, s); if (again.gone) wrong.push(`${s.address}: the true address is called gone`);
  }
  if (p.errors.length) wrong.push(`${id}, dead addresses, console: ${p.errors[0]!.slice(0, 150)}`); await p.close();
}

/** Nothing of a picture is painted empty from `true` to `false`; looked at after each new size, before the browser shows it. */
const EYE = (on: boolean) => on ? `(() => { const s = document.createElement('canvas'); s.width = 64; s.height = 40; const g = s.getContext('2d', { willReadFrequently: true }); window.__empty = { sizes: 0, empty: 0 };
  window.__eye = new ResizeObserver(() => { g.clearRect(0, 0, 64, 40); g.drawImage(document.querySelector('.cp-canvas canvas'), 0, 0, 64, 40); window.__empty.sizes++; if (!g.getImageData(0, 0, 64, 40).data.some((x, i) => i % 4 === 3 && x)) window.__empty.empty++; }); window.__eye.observe(document.querySelector('.cp-canvas')); })()` : "(window.__eye.disconnect(), window.__empty)";
async function panel(address: string, moving: string): Promise<void> {
  const size = `(() => { const a = document.querySelector('.cp-panel').getBoundingClientRect(), b = document.querySelector('.cp-stage').getBoundingClientRect(), g = document.querySelector('[role=separator]').getBoundingClientRect(), o = document.querySelector('.rm-reopen'); return { panel: Math.round(b.left) > 4 ? Math.round(a.width) : 0, stage: Math.round(b.width), grip: Math.round(g.left + g.width / 2), reopen: o.getClientRects().length > 0 }; })()`;
  interface Size { panel: number; stage: number; grip: number; reopen: boolean } const sized = (p: Page) => p.evaluate(size) as Promise<Size>, expect = (what: string, got: unknown, want: unknown) => { if (typeof got === "number" && typeof want === "number" ? Math.abs(got - want) > 2 : got !== want) wrong.push(`panel, ${what}: ${got}, not ${want}`); };
  const mouse = (p: Page, type: string, x: number) => p.call("Input.dispatchMouseEvent", { type, x, y: 300, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  const pull = async (p: Page, ...stops: number[]) => { let x = (await sized(p)).grip; const seen: Size[] = []; await mouse(p, "mousePressed", x); for (const to of stops) { const from = x; for (let i = 1; i <= 12; i++) await mouse(p, "mouseMoved", x = Math.round(from + (to - from) * i / 12)); await p.evaluate("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))"); seen.push(await sized(p)); } await mouse(p, "mouseReleased", x); await sleep(60); return seen; };
  const p = await open(address), hash = (await settled(p, address)).address; expect("width at first", (await sized(p)).panel, 400);
  await p.evaluate(EYE(true)); await pull(p, 520); const still = await p.evaluate(EYE(false)) as { sizes: number; empty: number }; if (still.sizes < 5 || still.empty) wrong.push(`panel, dragged: the picture was empty at ${still.empty} of ${still.sizes} sizes`);
  expect("dragged to 520", (await sized(p)).panel, 520); const { far } = await p.evaluate(REACH) as Reach; if (far > 1.005) wrong.push(`panel, dragged to 520: the model reaches ${far} of the way to the picture's edge`); expect("address after a drag", await p.evaluate("location.hash"), hash);
  await pull(p, 1000); expect("as wide as it gets", (await sized(p)).panel, 640); await pull(p, 250); expect("as narrow as it gets", (await sized(p)).panel, 320); await pull(p, 480);
  const [folded, back] = await pull(p, 100, 420); expect("pulled below 160", folded!.panel, 0); expect("pulled back", back!.panel, 420);
  await pull(p, 60); const shut = await sized(p); expect("let go below 160", shut.panel, 0); expect("picture without the panel", shut.stage, 1440); expect("a tab to open it again", shut.reopen, true); expect("address when folded", await p.evaluate("location.hash"), hash);
  const q = await open(address); await settled(q, address); expect("folding after opening the page again", (await sized(q)).panel, 420); await q.close();
  await p.evaluate("document.querySelector('.rm-reopen').click()"); await sleep(60); expect("opened again", (await sized(p)).panel, 420);
  await p.evaluate("document.querySelector('[role=separator]').focus()"); await p.call("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight", code: "ArrowRight" }); if ((await sized(p)).panel <= 420) wrong.push("panel: the arrow keys do not widen it");
  await p.viewport(760, 900); await sleep(60); const small = await p.evaluate("[...document.querySelectorAll('[role=separator], .rm-reopen, .rm-hide')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').length"); expect("handles on a small screen", small, 0); await p.viewport(800, 900); await sleep(60); if ((await sized(p)).stage < 360) wrong.push("panel: less than 360 left for the picture");
  if (p.errors.length) wrong.push(`panel, console: ${p.errors[0]!.slice(0, 150)}`); await p.close();
  // the same while the picture itself moves
  const r = await open(moving); await r.waitFor("document.querySelector('.cp-stage').dataset.state === 'ready'", moving); await r.evaluate("document.querySelector('.cp-bar .cp-square, .cp-bar .cp-main')?.click()"); await r.evaluate(EYE(true)); await pull(r, 560, 360, 60); const busy = await r.evaluate(EYE(false)) as { sizes: number; empty: number }; if (busy.sizes < 10 || busy.empty) wrong.push(`panel dragged while the picture moves: empty at ${busy.empty} of ${busy.sizes} sizes`); if (r.errors.length) wrong.push(`panel while moving, console: ${r.errors[0]!.slice(0, 150)}`); await r.close();
}

/** The gallery: every component that has a model of its own, and no other, each with its picture; one that is pressed opens, and Back ends where the gallery stood. */
async function gallery(list: CardList): Promise<void> {
  const p = await open(""), place = "document.querySelector('.cp-scroll').scrollTop", want = list.filter((c) => c.model && !c.in).map((c) => c.id).sort(); await p.waitFor("document.querySelector('.cp-tile')", "the gallery");
  const shown = (await p.evaluate("[...document.querySelectorAll('.cp-tile')].map((a) => a.getAttribute('href'))") as string[]).map((a) => readAt(a).id!).sort(); if (shown.join() !== want.join()) wrong.push(`gallery: shows ${shown.filter((x) => !want.includes(x)).join(", ") || "nothing"} too many, and not ${want.filter((x) => !shown.includes(x)).join(", ") || "nothing"}`);
  const blank = await p.evaluate("Promise.all([...document.querySelectorAll('.cp-tile')].map(async (a) => { const i = a.querySelector('img'); if (!i) return a.textContent; i.loading = 'eager'; return i.decode().then(() => '', () => a.textContent); })).then((x) => x.filter((t) => t))") as string[]; if (blank.length) wrong.push(`gallery: no picture of ${blank.join(", ")}`);
  // pressed in the moment it is scrolled, as by a hand whose scrolling still runs on; ten times, for the component is known from the second on
  for (let i = 1; i <= 10; i++) {
    const stood = await p.evaluate(`(() => { const s = document.querySelector('.cp-scroll'); s.scrollTop = ${i * 50}; document.querySelector('.cp-tile').click(); return s.scrollTop; })()`); await p.waitFor("document.querySelector('.cp-crumbs') && document.querySelector('.cp-stage').getClientRects().length", "a component pressed in the gallery to open");
    await p.evaluate("history.back()"); await p.waitFor("document.querySelector('.cp-tile')", "Back to the gallery"); const now = await p.evaluate(place); if (!stood || now !== stood) wrong.push(`gallery: Back ends at ${now}, not at ${stood}`);
  }
  if (p.errors.length) wrong.push(`gallery, console: ${p.errors[0]!.slice(0, 150)}`); await p.close();
}

/** In another page's frame: the picture fills it, a part that is chosen says what it does, Escape first lets it go and then asks to leave, and Back stays the outer page's. */
async function framed(id: string): Promise<void> {
  const p = await open(""), inner = "document.querySelector('#framed').contentWindow", expect = (what: string, is: unknown, want: unknown) => { if (is !== want) wrong.push(`framed, ${what}: ${text(is)}, not ${text(want)}`); };
  await p.evaluate(`(() => { window.said = []; addEventListener("message", (e) => { if (e.source === ${inner}) said.push(e.data.type); }); const f = document.createElement("iframe"); f.id = "framed"; f.style = "position: fixed; inset: 0; width: 700px; height: 500px; border: 0; z-index: 99"; f.src = ${JSON.stringify("/components/?framed" + hrefOf({ id }))}; document.body.append(f); })()`);
  await p.waitFor("said.includes('ready')", "the framed page to say it is ready"); const part = (await read<ComponentCard>(id + ".json")).parts.find((x) => x.node && x.about)!, was = await p.evaluate("history.length");
  expect("the picture's width", await p.evaluate(`${inner}.document.querySelector('.cp-stage').getBoundingClientRect().width`), 700); expect("words before a part is chosen", await p.evaluate(`${inner}.document.querySelector('.cp-caption').textContent`), "");
  await p.evaluate(`${inner}.location.replace(${JSON.stringify("/components/?framed" + hrefOf({ id, part: part.id }))})`); await p.waitFor(`${inner}.document.querySelector('.cp-caption').textContent === ${JSON.stringify(part.label + part.about)}`, "the chosen part's words").catch((e) => wrong.push(String(e).slice(0, 160)));
  const esc = () => p.evaluate(`${inner}.dispatchEvent(new (${inner}.KeyboardEvent)("keydown", { key: "Escape" }))`); await esc(); await p.waitFor(`!${inner}.document.querySelector('.cp-caption').textContent`, "Escape to let the part go").catch((e) => wrong.push(String(e).slice(0, 160)));
  expect("said after the first Escape", await p.evaluate("said.join()"), "ready"); await esc(); await p.waitFor("said.includes('leave')", "the second Escape to ask to leave").catch((e) => wrong.push(String(e).slice(0, 160))); expect("steps added to Back", await p.evaluate("history.length"), was);
  // One the library does not have: the frame says so, and is not left white.
  await p.evaluate(`${inner}.location.replace("/components/?framed#not-in-the-library")`); await p.waitFor(`${inner}.document.querySelector('.cp-note')?.innerText.includes('not here') && ${inner}.document.querySelector('.cp-note').getClientRects().length`, "the frame to say that a component is not here").catch((e) => wrong.push(String(e).slice(0, 160)));
  if (p.errors.length) wrong.push(`framed, console: ${p.errors[0]!.slice(0, 150)}`); await p.close();
}

// --first: only the first component in the library's list (index.json, by name) that has a model and can be framed, for `bun run check --short`
const asked = process.argv[2], t0 = performance.now(), read = async <T>(file: string) => await (await fetch(site + file)).json() as T;
/** The first of these that shows its own model in another page's frame, with a part that says what it does: a building goes on to the scene it stands in, a plain outline has nothing to say. */
const framable = async (of: CardList) => { for (const c of of) if (c.model) { const card = await read<ComponentCard>(c.id + ".json"); if (!card.scene && card.parts.some((x) => x.node && x.about)) return c.id; } };
try {
  const html = await (await fetch(site)).text(); if (!html.includes("<title>Components · Synergon</title>")) wrong.push("the page is served without its own title");
  const index = await read<CardList>("index.json"), only = asked === "--first" ? [(await framable(index))!] : asked?.split(","), list = index.filter((c) => !only || only.includes(c.id)).sort((a, b) => b.parts - a.parts);
  if (!only || only.length > 1) await gallery(index); const drawn = await framable(list); if (drawn) await framed(drawn); await each(list, walk); if (!only) for (const press of WALK) if (!offered.has(press)) wrong.push(`no component offers ${press[0]} ${press[1]}`);
  // the fewest components that have every sort of picture between them
  const cards = await Promise.all(list.map((c) => read<ComponentCard>(c.id + ".json"))), has = (c: ComponentCard) => [c.release && "model", !c.release && "none", c.parts.some((p) => p.parent) && "parts", c.jobs && "jobs", c.work && "work", c.simulation && "run", c.ways && "ways"].filter((x) => x), left = new Set(cards.flatMap(has)), few: ComponentCard[] = [];
  while (left.size) { const c = cards.reduce((a, x) => has(x).filter((k) => left.has(k)).length > has(a).filter((k) => left.has(k)).length ? x : a); few.push(c); for (const k of has(c)) left.delete(k); }
  // a picture that moves by itself: a machine that is steered is drawn elsewhere (its yard), and stands until somebody drives it
  let run: ComponentCard | undefined; for (const c of cards) if (!run && c.simulation && !c.jobs?.some((j) => j.begin) && !(await SIMULATIONS[c.id]?.load())?.simulation.controls) run = c;
  const shown = run ?? cards.find((c) => c.release); await Promise.all([each(few, dead), shown?.release && panel("#" + shown.id, hrefOf({ id: shown.id, tab: run && "run" }))]);
  { const p = await open("#not-there"); await p.waitFor("location.hash.length < 2 && document.querySelector('.cp-gone')", "a component that is not there to end at the list", 4000).catch((e) => wrong.push(String(e).slice(0, 160))); if (await p.evaluate("history.length") !== await (async () => { const q = await open("#" + list[0]!.id), n = await q.evaluate("history.length"); await q.close(); return n; })()) wrong.push("#not-there: a Back step that leads back to it"); await p.close(); }
  { const p = await open("#%E0%A4"); await p.waitFor("document.querySelector('.cp-list, .cp-gone')", "a broken address to end at the list", 4000).catch((e) => wrong.push(String(e).slice(0, 160))); if (p.errors.length) wrong.push(`#%E0%A4, console: ${p.errors[0]!.slice(0, 150)}`); await p.close(); }
  console.log(wrong.map((w) => "- " + w).join("\n") + (wrong.length ? `\ncomponent links: ${wrong.length} faults` : `component links: ${list.length} components, ${count.pressed} presses, ${count.cold} addresses opened cold and ${count.warm} in an open page, ${sorts.size} sorts of picture, ${count.dead} dead addresses, ${Math.round((performance.now() - t0) / 1000)} s`));
} finally { await browser.close(); service.close(); rmSync(temp, { recursive: true, force: true }); }
process.exit(wrong.length ? 1 : 0);
