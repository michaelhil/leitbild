// The release of the generated worlds: one plain page per place that has its built data (worlds/<id>/place.json and ground.bin),
// written to <out>/worlds/<id>/ by tools/dist.ts (`buildWorlds`), or alone: bun worlds/src/make-release.ts <out folder>.
// Each page folder: index.html (the credits always on it), page.<hash>.js (the picture, three.js inside), worker.<hash>.js (the
// builder of the town's squares, as a string the page starts as its worker), place.<hash>.json, ground.<hash>.bin, people/ and
// moves.<hash>.bin: the searches of the visitor's builder (the cars' ways and starts, the people's walks; worlds/src/moves.ts), made
// here from the committed data so that no visitor waits for them and they can never be older than the rules.
// Every name but index.html carries its content's hash: Caddy sends .html and .json with no-cache and .js, .bin and .jpg with no
// cache header at all, so a browser may keep those as long as it likes; a new release names new files. index.html tells the page
// those names in window.PLACE (plain name -> hashed name), which also makes it the visitor's page (page.ts: the visit controls).
// Beside them the page of the whole country, worlds/norway/ (`buildCountry`), which fetches its data as the visitor goes.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { fromSteps } from "./data.ts";
import { findMoves, packMoves } from "./moves.ts";
import { attributions, creditBlocks } from "../../viewer/src/credits-read.ts";

const HERE = import.meta.dir, WORLDS = join(HERE, ".."), PEOPLE = join(WORLDS, "people");
/** What may never be in a released script: a path of this computer or of the repository's own layout. */
const LEAKS = ["/Users/", "worktrees"];   // paths of ours; nothing else, so that a word inside three.js cannot trip it
const hash = (b: Uint8Array | string) => createHash("sha256").update(b).digest("hex").slice(0, 10);
const named = (name: string, body: Uint8Array | string) => name.replace(/(\.[a-z0-9]+)$/, `.${hash(body)}$1`);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const out = (label: string, href: string) => `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(label)}</a>`;

/** page.ts as a module and worker.ts as one plain script, minified, three.js from the repository's node_modules. */
async function bundle(entry: string, format: "esm" | "iife") {
  const made = await Bun.build({ entrypoints: [join(HERE, entry)], target: "browser", format, minify: true, sourcemap: "none" });
  if (!made.success || made.outputs.length !== 1) throw new Error(`worlds: bundling ${entry} failed: ${made.logs.join("\n")}`);
  const text = await made.outputs[0]!.text(), leak = LEAKS.find((w) => text.includes(w));
  if (leak) throw new Error(`worlds: the bundle of ${entry} holds "${leak}"`);
  return text;
}

/** The credits: heights and map always in sight; the people's clothes, their walk and the drawing library behind "Credits". */
function credits(placeFile: string) {
  const clothes = attributions(), cmu = creditBlocks().find((b) => b.kind === "p" && b.text?.includes("mocap.cs.cmu.edu") && b.text.startsWith("The data used"))?.text;
  if (!cmu) throw new Error("worlds: assets/manikin/CREDITS.md has no motion-capture credit line");
  const line = `Heights © ${out("Kartverket", "https://www.kartverket.no/")} (${out("CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/")}) · Map data © ${out("OpenStreetMap contributors", "https://www.openstreetmap.org/copyright")} (${out("ODbL", "https://opendatacommons.org/licenses/odbl/1-0/")})`;
  const more = [
    `The ground, the houses' heights and the trees are measured from Kartverket's national height model (1 m), © Kartverket, ${out("CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/")}.`,
    `Houses, roads, areas and the land beyond are drawn from ${out("OpenStreetMap", "https://www.openstreetmap.org/copyright")} data, © OpenStreetMap contributors, ${out("ODbL 1.0", "https://opendatacommons.org/licenses/odbl/1-0/")}. The town's data made from it is offered under the same licence: ${out("place.json", placeFile)}.`,
    `The people's clothes: ${clothes.map((c) => `“${esc(c.title)}” by ${esc(c.author)}`).join(" and ")}, from the ${out("MakeHuman community", "http://www.makehumancommunity.org")}, ${out("CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/")}, adapted.`,
    `The people's walk: ${esc(cmu.replace("mocap.cs.cmu.edu", "\u0000"))}`.replace("\u0000", out("mocap.cs.cmu.edu", "http://mocap.cs.cmu.edu/")),
    `Drawn with ${out("three.js", "https://threejs.org/")} (MIT licence); the cars' shapes come from its city example.`,
  ];
  return `<footer id="credits">${line} · <details><summary>Credits</summary>${more.map((p) => `<p>${p}</p>`).join("")}</details></footer>`;
}

function page(title: string, files: Record<string, string>, scripts: { page: string; worker: string }) {
  const css = `html,body{margin:0;height:100%;overflow:hidden;background:#b7c3cb}
#wait{position:fixed;inset:0;display:grid;place-items:center;padding:0 12%;text-align:center;font:18px/1.5 system-ui,sans-serif;color:#1c262d}
#credits{position:fixed;left:16px;bottom:12px;max-width:min(640px,calc(100% - 32px));box-sizing:border-box;padding:4px 10px;border-radius:6px;background:rgba(16,20,24,.72);color:#fff;font:12px/1.5 system-ui,sans-serif;z-index:5}
#credits a{color:#cfe3ff}#credits details{display:inline}#credits summary{display:inline;cursor:pointer;text-decoration:underline}
#credits details[open]{display:block;max-height:50vh;overflow:auto}#credits p{margin:6px 0}`;
  // the page's own failures end in window.failed (page.ts); with the waiting line still up, say so in plain words instead
  const sorry = `{const say=(why)=>{const w=document.getElementById("wait");if(!w||w.dataset.failed)return;w.dataset.failed="1";w.textContent="This browser could not open the town ("+String(why||"unknown").split("\\n")[0].slice(0,160)+"). It needs a recent browser with WebGL 2, as Chrome, Edge, Firefox or Safari on a computer usually are."};addEventListener("error",(e)=>say(e.message));addEventListener("unhandledrejection",(e)=>say(e.reason&&e.reason.message||e.reason));const t=setInterval(()=>{if(window.failed){clearInterval(t);say(window.failed)}else if(window.ready)clearInterval(t)},500)}`;
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} — a town made from open map data</title>
<meta name="description" content="${esc(title)}, Norway, 2 x 2 km, built in the browser from open heights and map data: fly over it and drive through it.">
<style>${css}</style>
<div id="wait">${esc(title)} is being built in your browser. The first time it loads about 10 MB; building it takes 5 to 20 seconds …</div>
${credits(files["place.json"]!)}
<script>window.PLACE=${JSON.stringify(files)};${sorry}</script>
<script defer src="${scripts.worker}"></script>
<script type="module" src="${scripts.page}"></script>
</html>
`;
}

/** The heights as the page reads them (page.ts `file`): ground.bin unpacked, each row's steps added up. */
const heights = (bin: Uint8Array) => { const raw = gunzipSync(bin); return fromSteps(new Int16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2).slice()); };

/** The page of the whole country (worlds/norway): its own page.html, with its two scripts under hashed names and told where its files lie
 *  (public.json). Its map data is no part of a release: an edition lies in a folder of its own on the server and is never changed
 *  (deploy/synergon.caddy, /maps/); the heights come straight from where they are published. */
async function buildCountry(outDir: string): Promise<string> {
  const from = join(WORLDS, "norway"), dir = join(outDir, "worlds", "norway"), tag = `<script type="module" src="page.js"></script>`;
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const put = async (name: string, entry: string) => { const body = await bundle(entry, "esm"), as = named(name, body); writeFileSync(join(dir, as), body); return { as, kB: (body.length / 1e3).toFixed(0) }; };
  const script = await put("page.js", "../norway/page.ts"), builder = await put("builder.js", "../norway/builder.ts"), at = await Bun.file(join(from, "public.json")).json() as { facts: string; heights: string };
  const parts = (await Bun.file(join(from, "page.html")).text()).split(tag); if (parts.length !== 2) throw new Error("worlds: norway/page.html does not load page.js once");
  writeFileSync(join(dir, "index.html"), parts.join(`<script>window.PUBLIC=${JSON.stringify({ ...at, builder: builder.as })}</script>\n<script type="module" src="${script.as}"></script>`));
  return `norway (page script ${script.kB} kB, builder ${builder.kB} kB, map data from ${at.facts})`;
}

/** Writes <out>/worlds/<id>/ for every place with built data, and the country's page; returns one line on what was written. */
export async function buildWorlds(outDir: string): Promise<string> {
  const places = readdirSync(WORLDS).filter((id) => existsSync(join(WORLDS, id, "place.json")) && existsSync(join(WORLDS, id, "ground.bin")));
  if (!places.length) throw new Error("worlds: no place with built data (worlds/<id>/place.json and ground.bin)");
  const pageJs = await bundle("page.ts", "esm"), workerJs = `window.WORKER=${JSON.stringify(await bundle("worker.ts", "iife"))};\n`;
  const said: string[] = [];
  for (const id of places) {
    const dir = join(outDir, "worlds", id), where = await Bun.file(join(WORLDS, id, "where.json")).json() as { title: string; cars: number };
    rmSync(dir, { recursive: true, force: true }); mkdirSync(join(dir, "people"), { recursive: true });
    const files: Record<string, string> = {}, put = (name: string, body: Uint8Array | string) => { const as = named(name, body); writeFileSync(join(dir, as), body); return as; };
    for (const f of ["place.json", "ground.bin"]) files[f] = put(f, new Uint8Array(await Bun.file(join(WORLDS, id, f)).arrayBuffer()));
    const t = performance.now(), found = findMoves(await Bun.file(join(WORLDS, id, "place.json")).json(), heights(new Uint8Array(await Bun.file(join(WORLDS, id, "ground.bin")).arrayBuffer())), where.cars), moves = gzipSync(packMoves(found), { level: 9 });
    files["moves.bin"] = put("moves.bin", moves); const searched = (performance.now() - t) / 1000;
    for (const f of ["people.json", "people.bin", "skin-f.jpg", "skin-m.jpg"]) files[`people/${f}`] = put(`people/${f}`, new Uint8Array(await Bun.file(join(PEOPLE, f)).arrayBuffer()));
    const scripts = { page: put("page.js", pageJs), worker: put("worker.js", workerJs) };
    writeFileSync(join(dir, "index.html"), page(where.title, files, scripts));
    const bytes = readdirSync(dir, { recursive: true }).map((f) => join(dir, String(f))).filter((f) => statSync(f).isFile()).reduce((n, f) => n + statSync(f).size, 0);
    said.push(`${id} (${(bytes / 1e6).toFixed(1)} MB, moves ${(moves.length / 1e6).toFixed(2)} MB searched in ${searched.toFixed(1)} s (${found.routes.none ? "no traffic: too few crossings" : `${found.routes.cars} cars`}, ${found.walkers.people.length} people), page script ${(pageJs.length / 1e3).toFixed(0)} kB, builder ${(workerJs.length / 1e3).toFixed(0)} kB)`);
  }
  said.push(await buildCountry(outDir));
  return `the page of ${said.join(", ")} → worlds/`;
}

if (import.meta.main) {
  const to = process.argv[2];
  if (!to) { console.error("usage: bun worlds/src/make-release.ts <out folder>   (writes <out>/worlds/<id>/)"); process.exit(2); }
  console.log("worlds: " + await buildWorlds(to));
}
