// bun worlds/src/check-page.ts [--dist <folder>] [--fresh]   The page of every generated world as a visitor opens it, in headless,
// muted Chrome, served as Caddy serves the release (tools/dist.ts serveFolder): from dist/ when it holds worlds/ (or from --dist),
// else (or with --fresh) from the worlds' pages alone, built into a temporary folder. Fails when the town is not drawn (window.ready,
// window.failed), on any error in the page's console, on any request that does not answer, when the credits line is not in sight or
// lacks a credit, when the scene has no cars or no people, and when the picture is not the same after a lost and restored graphics
// context (WEBGL_lose_context, in a second visit whose clock is held). Reports, and does not fail on, the frame time over 10 s
// (median and 95th percentile) and the page's own timings.
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Browser } from "../../tools/render.ts";
import { serveFolder } from "../../tools/dist.ts";
import { attributions } from "../../viewer/src/credits-read.ts";
import { buildWorlds } from "./make-release.ts";

const ROOT = join(import.meta.dir, "..", ".."), args = process.argv.slice(2), given = args.includes("--dist") ? args[args.indexOf("--dist") + 1]! : join(ROOT, "dist");
let dir = given, temp: string | undefined;
if (args.includes("--fresh") || !existsSync(join(dir, "worlds"))) { temp = dir = mkdtempSync(join(tmpdir(), "synergon-worlds-")); await buildWorlds(temp); }
const ids = readdirSync(join(dir, "worlds")).filter((id) => readdirSync(join(dir, "worlds", id)).some((f) => /^place\.\w+\.json$/.test(f)));   // the places; the country's page is checked below
if (!ids.length) { console.error(`no page of a world in ${join(dir, "worlds")}`); process.exit(1); }

/** The credits as a visitor sees them: in sight, not covered, and what each line says and links to. */
const CREDITS = `(() => { const c = document.getElementById('credits'); if (!c) return null; const r = c.getBoundingClientRect(), top = document.elementFromPoint(r.left + 8, r.top + r.height / 2);
  return { shown: !!c.offsetWidth && getComputedStyle(c).visibility !== 'hidden' && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, covered: !c.contains(top), text: c.textContent, links: [...c.querySelectorAll('a')].map((a) => a.href) }; })()`;
/** What moves in the scene: cars (meshes of the kind "moving") and the people's figures (instanced, by level). */
const MOVING = `(() => { let cars = 0, people = 0, walking = 0; window.town.scene.traverse((o) => { if (o.userData.kind === 'moving') cars++; if (/^people /.test(o.name)) { people++; walking += o.count; } }); return { cars, people, walking }; })()`;
/** The time between pictures as the screen shows them, for 10 s. */
const FRAMES = `new Promise((done) => { const t = []; let last = 0; const end = performance.now() + 10000; const f = (now) => { if (last) t.push(now - last); last = now; if (now < end) requestAnimationFrame(f); else done(t); }; requestAnimationFrame(f); })`;
/** A lost graphics context (a phone's tab in the background, a driver reset) must give back the same picture. For the same picture twice
 *  the clock is held: every animation frame gets the same time, so the visit stands still, and is set to 1000 s; the town still
 *  settles (it runs on performance.now). Only the town is in the picture. */
const HOLD = `(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => raf(() => f(1e6)); })();`;
const SETTLED = "window.ready && window.town.have === 256 && window.town.settled && !window.town.fading && window.town.coming.length === 0";
const STILL = `(async () => { const c = [...document.querySelectorAll('canvas')].find((x) => x.getContext('webgl2')); for (const e of document.body.children) if (e !== c) e.style.visibility = 'hidden'; window.visit.clock(1000); await new Promise((r) => setTimeout(r, 1500)); return true; })()`;
const LOSE = `(async () => { const c = [...document.querySelectorAll('canvas')].find((x) => x.getContext('webgl2')), x = c.getContext('webgl2').getExtension('WEBGL_lose_context');
  const lost = new Promise((r) => c.addEventListener('webglcontextlost', r, { once: true })), back = new Promise((r) => c.addEventListener('webglcontextrestored', r, { once: true }));
  x.loseContext(); await lost; await new Promise((r) => setTimeout(r, 300)); x.restoreContext(); await back; return true; })()`;
/** The share of pixels that differ between two pictures (PNG, base64), in a page of their own. */
const DIFFER = (a: string, b: string) => `(async () => { const load = (s) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/png;base64,' + s; }), [x, y] = await Promise.all([load(${JSON.stringify(a)}), load(${JSON.stringify(b)})]);
  const d = (i) => { const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }), g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; }, u = d(x), v = d(y);
  let n = 0; for (let k = 0; k < u.length; k += 4) if (u[k] !== v[k] || u[k + 1] !== v[k + 1] || u[k + 2] !== v[k + 2]) n++; return n / (u.length / 4); })()`;

const { server, log, origin } = serveFolder(dir), browser = await Browser.launch(), wrong: string[] = [], said: string[] = [];
try {
  for (const id of ids) {
    const page = await browser.page("about:blank"), from = log.length, t0 = Date.now(), url = `${origin}/worlds/${id}/`; await page.viewport(1600, 900);
    await page.call("Page.navigate", { url });
    try { await page.waitFor("window.ready || window.failed", `the town of ${id}`, 240_000); } catch (e) { wrong.push(`${id}: ${(e as Error).message}`); await page.close(); continue; }
    const failed = await page.evaluate("window.failed ?? null"), ready = Date.now() - t0;
    if (failed) wrong.push(`${id}: the page failed: ${String(failed).split("\n")[0]}`);
    const c = await page.evaluate(CREDITS) as { shown: boolean; covered: boolean; text: string; links: string[] } | null;
    if (!c) wrong.push(`${id}: no credits line`);
    else {
      if (!c.shown || c.covered) wrong.push(`${id}: the credits line is ${c.shown ? "covered" : "not in sight"}`);
      const want = ["Kartverket", "CC BY 4.0", "OpenStreetMap contributors", "ODbL", "mocap.cs.cmu.edu", "three.js", ...attributions().flatMap((a) => [a.title, a.author])];
      for (const w of want) if (!c.text.includes(w)) wrong.push(`${id}: the credits do not say "${w}"`);
      for (const l of ["https://creativecommons.org/licenses/by/4.0/", "https://opendatacommons.org/licenses/odbl/1-0/", "https://www.openstreetmap.org/copyright"]) if (!c.links.includes(l)) wrong.push(`${id}: the credits do not link to ${l}`);
    }
    const moving = failed ? null : await page.evaluate(MOVING) as { cars: number; people: number; walking: number };
    if (moving && (!moving.cars || !moving.people)) wrong.push(`${id}: ${moving.cars} cars and ${moving.people} groups of people in the scene`);
    const times = failed ? [] : (await page.evaluate(FRAMES) as number[]).sort((a, b) => a - b), at = (p: number) => times[Math.min(times.length - 1, Math.floor(times.length * p))]?.toFixed(1);
    const errors = page.errors.filter((e) => !e.startsWith("warning: ")), warnings = page.errors.length - errors.length;
    for (const e of errors) wrong.push(`${id}: console: ${e.slice(0, 300)}`);
    const requests = log.slice(from), bad = requests.filter((r) => r.status >= 400);
    for (const r of bad) wrong.push(`${id}: ${r.path} answered HTTP ${r.status}`);
    const note = await page.evaluate("window.note ?? {}") as Record<string, unknown>;
    said.push(`${id}: drawn ${(ready / 1000).toFixed(1)} s after opening (${["fetch ms", "squares ms", "first picture ms"].map((k) => `${k.replace(" ms", "")} ${note[k] ?? "?"} ms`).join(", ")}), ${requests.length} requests, none failed${bad.length ? " (NOT SO)" : ""}; ${moving ? `${moving.cars} cars, ${moving.walking} people walking near; ` : ""}frame time over 10 s: median ${at(.5)} ms, 95th percentile ${at(.95)} ms (${times.length} pictures, 1600 x 900, ${String(note.gpu ?? "").slice(0, 60)}); ${errors.length} console errors, ${warnings} warnings; credits in sight`);
    await page.close();
    if (failed) continue;
    const still = await browser.page("about:blank"); await still.viewport(1600, 900); await still.call("Page.addScriptToEvaluateOnNewDocument", { source: HOLD }); await still.call("Page.navigate", { url });
    try {
      const picture = async () => { await still.waitFor(SETTLED, `the town of ${id} settled, clock held`, 120_000); await still.evaluate(STILL); return (await still.call("Page.captureScreenshot", { format: "png" })).data as string; };
      const before = await picture(); await still.evaluate(LOSE); const after = await picture();
      const share = before === after ? 0 : await still.evaluate(DIFFER(before, after)) as number;
      if (share) wrong.push(`${id}: after a lost and restored graphics context ${(share * 100).toFixed(1)} % of the picture differs`);
      for (const e of still.errors.filter((e) => !e.startsWith("warning: "))) wrong.push(`${id}: console, around a lost graphics context: ${e.slice(0, 300)}`);
      said.push(`${id}: the same picture after a lost and restored graphics context${share ? " (NOT SO)" : ""}`);
    } catch (e) { wrong.push(`${id}: ${(e as Error).message}`); }
    await still.close();
  }
  // the country's page: its map data is no part of a release (make-release.ts buildCountry), so here it must open, credit its sources, have its
  // builder beside it and say in plain words that the map is not there. That it drives is checked against an edition before a release.
  if (existsSync(join(dir, "worlds", "norway"))) {
    const page = await browser.page("about:blank"), id = "norway"; await page.viewport(1600, 900); await page.call("Page.navigate", { url: `${origin}/worlds/${id}/` });
    try {
      await page.waitFor("/could not be loaded/.test(document.getElementById('wait')?.textContent ?? '')", `the page of ${id} without its map`, 30_000);
      const c = await page.evaluate(CREDITS) as { shown: boolean; covered: boolean; text: string; links: string[] } | null;
      if (!c?.shown || c.covered) wrong.push(`${id}: the credits line is not in sight`);
      for (const w of ["OpenStreetMap contributors", "ODbL", "Kartverket", "CC BY 4.0", "Mapterhorn", "NIBIO", "Statens vegvesen", "NLOD"]) if (!c?.text.includes(w)) wrong.push(`${id}: the credits do not say "${w}"`);
      if (await page.evaluate("fetch(window.PUBLIC.builder).then((r) => r.status)") !== 200) wrong.push(`${id}: the builder is not beside the page`);
      said.push(`${id}: opens, credits its sources and says when its map is not there`);
    } catch (e) { wrong.push(`${id}: ${(e as Error).message}`); }
    await page.close();
  }
} finally {
  // the check's verdict does not hang on how Chrome ends (a group kill was refused once, EPERM, after a full run)
  await browser.close().catch((e: Error) => console.warn(`note: closing Chrome: ${e.message}`)); server.stop(true); if (temp) rmSync(temp, { recursive: true, force: true });
}
if (wrong.length) { console.error(`worlds page: ${wrong.length} problem(s)\n  ${wrong.join("\n  ")}`); console.log(said.join("; ")); process.exit(1); }
console.log(`worlds page ${temp ? "(built alone)" : `(from ${given})`}: ${said.join("; ")}`);
