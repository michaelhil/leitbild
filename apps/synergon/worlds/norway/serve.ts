// The page on this computer, from files on this computer: bun worlds/norway/serve.ts <folder of *.facts> <folder of z/x/y.webp> [port]
import { existsSync } from "node:fs"; import { dirname, join } from "node:path"; import { workerFile } from "@shared/map/files";
const ROOT = join(import.meta.dir, "../..");
/** One entry of this folder as a script for the browser. */
export async function bundle(entry: string) { const built = await Bun.build({ entrypoints: [join(import.meta.dir, entry)], target: "browser", format: "esm", plugins: [{ name: "three", setup(b) { b.onResolve({ filter: /^three(\/|$)/ }, (a) => ({ path: Bun.resolveSync(a.path, a.importer.includes("node_modules") ? dirname(a.importer) : ROOT + "/viewer") })); } }] }); if (!built.success) throw new Error(built.logs.join("\n")); return built.outputs[0]!.text(); }
/** A part of a file where a part is asked for. */
export function part(path: string, q: Request) { if (!existsSync(path)) return new Response("none", { status: 404 }); const f = Bun.file(path), m = /^bytes=(\d+)-(\d+)$/.exec(q.headers.get("range") ?? ""); if (!m) return new Response(f); const from = Number(m[1]), to = Math.min(f.size, Number(m[2]) + 1); return new Response(f.slice(from, to), { status: 206, headers: { "content-range": `bytes ${from}-${to - 1}/${f.size}` } }); }
/** The files of the special places (./standing.ts); the quarry's hard floor (./works.ts); and the files of the map to pick a spot on: its script, its worker, and Leitbild's style, tiles and fonts, handed on from where the released page reads them. */
export async function atlasFile(path: string) {
  const js = { headers: { "content-type": "text/javascript", "cache-control": "no-store" } }; if (path === "/atlas-map.js") return new Response(await bundle("atlas-map.ts"), js); if (path === "/map-worker.mjs") return new Response(Bun.file(workerFile), js);
  if (/^\/places\/[a-z0-9-]+\.json$/.test(path)) return part(join(import.meta.dir, path), new Request("http://localhost/"));
  if (path === "/halden-quarry-heights.json") return new Response(Bun.file(join(import.meta.dir, "places", path)));
  if (!path.startsWith("/map/")) return undefined; const a = await fetch(new URL(path, ((await Bun.file(join(import.meta.dir, "public.json")).json()) as { map: string }).map)); return new Response(a.status === 204 ? null : a.body, { status: a.status, headers: { "content-type": a.headers.get("content-type") ?? "" } });
}
export async function serve(facts: string, heights: string, port = 0) {
  const scripts: Record<string, string> = { "/page.js": await bundle("page.ts"), "/builder.js": await bundle("builder.ts") };
  return Bun.serve({ port, hostname: "127.0.0.1", async fetch(q) { const p = new URL(q.url).pathname, s = scripts[p], a = await atlasFile(p); if (a) return a; if (s) return new Response(s, { headers: { "content-type": "text/javascript" } }); if (/^\/people\/(people\.bin|skin-[fm]\.jpg)$/.test(p)) return part(join(import.meta.dir, p), q); if (/^\/facts\/\d+_\d+\.(facts|forest)$/.test(p)) return part(facts + p.slice(6), q); if (/^\/facts\/(edition\.json|names\.json|roads\.bin)$/.test(p)) return part(facts + p.slice(6), q); if (/^\/heights\/\d+\/\d+\/\d+\.webp$/.test(p)) return part(heights + p.slice(8), q); return p === "/" ? new Response(Bun.file(join(import.meta.dir, "page.html"))) : new Response("none", { status: 404 }); } });
}
if (import.meta.main) { const [facts, heights, port] = process.argv.slice(2); if (!facts || !heights) throw new Error("usage: bun worlds/norway/serve.ts <facts> <heights> [port]"); console.log(`http://127.0.0.1:${(await serve(facts, heights, Number(port ?? 0))).port}/`); }
