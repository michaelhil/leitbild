// bun worlds/src/check-page.ts [--dist <folder>] [--fresh]   The page of every generated world as a visitor opens it, in headless,
// muted Chrome, served as Caddy serves the release (tools/dist.ts serveFolder): from dist/ when it holds worlds/ (or from --dist),
// else (or with --fresh) from the worlds' pages alone, built into a temporary folder. Fails when the town is not drawn (window.ready,
// window.failed), on any error in the page's console, on any request that does not answer, when the credits line is not in sight or
// lacks a credit, when the scene has no cars or no people, when no square lets go of its arrays once uploaded, and when the town does
// not come back whole after a lost and restored graphics context (WEBGL_lose_context). Reports, and does not fail on, the frame time over 10 s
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
const ids = readdirSync(join(dir, "worlds")).filter((id) => existsSync(join(dir, "worlds", id, "index.html")));
if (!ids.length) { console.error(`no page of a world in ${join(dir, "worlds")}`); process.exit(1); }

/** The credits as a visitor sees them: in sight, not covered, and what each line says and links to. */
const CREDITS = `(() => { const c = document.getElementById('credits'); if (!c) return null; const r = c.getBoundingClientRect(), top = document.elementFromPoint(r.left + 8, r.top + r.height / 2);
  return { shown: !!c.offsetWidth && getComputedStyle(c).visibility !== 'hidden' && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, covered: !c.contains(top), text: c.textContent, links: [...c.querySelectorAll('a')].map((a) => a.href) }; })()`;
/** What moves in the scene: cars (meshes of the kind "moving") and the people's figures (instanced, by level). */
const MOVING = `(() => { let cars = 0, people = 0, walking = 0; window.town.scene.traverse((o) => { if (o.userData.kind === 'moving') cars++; if (/^people /.test(o.name)) { people++; walking += o.count; } }); return { cars, people, walking }; })()`;
/** The time between pictures as the screen shows them, for 10 s. */
const FRAMES = `new Promise((done) => { const t = []; let last = 0; const end = performance.now() + 10000; const f = (now) => { if (last) t.push(now - last); last = now; if (now < end) requestAnimationFrame(f); else done(t); }; requestAnimationFrame(f); })`;

/** A lost and restored graphics context, as a phone's tab in the background or a driver reset causes. The squares let go of their
 *  arrays once on the graphics card (view.ts gone), so the page must make them again (Town.renew). Counts first how many squares let
 *  go, so that a page which keeps them all fails too; then waits until the builder has made all 256 again (so that a page which does
 *  not rebuild fails as well) and the town is settled, and counts the cars. */
const RESTORE = `(async () => { const t = window.town, c = [...document.querySelectorAll('canvas')].find((x) => x.getContext('webgl2')), lose = c.getContext('webgl2').getExtension('WEBGL_lose_context'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const letGo = t.tiles.filter((q) => q.now && q.now.meshes.some((o) => !o.isInstancedMesh && o.geometry.attributes.position.array === null)).length, made = t.made;
  const lost = new Promise((r) => c.addEventListener('webglcontextlost', r, { once: true })); lose.loseContext(); await lost; await wait(300);
  const back = new Promise((r) => c.addEventListener('webglcontextrestored', r, { once: true })); lose.restoreContext(); await back; const t0 = performance.now();
  while (!(t.made - made >= 256 && t.have === 256 && t.settled) && performance.now() - t0 < 60000) await wait(100);
  let cars = 0; window.town.scene.traverse((o) => { if (o.userData.kind === 'moving') cars++; });
  return { letGo, remade: t.made - made, have: t.have, settled: t.settled, ms: Math.round(performance.now() - t0), cars }; })()`;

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
    const back = failed ? null : await page.evaluate(RESTORE) as { letGo: number; remade: number; have: number; settled: boolean; ms: number; cars: number };
    if (back && !back.letGo) wrong.push(`${id}: no square let go of its arrays once on the graphics card`);
    if (back && (back.remade < 256 || back.have < 256 || !back.settled || !back.cars)) wrong.push(`${id}: after a lost and restored graphics context, ${back.remade} squares made again, ${back.have} of 256 shown and ${back.cars} cars, ${back.settled ? "settled" : "not settled"} after ${back.ms} ms`);
    const errors = page.errors.filter((e) => !e.startsWith("warning: ")), warnings = page.errors.length - errors.length;
    for (const e of errors) wrong.push(`${id}: console: ${e.slice(0, 300)}`);
    const requests = log.slice(from), bad = requests.filter((r) => r.status >= 400);
    for (const r of bad) wrong.push(`${id}: ${r.path} answered HTTP ${r.status}`);
    const note = await page.evaluate("window.note ?? {}") as Record<string, unknown>;
    said.push(`${id}: drawn ${(ready / 1000).toFixed(1)} s after opening (${["fetch ms", "squares ms", "first picture ms"].map((k) => `${k.replace(" ms", "")} ${note[k] ?? "?"} ms`).join(", ")}), ${requests.length} requests, none failed${bad.length ? " (NOT SO)" : ""}; ${moving ? `${moving.cars} cars, ${moving.walking} people walking near; ` : ""}frame time over 10 s: median ${at(.5)} ms, 95th percentile ${at(.95)} ms (${times.length} pictures, 1600 x 900, ${String(note.gpu ?? "").slice(0, 60)}); ${back ? `graphics context lost and restored: ${back.letGo} squares had let go of their arrays, all ${back.have} back in ${(back.ms / 1000).toFixed(1)} s; ` : ""}${errors.length} console errors, ${warnings} warnings; credits in sight`);
    await page.close();
  }
} finally {
  // the check's verdict does not hang on how Chrome ends (a group kill was refused once, EPERM, after a full run)
  await browser.close().catch((e: Error) => console.warn(`note: closing Chrome: ${e.message}`)); server.stop(true); if (temp) rmSync(temp, { recursive: true, force: true });
}
if (wrong.length) { console.error(`worlds page: ${wrong.length} problem(s)\n  ${wrong.join("\n  ")}`); console.log(said.join("; ")); process.exit(1); }
console.log(`worlds page ${temp ? "(built alone)" : `(from ${given})`}: ${said.join("; ")}`);
