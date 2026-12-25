// bun tools/component-move-check.ts [component,… | --first] — every component that moves can be moved with the panel closed, in headless Chrome; no
// component, part or joint is named here. For each part that the card "What moves" names: it is pressed, every end word goes to the joint's
// own limit (in the address and in the model), a typed value is taken as it was typed, "As built" undoes it; then five drags on the part, which
// move it and never the camera, and five beside it, which turn the camera and never move anything. All that moves has a row under one of the
// names; a part that only follows has the rows of what leads it, and goes along; Escape puts a drag back; a second finger zooms; a job and a
// run have no card.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CardList, ComponentCard } from "../shared/component-card.ts";
import type { Manifest } from "../shared/manifest.ts";
import { leaders, poseFromRest, withFollowers, type Trs } from "../shared/pose.ts";
import type { RoomRelease } from "../shared/room.ts";
import { hrefOf, readAt } from "../viewer/src/component-address.ts";
import { Browser, type Page } from "./render.ts";
import { serveRoom } from "./room-serve.ts";

const t0 = Date.now(), temp = mkdtempSync(join(tmpdir(), "synergon-move-")), service = await serveRoom({ port: 0, dataDir: temp }), site = service.url.origin + "/components/", browser = await Browser.launch();
const wrong: string[] = [], count = { components: 0, names: 0, ends: 0, typed: 0, held: 0, beside: 0, followers: 0 }, still: string[] = [], N = 5;
const get = async <T>(path: string) => (await fetch(service.url.origin + path)).json() as Promise<T>;
interface Seen { lost?: string; address: string; title?: string; by?: string; built: boolean; names: string[]; rows: { joint: string; ends: string[] }[]; eye: number[]; at: Record<string, string>; stand: Record<string, Trs>; rest: Record<string, Trs> }
/** The page as it stands; null while it is on its way, and while a frame it has asked for is not yet drawn (`frame`): until then its hit test may miss what
 *  the picture will show (19 December 2026: nothing to touch in 2 to 8 of 30 cold pages); a view without that field is a failure (`lost`), never
 *  a wait that has switched itself off. A press anywhere makes it write its address at once. */
const SEEN = `(() => { dispatchEvent(new Event('click')); const c = window.__components, v = c?.view, card = document.querySelector('.cp-move'), open = !card?.hidden, texts = (s, e = card) => open ? [...e.querySelectorAll(s)].map((x) => x.textContent) : [];
  if (v && typeof v.frame !== 'number') return { lost: 'the view has no number frame (its frame asked for and not yet drawn): this check cannot tell when the picture is drawn' };
  if (document.querySelector('.cp-stage')?.dataset.state !== 'ready' || !v?.placed || v.run || v.move || v.turning || v.frame) return null; const trs = (o) => ({ t: o.position.toArray(), q: o.quaternion.toArray() });
  return { address: location.hash, at: c.at(), title: texts('header strong')[0], by: texts(':scope > p')[0], built: texts('header button').includes('As built'), names: open ? [...card.querySelectorAll('.cp-names a')].map((a) => a.getAttribute('href')) : [],
    rows: open ? [...card.querySelectorAll('.cp-row')].map((r) => ({ joint: r.dataset.joint, ends: texts('.cp-end', r) })) : [], eye: [...v.camera.position.toArray(), ...v.controls.target.toArray()], stand: Object.fromEntries([...v.placed.rest.keys()].map((id) => [id, trs(v.placed.objects.get(id))])), rest: Object.fromEntries(v.placed.rest) }; })()`;
/** Points of the picture that are on the chosen part and can be held there (`on`), and some that are not on it, clear of the card and the bar. */
const POINTS = `(() => { const c = window.__components, v = c.view, canvas = document.querySelector('.cp-canvas canvas'), r = canvas.getBoundingClientRect(), part = v.placed.objects.get(c.look().part), on = [], off = [];
  for (let y = 12; y < r.height; y += 14) for (let x = 40; x < r.width; x += 14) { const at = { clientX: r.left + x, clientY: r.top + y }; if (document.elementFromPoint(at.clientX, at.clientY) !== canvas) continue;
    const hit = v.struck(at); let o = hit?.object; while (o && o !== part) o = o.parent; (o ? on : off).push([at.clientX, at.clientY, !!(hit && v.grab?.(hit, v.camera, r.width, r.height))]); }
  const some = (all) => all.length <= ${N} ? all : Array.from({ length: ${N} }, (_, i) => all[Math.floor((i + .5) * all.length / ${N})]); return { seen: on.length, on: some(on.filter((p) => p[2])), off: some(off), wrong: off.filter((p) => p[2]).length }; })()`;
const near = (a: readonly number[], b: readonly number[], by = 1e-4) => a.every((x, i) => Math.abs(x - b[i]!) < by), turned = (q: readonly number[]) => q[3]! < 0 ? q.map((x) => -x) : q, together = (a: Trs, b: Trs) => near(a.t, b.t) && (near(a.q, b.q) || near(turned(a.q), turned(b.q)));
/** The camera stands still: an address keeps a tenth of a degree. */
const same = (a: Seen, b: Seen) => near(a.eye, b.eye, .002 * Math.hypot(...[0, 1, 2].map((i) => a.eye[i]! - a.eye[i + 3]!)));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), frame = "new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))";
const look = async (p: Page, what: string): Promise<Seen> => { await p.evaluate(frame); const s = await p.waitFor(SEEN, what, 15_000) as Seen; if (s.lost) throw new Error(s.lost); return s; };
const press = (p: Page, selector: string, n = 0) => p.evaluate(`document.querySelectorAll(${JSON.stringify(selector)})[${n}]?.click()`), key = async (p: Page, k: string) => { for (const type of ["keyDown", "keyUp"]) await p.call("Input.dispatchKeyEvent", { type, key: k, code: k, windowsVirtualKeyCode: { Enter: 13, Escape: 27 }[k] }); };
const go = async (p: Page, address: string) => { await p.evaluate(`void (dispatchEvent(new Event('click')), location.hash = ${JSON.stringify(address)})`); return look(p, address); };
const mouse = (p: Page, type: string, x: number, y: number) => p.call("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
const WAYS = [[36, 0], [0, -36], [-36, 0], [0, 36], [26, 26]] as const;

async function check(id: string, card: ComponentCard, release: RoomRelease, joints: Manifest["joints"]) {
  const p = await browser.page("about:blank"); await p.viewport(1440, 900); await p.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] }); await p.call("Page.navigate", { url: site + hrefOf({ id, move: "yes" }) });
  const say = (text: string) => { wrong.push(`${id}: ${text}`); }, first = await look(p, id), had = new Set<string>(), jointOf = (j: string) => joints.find((x) => x.id === j)!; count.components++;
  await press(p, ".rm-hide"); if (first.title !== "What moves" || !first.names.length) say(`the card shows "${first.title}" and ${first.names.length} names`);
  for (const href of first.names) {
    await go(p, hrefOf({ id, move: "yes" })); await press(p, `.cp-names a[href="${href}"]`); let s = await look(p, href); const what = readAt(href).part ?? href; count.names++;
    if (!s.rows.length) { say(`${what}: no row`); continue; } if (s.by) say(`${what} is named, and "${s.by}"`);
    for (const [r, row] of s.rows.entries()) {
      had.add(row.joint); const j = jointOf(row.joint);
      for (const [n, word] of row.ends.entries()) {
        const was = s; await p.evaluate(`document.querySelectorAll('.cp-move .cp-row')[${r}].querySelectorAll('.cp-end')[${n}].click()`); s = await look(p, word); count.ends++;
        // one that cannot go that far as the others stand now stops where it must, and its word is not shown as reached
        const set = Object.fromEntries(joints.map((x) => [x.id, s.at["set." + x.id] ? Number(s.at["set." + x.id]) : x.shown ?? x.neutral])), to = set[j.id] as number, stop = withFollowers(joints, set)[j.id] as number, end = [j.lower, j.upper].find((x) => Math.abs(x - to) < 1e-4);
        if (end === undefined) say(`${what}, "${word}": ${j.id} is at ${to}, which is no end of ${j.lower} to ${j.upper}`); else if (!together(s.stand[j.id]!, poseFromRest(s.rest[j.id]!, j, stop))) say(`${what}, "${word}": the model does not stand at ${stop}`);
        if (!same(s, was)) say(`${what}, "${word}": the camera moved`);
        if (await p.evaluate(`document.querySelectorAll('.cp-move .cp-row')[${r}].querySelectorAll('.cp-end')[${n}].getAttribute('aria-pressed')`) !== String(stop === to)) say(`${what}: "${word}" does not say whether it stands there`);
      }
    }
    // a third of the way, typed in the unit that stands beside the field; the same for all its rows, so that a drag has room both ways
    for (const [r, row] of s.rows.entries()) {
      const j = jointOf(row.joint), at = await p.evaluate(`(() => { const r = document.querySelectorAll('.cp-move .cp-row')[${r}], e = r.querySelector('.rm-number'); e.focus(); return { unit: r.querySelector('.rm-adjust-value span').textContent, min: Number(e.min), max: Number(e.max) }; })()`) as { unit: string; min: number; max: number };
      const typed = (at.min + (at.max - at.min) / 3).toPrecision(4); await p.call("Input.insertText", { text: typed }); await key(p, "Enter"); s = await look(p, "a typed value"); count.typed++;
      const of = { "°": Math.PI / 180, mm: .001, cm: .01 }[at.unit]!, to = Number(s.at["set." + j.id] ?? j.shown ?? j.neutral); if (!(Math.abs(to - Number(typed) * of) < 2e-4)) say(`${what}: ${typed} ${at.unit} typed, ${j.id} stands at ${to}`);
    }
    if (!s.built && Object.keys(s.at).some((k) => k.startsWith("set.") && s.at[k])) say(`${what}: moved, and no "As built"`);
    const { seen, on, off, wrong: loose } = await p.evaluate(POINTS) as { seen: number; on: number[][]; off: number[][]; wrong: number }; if (loose) say(`${what}: ${loose} points beside it can be held`);
    const held = s.address; let moved = 0; if (!on.length) still.push(`${id}/${what}${seen ? "" : " (out of sight)"}`);
    for (const [i, [x, y]] of on.entries()) {
      const was = s, [dx, dy] = WAYS[i]!; await mouse(p, "mousePressed", x!, y!); for (const k of [.3, .7, 1]) await mouse(p, "mouseMoved", x! + dx * k, y! + dy * k);
      if (i === 0) { await p.evaluate(frame); await key(p, "Escape"); } await mouse(p, "mouseReleased", x! + dx, y! + dy); s = await look(p, "a drag"); count.held++;
      const stands = Object.keys(s.stand).every((j) => together(s.stand[j]!, was.stand[j]!)); if (!same(s, was)) say(`${what}: a drag on it turned the view`); if (s.at.part !== was.at.part) say(`${what}: a drag on it chose ${s.at.part}`);
      if (i === 0) { if (!stands) say(`${what}: Escape did not put a drag back`); } else if (!stands) moved++;
      if (i > 0) s = await go(p, held);
    }
    if (on.length > 1 && !moved) say(`${what}: none of ${on.length - 1} drags moved it`);
    for (const [i, [x, y]] of off.entries()) {
      const was = s, [dx, dy] = WAYS[i]!; await mouse(p, "mousePressed", x!, y!); for (const k of [.5, 1]) await mouse(p, "mouseMoved", x! + dx * k, y! + dy * k); await mouse(p, "mouseReleased", x! + dx, y! + dy); s = await look(p, "a drag beside it"); count.beside++;
      if (same(s, was)) say(`${what}: a drag beside it did not turn the view`); if (!Object.keys(s.stand).every((j) => together(s.stand[j]!, was.stand[j]!))) say(`${what}: a drag beside it moved something`); s = await go(p, held);
    }
    await press(p, '.cp-move header button[title="As built"]'); s = await look(p, "as built"); if (Object.keys(s.at).some((k) => k.startsWith("set.") && s.at[k])) say(`${what}: "As built" left ${s.address}`);
  }
  const all = release.joints.filter((j) => !j.locked && !j.setting && typeof j.neutral === "number" && !(j.control && card.simulation)).map((j) => j.id), lost = all.filter((j) => !had.has(j)); if (lost.length) say(`no name leads to ${lost.join(", ")}`);
  // a part that only follows, behind one that a person can move: what only a simulation turns has no row, and so nothing that follows it
  const follower = card.parts.find((x) => { const own = release.members.find((m) => m.id === x.node)?.controls ?? []; return own.length && own.every((j) => { const f = release.joints.find((y) => y.id === j)!.follows; return !!f && leaders(f).some((l) => { const y = release.joints.find((y) => y.id === l)!; return !y.locked && !(y.control && card.simulation); }); }) && joints.some((j) => j.child === x.node); });
  if (follower) {
    const own = joints.find((j) => j.child === follower.node)!.id, s = await go(p, hrefOf({ id, part: follower.id, move: "yes" })); count.followers++; if (!s.rows.length || (s.rows.length === 1) !== !!s.by?.startsWith("Moved by: ")) say(`${follower.id} follows ${own}, and its card says "${s.by}" with ${s.rows.length} rows`);
    const at = await p.evaluate("(() => { const e = document.querySelector('.cp-move .rm-number'); e?.focus(); return e && (e.max - e.value > e.value - e.min ? e.max : e.min); })()"); await p.call("Input.insertText", { text: String(at) }); await key(p, "Enter"); if (together((await look(p, "a follower")).stand[own]!, s.stand[own]!)) say(`${follower.id}: what leads it moved, and it did not go along`);
  }
  for (const at of [card.jobs?.[0] && { job: card.jobs[0].id }, card.simulation && { tab: "run" }]) if (at) {
    // (a run may draw a picture of its own, without the model)
    const [what] = Object.keys(at); await p.evaluate(`void (location.hash = ${JSON.stringify(hrefOf({ id, ...at, move: "yes" }))})`);
    await p.waitFor(`document.querySelector('.cp-stage').dataset.state === 'ready' && window.__components.at().${what} && !window.__components.at().move && document.querySelector('.cp-move').hidden`, what!, 15_000).catch(() => say(`a ${what} has the card`));
  }
  if (p.errors.length) say("console: " + p.errors[0]!.slice(0, 200)); await p.close();
}
/** One finger on the part moves it; with a second one the camera comes nearer and the part stays. */
async function fingers(address: string) {
  const p = await browser.page(site + address); await p.viewport(1440, 900); const s = await look(p, address), { on } = await p.evaluate(POINTS) as { on: number[][] }, [x, y] = on[2] ?? on[0] ?? []; if (!x || !y) { wrong.push(`${address}: nothing to touch`); return; }
  const touch = (type: string, ...at: number[][]) => p.call("Input.dispatchTouchEvent", { type, touchPoints: at.map(([a, b], id) => ({ x: a, y: b, id })) }), away = (q: Seen) => Math.hypot(...[0, 1, 2].map((i) => q.eye[i]! - q.eye[i + 3]!));
  await touch("touchStart", [x, y]); for (const d of [10, 20, 30]) await touch("touchMove", [x + d, y + d / 2]); await p.evaluate(frame); const one = await look(p, "one finger"); if (!same(one, s)) wrong.push("one finger on the part turned the view");
  await touch("touchStart", [x + 30, y + 15], [x + 90, y + 15]); for (const d of [20, 60, 100]) await touch("touchMove", [x + 30 - d / 2, y + 15], [x + 90 + d, y + 15]); await touch("touchEnd"); await sleep(500); const two = await look(p, "two fingers");
  if (!(away(two) < away(one) * .95)) wrong.push(`two fingers spread did not come nearer (${away(one).toFixed(2)} to ${away(two).toFixed(2)})`); if (!Object.keys(two.stand).every((j) => together(two.stand[j]!, one.stand[j]!))) wrong.push("the part went on moving under two fingers"); await p.close();
}

try {
  // --first: only the first component that moves, in the library's list (index.json, by name), for `bun run check --short`
  const first = process.argv[2] === "--first", only = first ? undefined : process.argv[2]?.split(","), list = await get<CardList>("/components/index.json"), { releases } = await get<{ releases: RoomRelease[] }>("/api/catalog"), jobs: (() => Promise<void>)[] = []; let some = "";
  for (const { id, model } of list) {
    if (first && jobs.length) break; if (!model || (only && !only.includes(id))) continue; const card = await get<ComponentCard>(`/components/${id}.json`), release = releases.find((r) => r.id === card.release); if (!release || card.root || !release.joints.some((j) => !j.locked && !j.setting && typeof j.neutral === "number" && !(j.control && card.simulation))) continue;
    const { joints } = await get<Manifest>(new URL(release.manifestUrl, service.url.origin).pathname); jobs.push(() => check(id, card, release, joints)); const big = card.parts.find((x) => x.node === joints.find((j) => !j.locked)!.child); some ||= big ? hrefOf({ id, part: big.id, move: "yes" }) : "";
  }
  if (!jobs.length) wrong.push("no component moves"); await Promise.all([0, 1, 2].map(async () => { for (let run; (run = jobs.shift());) await run(); })); if (some) await fingers(some);
} finally { await browser.close(); service.close(); rmSync(temp, { recursive: true, force: true }); }
if (still.length) console.log(`cannot be dragged as first seen (their rows do it): ${still.join(", ")}`);
console.log(`${count.components} components, ${count.names} parts that move, ${count.ends} end words, ${count.typed} typed values, ${count.held} drags on a part, ${count.beside} beside it, ${count.followers} followers, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
if (wrong.length) { console.error(`${wrong.length} wrong:\n  ${wrong.slice(0, 60).join("\n  ")}`); process.exit(1); }
console.log("component move: ok");
