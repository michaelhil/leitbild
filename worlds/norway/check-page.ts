// bun worlds/norway/check-page.ts [--dist <folder>] [--fresh]   The page of the whole country as a visitor opens it, in headless, muted
// Chrome, without the internet: from dist/ when it holds the page (or from --dist), else (or with --fresh) built alone into a temporary folder.
// Without its map (a release holds none) it opens, credits its sources, has its builder beside it and says in plain words that the map is not there.
import { existsSync, mkdtempSync, rmSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
import { Browser } from "../../tools/render.ts"; import { buildNorway, PAGE } from "./release.ts"; import { part } from "./serve.ts";

const ROOT = join(import.meta.dir, "../.."), args = process.argv.slice(2), opt = (n: string) => args.includes(n) ? args[args.indexOf(n) + 1] : undefined;
/** The credits as a visitor sees them: in sight, not covered, and what they say. */
const CREDITS = `(() => { const c = document.getElementById("credits"); if (!c) return null; const r = c.getBoundingClientRect(), top = document.elementFromPoint(r.left + 8, r.top + r.height / 2); return { shown: !!c.offsetWidth && getComputedStyle(c).visibility !== "hidden" && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, covered: !c.contains(top), text: c.textContent }; })()`;

const temp = mkdtempSync(join(tmpdir(), "synergon-norway-")), given = opt("--dist") ?? join(ROOT, "dist"), alone = args.includes("--fresh") || !existsSync(join(given, PAGE)), dir = alone ? temp : given, wrong: string[] = [], said: string[] = [];
if (alone) await buildNorway(dir);
const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch(q) { const p = new URL(q.url).pathname; return p.startsWith(`/${PAGE}/`) ? part(join(dir, p.endsWith("/") ? p + "index.html" : p), q) : new Response(null, { status: p === "/favicon.ico" ? 204 : 404 }); } });
const browser = await Browser.launch();
try {
  const p = await browser.page("about:blank"); await p.viewport(1600, 900); await p.call("Page.navigate", { url: `http://127.0.0.1:${server.port}/${PAGE}/` }); await p.waitFor(`/could not be loaded/.test(document.getElementById("wait")?.textContent ?? "")`, "the page without its map", 30_000);
  const c = await p.evaluate(CREDITS) as { shown: boolean; covered: boolean; text: string } | null; if (!c?.shown || c.covered) wrong.push("the credits line is not in sight");
  for (const w of ["OpenStreetMap contributors", "ODbL", "Kartverket", "CC BY 4.0", "Mapterhorn", "NIBIO", "Statens vegvesen", "NLOD"]) if (!c?.text.includes(w)) wrong.push(`the credits do not say "${w}"`);
  if (await p.evaluate("fetch(window.PUBLIC.builder).then((r) => r.status)") !== 200) wrong.push("the builder is not beside the page"); said.push("opens, credits its sources and says when its map is not there"); await p.close();
} catch (e) { wrong.push((e as Error).message);
} finally {
  // the check's verdict does not hang on how Chrome ends (a group kill was refused once, EPERM, after a full run)
  await browser.close().catch((e: Error) => console.warn(`note: closing Chrome: ${e.message}`)); server.stop(true); rmSync(temp, { recursive: true, force: true });
}
if (wrong.length) { console.error(`norway page: ${wrong.length} problem(s)\n  ${wrong.join("\n  ")}`); console.log(said.join("; ")); process.exit(1); }
console.log(`norway page ${alone ? "(built alone)" : `(from ${given})`}: ${said.join("; ")}`);
