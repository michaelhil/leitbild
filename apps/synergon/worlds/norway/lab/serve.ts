// The drive lab's server: the Norway page from this worktree's own files, with Walk, Drive and Fly, against the maps where they lie on this Mac.
//   bun worlds/norway/lab/serve.ts [--port 4180] [--host <address>] [--map national|nine] [--heights public|kept] [--kept <folder>] [--fresh]
// It prints its address. Edit a file of the page, reload the browser: the page and builder scripts are built again on the first request after a file changed.
// Maps are read where they lie (paths.ts), by byte range as the released page asks; heights come from the public service (as the released page does)
// or, with --heights kept, from a folder of this Mac that holds the same tiles (keptHeights). Drive's vehicle is built from this worktree's assets (the first that states the role
// road-vehicle, as worlds/norway/vehicle.ts looks for it) and answered at /api/catalog and the files it names; nothing of it is kept in the lab.
// The page script is ./page.ts (window.lab, ./lab.ts, then the page itself) and the builder ./builder.ts (the builder, watched); the released page is not touched:
// this file only calls its server's functions (../serve.ts).
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { dirname, join, resolve } from "node:path";
import { atlasFile, bundle, part } from "../serve.ts"; import { flags } from "./flags.ts"; import type { Register } from "../register.ts"; import type { Scene } from "@shared/components"; import { behind, things } from "@shared/components/scene";
import { ASSETS, DEFAULT_MAP, DEFAULT_PORT, KEPT_HEIGHTS, KEPT_MOST, KEPT_SCENERY, MAPS, PUBLIC_HEIGHTS, WORLD } from "./paths.ts";

/** The files a build was made of, as the bundler itself reports them (its metafile, which Bun has at run time but its type file lacks: what the two entries import, TOML data included; three stays outside),
 *  so that the list cannot drift from what the page imports. Paths come relative to the working folder. */
async function inputsOf(entries: string[]) { const r = await Bun.build({ entrypoints: entries.map((e) => join(WORLD, e)), target: "browser", format: "esm", metafile: true, external: ["three", "three/*"] } as Bun.BuildConfig) as unknown as { metafile: { inputs: Record<string, unknown> } }; return Object.keys(r.metafile.inputs).map((k) => resolve(process.cwd(), k)); }
/** What the files are now: the newest change and how many exist, so that a changed or removed file is a new build. */
export function signature(files: string[]) { let newest = 0, there = 0; for (const f of files) { const s = statSync(f, { throwIfNoEntry: false }); if (s) { there++; newest = Math.max(newest, s.mtimeMs); } } return { newest, there }; }
type Scripts = { page: string; builder: string; ms: number };
/** The page's two scripts, built again when a file of the last build changed; a request that comes while one is being built waits for it. A failed build is not kept
 *  (and so is tried again by the next request), nor is one whose files changed while it ran. */
export function scripts() {
  let held: { files: string[]; sig: string; made: Promise<Scripts> } | undefined;
  const key = (f: string[]) => { const s = signature(f); return s.newest + ":" + s.there; };
  return () => {
    if (held && (held.sig === "" || key(held.files) === held.sig)) return held.made;   // sig is empty while the build runs
    const started = Date.now(), t = performance.now(), entries = ["lab/page.ts", "lab/builder.ts"], me: { files: string[]; sig: string; made: Promise<Scripts> } = { files: [], sig: "", made: undefined as never };
    me.made = Promise.all([bundle(entries[0]!), bundle(entries[1]!), inputsOf(entries)]).then(([page, builder, files]) => { me.files = files; me.sig = key(files); if (Math.floor(signature(files).newest) > started) { if (held === me) held = undefined; } return { page, builder, ms: performance.now() - t }; });
    held = me; me.made.catch(() => { if (held === me) held = undefined; }); return me.made;
  };
}
export type HeightsFrom = "public" | "kept";
/** Where the page is sent first: the map by name, the heights from the public service or kept on this Mac (the same tiles, by this server at /kept). */
export const address = (map: string, heights: HeightsFrom) => `/?facts=maps/${map}&heights=${heights === "kept" ? "kept" : encodeURIComponent(PUBLIC_HEIGHTS)}`;
/** Height tiles kept on this Mac (`--heights kept`): the public service's own tiles, read from a folder as `z/x/y.webp`. A tile not there is fetched
 *  from the public service once and kept (one it has none of as an empty `z/x/y.webp.404`); this server is the only one that asks it. `count`: tiles
 *  served from the folder and fetched since the start. */
export function keptHeights(folder: string) {
  const count = { served: 0, fetched: 0 }, webp = { "content-type": "image/webp", "cache-control": "no-store" };
  return { count, async answer(tile: string) {
    const f = join(folder, tile), none = f + ".404"; if (existsSync(f)) { count.served++; return new Response(Bun.file(f), { headers: webp }); } if (existsSync(none)) { count.served++; return new Response(null, { status: 404 }); }
    let r: Response; try { r = await fetch(`${PUBLIC_HEIGHTS}/${tile}`); } catch (e) { return new Response(`${tile} is not kept and the public height service cannot be reached: ${(e as Error).message}`, { status: 502 }); }
    count.fetched++; mkdirSync(dirname(f), { recursive: true }); if (r.status === 404) { writeFileSync(none, ""); return new Response(null, { status: 404 }); } if (r.status !== 200) return new Response(`the public height service answered ${r.status} for ${tile}`, { status: 502 });
    const b = new Uint8Array(await r.arrayBuffer()); writeFileSync(f + ".part", b); renameSync(f + ".part", f); return new Response(b, { headers: webp });   // whole or not at all
  } };
}

const sum = (...parts: (string | Uint8Array)[]) => { const h = new Bun.CryptoHasher("sha256"); for (const p of parts) h.update(p); return h.digest("hex").slice(0, 16); };
/** Scenery the lab's builders have finished, kept in a folder of this computer for the next page that wants it (./keep.ts asks and hands in). A name is
 *  `<hash of the builder script and the maps' editions>/<hash of what the builder was started with>/<square>[_made|_<piece>_<level>]`, so what is found was made by the very same
 *  code from the very same map. When a server starts, whole builds go, the longest unused first, until `most` bytes are left. */
export function keptScenery(folder: string, most = KEPT_MOST) {
  const builds = existsSync(folder) ? readdirSync(folder).map((b) => { let bytes = 0, used = 0; for (const p of readdirSync(join(folder, b))) { used = Math.max(used, statSync(join(folder, b, p)).mtimeMs); for (const f of readdirSync(join(folder, b, p))) bytes += statSync(join(folder, b, p, f)).size; } return { b, bytes, used }; }).sort((a, b) => b.used - a.used) : [];
  let left = most; for (const { b, bytes } of builds) { left -= bytes; if (left < 0) rmSync(join(folder, b), { recursive: true, force: true }); }
  const named = new Map<string, string>(), count = { served: 0, kept: 0 }; let part = 0;
  return { count,
    /** Under what a builder script's scenery is kept. */
    of(builder: string) { let k = named.get(builder); if (!k) { k = sum(builder, ...Object.values(MAPS).map((m) => join(m, "edition.json")).filter((f) => existsSync(f)).map((f) => readFileSync(f))); named.clear(); named.set(builder, k); } return "/keep/" + k; },
    async answer(path: string, q: Request) {
      if (q.method === "POST" && /^\/keep\/[0-9a-f]{16}$/.test(path)) return new Response(sum(await q.text()));   // the short name of a start
      const m = /^\/keep\/([0-9a-f]{16})\/([0-9a-f]{16})\/(-?\d+_\d+(?:_made|_\d+_\d+_\d)?)$/.exec(path); if (!m) return new Response("none", { status: 404 }); const f = join(folder, m[1]!, m[2]!, m[3]!);
      if (q.method === "PUT") { const b = new Uint8Array(await q.arrayBuffer()), to = `${f}.${process.pid}-${++part}.part`; mkdirSync(dirname(f), { recursive: true }); writeFileSync(to, b); renameSync(to, f); count.kept++; return new Response(null, { status: 204 }); }   // whole or not at all
      if (!existsSync(f)) return new Response(null, { status: 204 }); count.served++; return new Response(Bun.file(f), { headers: { "content-type": "application/octet-stream", "cache-control": "no-store" } });
    } };
}

/** The components that the files of the special places name now, those the library does not have among them. */
const standing = () => { const { places } = JSON.parse(readFileSync(join(WORLD, "places/register.json"), "utf8")) as { places: Register }; return new Set(Object.values(places).flatMap((p) => Object.values(p.sets)).flatMap((f) => { const s = JSON.parse(readFileSync(join(WORLD, "places", f), "utf8")) as Scene; return [...things(s).parts.values()].map((t) => behind(s, { is: t.is! }).is); })); };
/** The vehicle's files, and those of what stands in the special places (../register.ts): this worktree's library built for the first asset that states the role road-vehicle and for every component a place's files name, by the server's own loader (server/room-library.ts)
 *  into a folder of its own, which goes at the end. Several such vehicles: the first by name (the page would take the first of the editions table). */
export async function vehicleLibrary(temp: string) {
  const { read } = await import("@shared/components"), lib = read([ASSETS]), found = [...lib.comps].filter(([, c]) => c.roles.includes("road-vehicle")).map(([id]) => id).sort();
  if (!found.length) return undefined; process.env.SYNERGON_ASSET ??= [found[0]!, ...standing()].join();   // others can be named there; read by server/room-library.ts when it is first imported: only those assets' editions are built
  const { loadRoomLibrary } = await import("../../../server/room-library.ts"), { cardFiles } = await import("../../../generator/component-cards.ts"), library = await loadRoomLibrary(join(temp, "build"));
  return { releases: library.catalog.releases, files: library.files, cards: new Map(cardFiles(library.cards).map(([name, text]) => ["/components/" + name, Buffer.from(text)])) };
}

export async function serveLab({ port = DEFAULT_PORT, host = "127.0.0.1", map = DEFAULT_MAP, heights = "public", kept = KEPT_HEIGHTS, fresh = false }: { port?: number; /** The address it answers on: this computer alone, unless another is given. */ host?: string; map?: string; heights?: HeightsFrom; kept?: string; /** No scenery kept or handed back: every square is made (for timings). */ fresh?: boolean } = {}) {
  const has = (name: string) => Object.hasOwn(MAPS, name) && existsSync(MAPS[name]!), absent = (name: string) => `The lab finds no map "${name}" on this Mac${Object.hasOwn(MAPS, name) ? " at " + MAPS[name] : " (the maps are " + Object.keys(MAPS).join(", ") + ")"}; it lies in the main checkout's work/anywhere-norway (SYNERGON_NORWAY_WORK says another place)`;
  if (!has(map)) throw new Error(absent(map));   // only the map asked for must be there
  const build = scripts(), tiles = keptHeights(kept), scenery = fresh ? undefined : keptScenery(KEPT_SCENERY), js = { "content-type": "text/javascript", "cache-control": "no-store" }, plain = { "cache-control": "no-store" };
  let car!: Promise<Awaited<ReturnType<typeof vehicleLibrary>>>, ready = "waiting";
  const server = Bun.serve({ port, hostname: host, idleTimeout: 120, async fetch(q) {
    const u = new URL(q.url), p = u.pathname;
    if (p === "/page.js" || p === "/builder.js") {
      try { const s = await build(); return new Response(p === "/page.js" ? s.page : scenery ? `globalThis.KEEP = "${scenery.of(s.builder)}";\n${s.builder}` : s.builder, { headers: { ...js, "x-built-ms": s.ms.toFixed(0) } }); }
      catch (e) { const m = ((e as AggregateError).errors?.map((x) => { const p = (x as { position?: { file: string; line: number } }).position; return (p ? `${p.file}:${p.line}: ` : "") + String(x); }).join("\n") ?? (e as Error).message); console.error(m); return new Response(p === "/page.js" ? `const w = document.getElementById("wait"); w.hidden = false; w.style.maxWidth = "90vw"; w.style.whiteSpace = "pre-wrap"; w.textContent = ${JSON.stringify(m)};` : `throw new Error(${JSON.stringify(m)});`, { status: 500, headers: js }); }
    }
    const a = await atlasFile(p); if (a) return a;
    if (p === "/") { if (!u.searchParams.has("facts")) return Response.redirect(u.origin + address(map, heights) + u.search.replace("?", "&"), 302); return new Response(Bun.file(join(WORLD, "page.html")), { headers: { "content-type": "text/html;charset=utf-8", ...plain } }); }
    const named = /^\/(national|nine)$/.exec(p); if (named && !has(named[1]!)) return new Response(absent(named[1]!), { status: 404 }); if (named) return Response.redirect(u.origin + address(named[1]!, u.searchParams.get("heights") === "kept" ? "kept" : u.searchParams.get("heights") === "public" ? "public" : heights), 302);
    const m = /^\/maps\/(\w+)\/(\d+_\d+\.(?:facts|forest)|edition\.json|names\.json|roads\.bin)$/.exec(p); if (m) return has(m[1]!) ? part(join(MAPS[m[1]!]!, m[2]!), q) : new Response(absent(m[1]!), { status: 404 });
    if (/^\/people\/(people\.bin|skin-[fm]\.jpg)$/.test(p)) return part(join(WORLD, p), q);
    const h = /^\/kept\/(\d+\/\d+\/\d+\.webp)$/.exec(p); if (h) return tiles.answer(h[1]!);
    if (scenery && p.startsWith("/keep/")) return scenery.answer(p, q);
    if (p === "/others") return new Response(`<!doctype html><meta charset="utf-8"><title>Vehicles told from outside</title><style>body { margin: 0; } iframe { border: 0; width: 100vw; height: 100vh; display: block; }</style><iframe></iframe><script type="module" src="/others.js"></script>`, { headers: { "content-type": "text/html;charset=utf-8", ...plain } });
    if (p === "/others.js") return new Response(await bundle("lab/others.ts"), { headers: js });   // vehicles told from outside: ./others.ts
    if (p === "/favicon.ico") return new Response(null, { status: 204 });
    if (p === "/api/catalog") { try { const v = await car; return Response.json({ releases: v?.releases ?? [] }, { headers: plain }); } catch (e) { return new Response((e as Error).message, { status: 503 }); } }
    try { const v = await car, bytes = v?.files.get(p) ?? v?.cards.get(p); if (bytes) return new Response(new Uint8Array(bytes), { headers: { "content-type": p.endsWith(".glb") ? "model/gltf-binary" : "application/json", ...plain } }); } catch { /* said above */ }
    return new Response("none", { status: 404 });
  } });
  // the vehicle is built only now that the port is ours; its folder goes with this process however it ends (exit covers an uncaught error too)
  const temp = mkdtempSync(join(tmpdir(), "synergon-lab-")), remove = () => rmSync(temp, { recursive: true, force: true }); process.on("exit", remove);
  car = vehicleLibrary(temp).then((v) => { ready = v ? "ready" : "none"; return v; }, (e: Error) => { ready = "failed"; console.error("The vehicle could not be built: " + e.message); return Promise.reject(e); }); car.catch(() => {});
  return { server, url: `http://${host}:${server.port}`, kept: tiles.count, scenery: scenery?.count, vehicle: () => ready, built: car.then(() => undefined, () => undefined), close() { server.stop(true); remove(); process.off("exit", remove); } };
}

if (import.meta.main) {
  const { opt, has, rest } = flags("bun worlds/norway/lab/serve.ts [--port 4180] [--host <address>] [--map national|nine] [--heights public|kept] [--kept <folder>] [--fresh]\n  the page of this worktree; reload after an edit. Two worktrees side by side: give each its own --port.", { values: ["--port", "--host", "--map", "--heights", "--kept"], switches: ["--fresh"] });
  if (rest.length) throw new Error(`serve.ts takes flags only, not "${rest.join(" ")}"`);
  const heights = (opt("--heights") ?? "public") as HeightsFrom, map = opt("--map") ?? DEFAULT_MAP, kept = opt("--kept") ?? KEPT_HEIGHTS, fresh = has("--fresh"); if (heights !== "public" && heights !== "kept") throw new Error("--heights is public or kept");
  const t0 = performance.now(); let lab; try { lab = await serveLab({ port: Number(opt("--port") ?? DEFAULT_PORT), host: opt("--host"), map, heights, kept, fresh }); } catch (e) { if (opt("--port") || !/EADDRINUSE|in use/i.test(String((e as Error).message))) throw e; lab = await serveLab({ port: 0, host: opt("--host"), map, heights, kept, fresh }); }
  console.log(`Drive lab: ${lab.url}/   (${map} map, ${heights === "kept" ? "height tiles kept in " + kept : "public height service"})`);
  console.log(`  other maps and heights: ${lab.url}/nine   ${lab.url}/national   add ?heights=kept or ?heights=public`);
  lab.built.then(() => console.log(`  vehicle for Drive: ${lab.vehicle()} (${((performance.now() - t0) / 1000).toFixed(1)} s after start)`));
  for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.once(s, () => { lab.close(); process.exit(0); });
}
