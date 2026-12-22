// bun worlds/norway/check-page.ts [--dist <folder>] [--fresh] [--shots <folder>]   The page of the whole country as a visitor opens it, in headless, muted
// Chrome, without the internet: from dist/ when it holds the page (or from --dist), else (or with --fresh) built alone into a temporary folder.
// 1. Without its map (a release holds none): it opens, credits its sources, has its builder beside it and says in plain words that the map is not there.
// 2. With the small edition of ./fixtures in the map's place (bake/small.ts) and a road vehicle: the place is built and drawn, W held drives the vehicle,
//    walks and flies, each with its bar and the credits in sight, C looks from elsewhere, and after a lost and restored graphics context the picture is the same. Of a release all but the map and the heights is the release's own, as a visitor gets it:
//    its files, and its server for the vehicle (a page released by itself must fit those: tools/deploy.ts --page). Built alone: this worktree's vehicle.
// Fails on any of these, on an error in the page's console and on a request that does not answer. Reports, and does not fail on, the times.
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { join, resolve } from "node:path";
import { madeTile } from "../../packages/ground/made-tiles.ts"; import { Browser, type Page } from "../../tools/render.ts"; import { vehicleLibrary } from "./lab/serve.ts"; import { buildNorway, PAGE, PUBLIC } from "./release.ts"; import { part } from "./serve.ts";

const ROOT = join(import.meta.dir, "../.."), SMALL = join(import.meta.dir, "fixtures"), args = process.argv.slice(2), opt = (n: string) => args.includes(n) ? args[args.indexOf(n) + 1] : undefined, shots = opt("--shots");
/** From a standstill, W held has to bring the vehicle this far, m, within this long, s: on this Mac it takes a few seconds. */
const FAR = 15, WITHIN = 30;
/** The credits as a visitor sees them: in sight, not covered, and what they say. */
const CREDITS = `(() => { const c = document.getElementById("credits"); if (!c) return null; const r = c.getBoundingClientRect(), top = document.elementFromPoint(r.left + 8, r.top + r.height / 2); return { shown: !!c.offsetWidth && getComputedStyle(c).visibility !== "hidden" && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, covered: !c.contains(top), text: c.textContent }; })()`;
/** A clock that can be stopped: from then on every picture has the same time, so that the visit stands still, while the squares still come. */
const CLOCK = `{ const raf = window.requestAnimationFrame.bind(window); let last = 0; window.requestAnimationFrame = (f) => raf((now) => f(window.stopped ? last : last = now)); }`;
const CANVAS = `document.querySelector("#picture canvas")`;
const LOSE = `(async () => { const c = ${CANVAS}, x = c.getContext("webgl2").getExtension("WEBGL_lose_context"), once = (n) => new Promise((r) => c.addEventListener(n, r, { once: true })), lost = once("webglcontextlost"), back = once("webglcontextrestored"); x.loseContext(); await lost; await new Promise((r) => setTimeout(r, 300)); x.restoreContext(); await back; })()`;
/** The share of pixels that differ between two pictures (PNG, base64), and how many colours the first has. */
const DIFFER = (a: string, b: string) => `(async () => { const read = async (s) => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); const c = Object.assign(document.createElement("canvas"), { width: i.width, height: i.height }), g = c.getContext("2d"); g.drawImage(i, 0, 0); return new Uint32Array(g.getImageData(0, 0, i.width, i.height).data.buffer); }, u = await read(${JSON.stringify(a)}), v = await read(${JSON.stringify(b)}); let n = 0; for (let k = 0; k < u.length; k++) if (u[k] !== v[k]) n++; return { share: n / u.length, colours: new Set(u).size }; })()`;

const temp = mkdtempSync(join(tmpdir(), "synergon-norway-")), given = resolve(opt("--dist") ?? join(ROOT, "dist")), alone = args.includes("--fresh") || !existsSync(join(given, PAGE)), dir = alone ? temp : given, wrong: string[] = [], said: string[] = [];
if (alone) await buildNorway(dir);
/** A release's own server; a page built alone has none, and its vehicle comes from this worktree's library (dist.ts is loaded only here: it loads the library with every edition). */
const api = alone ? undefined : await (await import("../../tools/dist.ts")).startBuiltServer(dir), car = alone ? await vehicleLibrary(temp) : undefined, middle = (await Bun.file(join(SMALL, "edition.json")).json() as { middle: [number, number] }).middle;
const asked: { path: string; status: number }[] = [], none = (status = 404) => new Response(null, { status }), sea = madeTile(0, 0, 0, () => 0);
/** The page as the release holds it, told that its heights lie here. */
const html = (await Bun.file(join(dir, PAGE, "index.html")).text()).split(JSON.stringify(PUBLIC.heights)); if (html.length !== 2) throw new Error("the page is not told once where its heights lie");
/** A height tile: one we keep; round them the sea; of the finer ones none (204: a 404 would stand in the console), so that the page goes to the coarser. */
const tile = (p: string, q: Request) => existsSync(join(SMALL, p)) ? part(join(SMALL, p), q) : Number(p.split("/")[2]) > 12 ? none(204) : new Response(sea as BodyInit);
const serve = (map: boolean) => Bun.serve({ port: 0, hostname: "127.0.0.1", async fetch(q) {
  const p = new URL(q.url).pathname, made = car?.files.get(p) ?? car?.cards.get(p), name = p.startsWith(PUBLIC.facts + "/") ? p.slice(PUBLIC.facts.length + 1) : "";
  const answer = p === `/${PAGE}/` ? new Response(html.join(`"/heights"`), { headers: { "content-type": "text/html;charset=utf-8" } }) : p.startsWith(`/${PAGE}/`) ? part(join(dir, p), q) : p === "/favicon.ico" ? none(204) : !map ? none() : name ? part(join(SMALL, name), q) : p.startsWith("/heights/") ? tile(p, q) : api ? p.startsWith("/api/") ? await fetch(api.origin + p).then(async (r) => new Response(await r.arrayBuffer(), { status: r.status })) : part(join(dir, p), q) : p === "/api/catalog" ? Response.json({ releases: car?.releases ?? [] }) : made ? new Response(new Uint8Array(made)) : none();
  if (map) asked.push({ path: p, status: answer.status }); return answer;
} }), bare = serve(false), whole = serve(true);
const browser = await Browser.launch(), open = async (from: typeof whole) => { const p = await browser.page("about:blank"); await p.viewport(1600, 900); await p.call("Page.addScriptToEvaluateOnNewDocument", { source: CLOCK }); await p.call("Page.navigate", { url: `http://127.0.0.1:${from.port}/${PAGE}/` }); return p; };
const step = async (what: string, run: () => Promise<void>) => { try { await run(); } catch (e) { wrong.push(`${what}: ${(e as Error).message}`); } }, quiet = (p: Page, what: string) => { for (const e of p.errors) if (!e.startsWith("warning: ")) wrong.push(`${what}: console: ${e.slice(0, 300)}`); };
try {
  await step("without its map", async () => {
    const p = await open(bare); await p.waitFor(`/could not be loaded/.test(document.getElementById("wait")?.textContent ?? "")`, "the page without its map", 30_000);
    const c = await p.evaluate(CREDITS) as { shown: boolean; covered: boolean; text: string } | null; if (!c?.shown || c.covered) wrong.push("the credits line is not in sight");
    for (const w of ["OpenStreetMap contributors", "ODbL", "Kartverket", "CC BY 4.0", "Mapterhorn", "NIBIO", "Statens vegvesen", "NLOD"]) if (!c?.text.includes(w)) wrong.push(`the credits do not say "${w}"`);
    if (await p.evaluate("fetch(window.PUBLIC.builder).then((r) => r.status)") !== 200) wrong.push("the builder is not beside the page"); said.push("opens, credits its sources and says when its map is not there"); await p.close();
  });
  await step("with a map", async () => {
    const p = await open(whole), key = (type: string, code: string) => p.call("Input.dispatchKeyEvent", { type, code, key: code === "Space" ? " " : code.slice(3).toLowerCase() }), at = () => p.evaluate("[visiting.at.east, visiting.at.north]") as Promise<[number, number]>;
    const word = `(document.getElementById("wait").hidden ? "" : document.getElementById("wait").textContent)`, shot = async (name: string) => { const { data } = await p.call("Page.captureScreenshot", { format: "png" }); if (shots) { mkdirSync(shots, { recursive: true }); writeFileSync(join(shots, name + ".png"), Buffer.from(data, "base64")); } return data as string; };
    await p.waitFor("window.visiting", "the page with a map", 30_000); const t0 = Date.now(); await p.evaluate(`void visiting.go(${middle}, "Drive")`);
    await p.waitFor(`visiting.live || (!document.getElementById("start").hidden && ${word})`, "the first picture", 120_000); if (!await p.evaluate("visiting.live")) throw new Error(`the place did not open: "${await p.evaluate(word)}"`); const opened = (Date.now() - t0) / 1000;
    const from = await at(); await key("rawKeyDown", "KeyW"); const t1 = Date.now(); let metres = 0; while (metres < FAR && Date.now() - t1 < WITHIN * 1000) { await Bun.sleep(100); const to = await at(); metres = Math.hypot(to[0] - from[0], to[1] - from[1]); } const held = ((Date.now() - t1) / 1000).toFixed(1); await key("keyUp", "KeyW"); await shot("driving"); if (metres < FAR) wrong.push(`W held for ${held} s from a standstill brought the vehicle ${metres.toFixed(1)} m; ${FAR} are wanted`);
    const bar = async (way: string) => { const words = await p.evaluate(`document.querySelector(".dr-hud")?.innerText ?? ""`) as string, c = await p.evaluate(CREDITS) as { shown: boolean; covered: boolean } | null; if (!["Walk", "Drive", "Fly", "Another place"].every((w) => words.includes(w))) wrong.push(`${way}: the bar says only "${words.replace(/\s+/g, " ")}"`); if (!c?.shown || c.covered) wrong.push(`${way}: the credits line is not in sight`); }; await bar("Drive");
    const seen = `document.querySelector(".dr-eye")?.title`, was = await p.evaluate(seen); await key("rawKeyDown", "KeyC"); await key("keyUp", "KeyC"); if (!was || await p.evaluate(seen) === was) wrong.push("C does not look from elsewhere"); await key("rawKeyDown", "KeyC"); await key("keyUp", "KeyC");
    for (const way of ["Walk", "Fly", "Drive"]) { await p.evaluate(`void visiting.go(...[visiting.at.east, visiting.at.north], "${way}")`); await p.waitFor(`visiting.live && visiting.way === "${way}"`, way, 60_000); await bar(way); if (way === "Drive") break; const a = await at(); await key("rawKeyDown", "KeyW"); await Bun.sleep(1500); await key("keyUp", "KeyW"); const b = await at(), far = Math.hypot(b[0] - a[0], b[1] - a[1]); if (far < 1) wrong.push(`${way}: W held for 1.5 s went ${far.toFixed(1)} m`); }
    await p.evaluate("window.stopped = true"); const still = async (name: string) => { await p.waitFor("visiting.world.country.settled", `the squares round the vehicle (${name})`, 120_000); await Bun.sleep(1500); return shot(name); };
    const before = await still("before"), w = await p.evaluate("(({ squares }, { triangles }) => ({ squares: squares.length, triangles }))(visiting.world.country.state, visiting.world.renderer.info.render)") as { squares: number; triangles: number };
    await p.evaluate(LOSE); const { share, colours } = await p.evaluate(DIFFER(before, await still("after"))) as { share: number; colours: number };
    if (w.triangles < 100_000 || colours < 10_000) wrong.push(`the picture is nearly empty: ${w.triangles} triangles, ${colours} colours`); if (share) wrong.push(`after a lost and restored graphics context ${(share * 100).toFixed(2)} % of the picture differs`);
    quiet(p, "with a map"); for (const r of asked) if (r.status >= 400) wrong.push(`${r.path} answered HTTP ${r.status}`);
    said.push(`with the small map the first picture after ${opened.toFixed(1)} s, ${w.squares} squares, ${(w.triangles / 1e6).toFixed(1)} million triangles; W held from a standstill drove ${metres.toFixed(0)} m in ${held} s; walks and flies by the same bar; the same picture after a lost and restored graphics context${share ? " (NOT SO)" : ""}`); await p.close();
  });
} finally {
  // the check's verdict does not hang on how Chrome ends (a group kill was refused once, EPERM, after a full run)
  await browser.close().catch((e: Error) => console.warn(`note: closing Chrome: ${e.message}`)); whole.stop(true); bare.stop(true); await api?.stop(); rmSync(temp, { recursive: true, force: true });
}
if (wrong.length) { console.error(`norway page: ${wrong.length} problem(s)\n  ${wrong.join("\n  ")}`); console.log(said.join("; ")); process.exit(1); }
console.log(`norway page ${alone ? "(built alone)" : `(from ${given})`}: ${said.join("; ")}`);
