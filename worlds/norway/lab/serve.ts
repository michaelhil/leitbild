// The drive lab's server: the Norway page from this worktree's own files, with Walk, Drive and Fly, against the maps where they lie on this Mac.
//   bun worlds/norway/lab/serve.ts [--port 4180] [--map national|nine] [--heights public|local]
// It prints its address. Edit a file of the page, reload the browser: the page and builder scripts are built again on the first request after a file changed.
// Maps are read where they lie (paths.ts), by byte range as the released page asks; heights come from the public service (as the released page does)
// or, with ?heights=local, from the coarse tiles on this Mac. Drive's vehicle is built from this worktree's assets (the first that states the role
// road-vehicle, as worlds/norway/vehicle.ts looks for it) and answered at /api/catalog and the files it names; nothing of it is kept in the lab.
// The released page is not touched: this file only calls its server's functions (../serve.ts).
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs"; import { tmpdir } from "node:os"; import { basename, join } from "node:path";
import { bundle, part } from "../serve.ts";
import { ASSETS, COARSE_HEIGHTS, COARSE_LEVEL, DEFAULT_MAP, DEFAULT_PORT, MAPS, NOT_SOURCES, PUBLIC_HEIGHTS, SOURCES, WORLD } from "./paths.ts";

/** What the sources are now: the newest change and the number of files, so that a changed, new or removed file is a new build. */
export function signature() {
  let newest = 0, files = 0; const walk = (p: string) => { if (NOT_SOURCES.includes(p) || basename(p) === "node_modules") return; const s = statSync(p, { throwIfNoEntry: false }); if (!s) return;
    if (s.isDirectory()) { for (const f of readdirSync(p)) walk(join(p, f)); return; } if (/\.test\.ts$/.test(p)) return; files++; newest = Math.max(newest, s.mtimeMs); };
  SOURCES.forEach(walk); return `${newest}:${files}`;
}
type Scripts = { page: string; builder: string; ms: number };
/** The page's two scripts, built again when a source changed; a request that comes while one is being built waits for it. A failed build is not kept. */
export function scripts() {
  let held: { sig: string; made: Promise<Scripts> } | undefined;
  return () => { const sig = signature(); if (held?.sig === sig) return held.made; const t = performance.now(), made = Promise.all([bundle("page.ts"), bundle("builder.ts")]).then(([page, builder]) => ({ page, builder, ms: performance.now() - t })); held = { sig, made }; made.catch(() => { if (held?.made === made) held = undefined; }); return made; };
}
/** Where the page is sent first: the map by name, the heights from the public service or the coarse tiles of this Mac. */
export const address = (map: string, heights: "public" | "local") => `/?facts=maps/${map}&heights=${heights === "local" ? "heights&level=" + COARSE_LEVEL : encodeURIComponent(PUBLIC_HEIGHTS)}`;

/** The vehicle's files: this worktree's library built for the one asset that states the role road-vehicle, by the server's own loader (server/room-library.ts)
 *  into a folder of its own, which goes at the end. Several such assets: the first by name (the page would take the first of the editions table). */
async function vehicleLibrary(temp: string) {
  const { read } = await import("../../../shared/components/src/index.ts"), lib = read([ASSETS]), found = [...lib.comps].filter(([, c]) => c.roles.includes("road-vehicle")).map(([id]) => id).sort();
  if (!found.length) return undefined; process.env.SYNERGON_ASSET = found[0];   // read by server/room-library.ts when it is first imported: only that asset's edition is built
  const { loadRoomLibrary } = await import("../../../server/room-library.ts"), { cardFiles } = await import("../../../generator/component-cards.ts"), library = await loadRoomLibrary(join(temp, "build"));
  return { releases: library.catalog.releases, files: library.files, cards: new Map(cardFiles(library.cards).map(([name, text]) => ["/components/" + name, Buffer.from(text)])) };
}

export async function serveLab({ port = DEFAULT_PORT, map = DEFAULT_MAP, heights = "public" }: { port?: number; map?: string; heights?: "public" | "local" } = {}) {
  if (!MAPS[map]) throw new Error(`no map called ${map} (${Object.keys(MAPS).join(", ")})`);
  const gone = Object.entries(MAPS).filter(([, p]) => !existsSync(p)); if (gone.length) throw new Error("No map at " + gone.map(([n, p]) => `${n}: ${p}`).join(", ") + " (they lie in the main checkout's work/anywhere-norway; SYNERGON_NORWAY_WORK says another place)");
  const temp = mkdtempSync(join(tmpdir(), "synergon-lab-")), build = scripts(), js = { "content-type": "text/javascript", "cache-control": "no-store" }, plain = { "cache-control": "no-store" };
  let ready = "waiting"; const car = vehicleLibrary(temp).then((v) => { ready = v ? "ready" : "none"; return v; }, (e: Error) => { ready = "failed"; console.error("The vehicle could not be built: " + e.message); return Promise.reject(e); }); car.catch(() => {});
  const server = Bun.serve({ port, hostname: "127.0.0.1", idleTimeout: 120, async fetch(q) {
    const u = new URL(q.url), p = u.pathname;
    if (p === "/page.js" || p === "/builder.js") {
      try { const s = await build(); return new Response(p === "/page.js" ? s.page : s.builder, { headers: { ...js, "x-built-ms": s.ms.toFixed(0) } }); }
      catch (e) { const m = ((e as AggregateError).errors?.map((x) => { const p = (x as { position?: { file: string; line: number } }).position; return (p ? `${p.file}:${p.line}: ` : "") + String(x); }).join("\n") ?? (e as Error).message); console.error(m); return new Response(p === "/page.js" ? `const w = document.getElementById("wait"); w.hidden = false; w.style.maxWidth = "90vw"; w.style.whiteSpace = "pre-wrap"; w.textContent = ${JSON.stringify(m)};` : `throw new Error(${JSON.stringify(m)});`, { status: 500, headers: js }); }
    }
    if (p === "/") { if (!u.searchParams.has("facts")) return Response.redirect(u.origin + address(map, heights), 302); return new Response(Bun.file(join(WORLD, "page.html")), { headers: { "content-type": "text/html;charset=utf-8", ...plain } }); }
    const named = /^\/(national|nine)$/.exec(p); if (named) return Response.redirect(u.origin + address(named[1]!, u.searchParams.get("heights") === "local" ? "local" : u.searchParams.get("heights") === "public" ? "public" : heights), 302);
    const m = /^\/maps\/(\w+)\/(\d+_\d+\.(?:facts|forest)|edition\.json|names\.json|roads\.bin)$/.exec(p); if (m) return MAPS[m[1]!] ? part(join(MAPS[m[1]!]!, m[2]!), q) : new Response("none", { status: 404 });
    const h = /^\/heights\/(\d+\/\d+\/\d+\.webp)$/.exec(p); if (h) return part(join(COARSE_HEIGHTS, h[1]!), q);
    if (p === "/favicon.ico") return new Response(null, { status: 204 });
    if (p === "/api/catalog") { try { const v = await car; return Response.json({ releases: v?.releases ?? [] }, { headers: plain }); } catch (e) { return new Response((e as Error).message, { status: 503 }); } }
    try { const v = await car, bytes = v?.files.get(p) ?? v?.cards.get(p); if (bytes) return new Response(new Uint8Array(bytes), { headers: { "content-type": p.endsWith(".glb") ? "model/gltf-binary" : "application/json", ...plain } }); } catch { /* said above */ }
    return new Response("none", { status: 404 });
  } });
  return { server, url: `http://127.0.0.1:${server.port}`, vehicle: () => ready, built: car.then(() => undefined, () => undefined), close() { server.stop(true); rmSync(temp, { recursive: true, force: true }); } };
}

if (import.meta.main) {
  const args = process.argv.slice(2), opt = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
  if (args.includes("--help") || args.includes("-h")) { console.log("bun worlds/norway/lab/serve.ts [--port 4180] [--map national|nine] [--heights public|local]\n  the page of this worktree; reload after an edit. Two worktrees side by side: give each its own --port."); process.exit(0); }
  const heights = (opt("--heights") ?? "public") as "public" | "local", map = opt("--map") ?? DEFAULT_MAP; if (heights !== "public" && heights !== "local") throw new Error("--heights is public or local");
  const t0 = performance.now(); let lab; try { lab = await serveLab({ port: Number(opt("--port") ?? DEFAULT_PORT), map, heights }); } catch (e) { if (opt("--port") || !/EADDRINUSE|in use/i.test(String((e as Error).message))) throw e; lab = await serveLab({ port: 0, map, heights }); }
  console.log(`Drive lab: ${lab.url}/   (${map} map, ${heights === "local" ? "coarse height tiles on this Mac" : "public height service"})`);
  console.log(`  other maps and heights: ${lab.url}/nine   ${lab.url}/national   add ?heights=local or ?heights=public`);
  lab.built.then(() => console.log(`  vehicle for Drive: ${lab.vehicle()} (${((performance.now() - t0) / 1000).toFixed(1)} s after start)`));
  for (const s of ["SIGINT", "SIGTERM"]) process.once(s, () => { lab.close(); process.exit(0); });
}
