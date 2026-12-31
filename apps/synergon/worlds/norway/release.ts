// The page of the whole country as a release holds it: written to <out>/worlds/norway/ by tools/dist.ts (`buildNorway`), or alone:
//   bun worlds/norway/release.ts <out folder>
// Its own page.html, with its three scripts, the map's worker, the people's figures and the special places' files under names that carry their content's hash, told in window.PUBLIC where its files lie (public.json).
// Beside it session.html, the same page for a session of the scenario model (session/page.ts), told also which site holds the sessions, and under
// session-grounds/ the file of each place that is worked in as an engine reads it, named by its checksum: a session's ground names its file so.
// Caddy sends .html with no-cache and .js with no cache header at all, so a browser may keep a script as long as it likes; a new release names new files.
// The map data is no part of a release: an edition lies in a folder of its own on the server and is never changed (deploy/synergon.caddy, /maps/);
// the heights come straight from where they are published, and the map to pick a spot on from Leitbild (its style, tiles and fonts).
import { createHash } from "node:crypto"; import { mkdirSync, rmSync, writeFileSync } from "node:fs"; import { join } from "node:path"; import { workerFile } from "@shared/map/files"; import { placeForEngine, placesWorkedIn } from "../../packages/place/for-engine.ts"; import { PLACES } from "./register.ts";
const HERE = import.meta.dir;
/** Where the page stands in a release; where its map and heights lie. */
export const PAGE = "worlds/norway", PUBLIC = await Bun.file(join(HERE, "public.json")).json() as { facts: string; heights: string; map: string; /** The site that lets agents in and takes their messages (session/page.ts). */ sessions: string; /** The addresses of that site: a page round the page of a session is asked who the person is at these alone (session/in-frame.ts). */ askedAt: string[] };
/** What may never be in a released script: a path of this computer or of the repository's own layout, and nothing else, so that a word inside three.js cannot trip it. */
const LEAKS = ["/Users/", "worktrees"];
/** One entry of this folder for the browser, minified, three.js from the repository's node_modules. */
async function bundle(entry: string) {
  const made = await Bun.build({ entrypoints: [join(HERE, entry)], target: "browser", format: "esm", minify: true, sourcemap: "none" });
  if (!made.success || made.outputs.length !== 1) throw new Error(`norway: bundling ${entry} failed: ${made.logs.join("\n")}`);
  const text = await made.outputs[0]!.text(), leak = LEAKS.find((w) => text.includes(w)); if (leak) throw new Error(`norway: the bundle of ${entry} holds "${leak}"`); return text;
}
/** Writes <out>/worlds/norway/; returns one line on what was written. */
export async function buildNorway(out: string): Promise<string> {
  const dir = join(out, PAGE), tag = `<script type="module" src="page.js"></script>`; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const keep = (body: string | Uint8Array, name: string, end: string) => { const as = `${name}.${createHash("sha256").update(body).digest("hex").slice(0, 10)}.${end}`; writeFileSync(join(dir, as), body); return { as, kB: (body.length / 1e3).toFixed(0) }; }, put = async (name: string) => keep(await bundle(name + ".ts"), name, "js");
  const file = async (name: string, end: string) => keep(new Uint8Array(await Bun.file(join(HERE, "people", `${name}.${end}`)).arrayBuffer()), name, end), bin = await file("people", "bin"), people = { bin: bin.as, f: (await file("skin-f", "jpg")).as, m: (await file("skin-m", "jpg")).as };
  const script = await put("page"), builder = await put("builder"), map = await put("atlas-map"), worker = keep(await Bun.file(workerFile).text(), "map-worker", "js"), { facts, heights } = PUBLIC, parts = (await Bun.file(join(HERE, "page.html")).text()).split(tag); if (parts.length !== 2) throw new Error("norway: page.html does not load page.js once");
  const sets = Object.fromEntries(await Promise.all(Object.values(PLACES).flatMap((p) => p.works ? [p.works.heights] : Object.values(p.sets)).map(async (name) => [name, keep(await Bun.file(join(HERE, "places", name)).text(), name.replace(/\.json$/, ""), "json").as])));
  // the worker is a .js file, which the server is known to send as a script; MapLibre starts it as a module only if its address ends in .mjs, and what follows # never reaches the server
  const told = { facts, heights, builder: builder.as, people, atlas: { style: PUBLIC.map, script: map.as, worker: worker.as + "#.mjs" }, sets };
  writeFileSync(join(dir, "index.html"), parts.join(`<script>window.PUBLIC=${JSON.stringify({ ...told, line: "/api/places/" })}</script>\n<script type="module" src="${script.as}"></script>`));
  // the page of a session, and the grounds its sessions may name; a place with a machine this site has no simulation of has no such file
  const session = keep(await bundle("session/page.ts"), "session", "js"); mkdirSync(join(dir, "session-grounds"));
  const without: string[] = [], grounds = placesWorkedIn().filter((id) => { try { const file = placeForEngine(id)!; writeFileSync(join(dir, "session-grounds", `${file.sha256}.json`), file.text); return true; } catch { without.push(id); return false; } });
  writeFileSync(join(dir, "session.html"), parts.join(`<script>window.PUBLIC=${JSON.stringify({ ...told, sessions: PUBLIC.sessions, askedAt: PUBLIC.askedAt })}</script>\n<script type="module" src="${session.as}"></script>`));
  return `page script ${script.kB} kB, builder ${builder.kB} kB, the map to pick on ${map.kB} kB and its worker ${worker.kB} kB, the people ${bin.kB} kB, the page of a session ${session.kB} kB with the ground of ${grounds.join(", ") || "no place"}${without.length ? ` (none of ${without.join(", ")})` : ""}, map data from ${PUBLIC.facts} → ${PAGE}/`;
}
if (import.meta.main) { const to = process.argv[2]; if (!to) { console.error("usage: bun worlds/norway/release.ts <out folder>   (writes <out>/worlds/norway/)"); process.exit(2); } console.log("norway: " + await buildNorway(to)); }
