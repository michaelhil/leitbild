// The page: a visitor's (./visit.ts), or, with ?framed, one in another page's frame (./framed.ts), or, with ?still&at=<east>,<north> on the national grid, one for pictures by script.
import { Drive } from "./drive.ts"; import { framed } from "./framed.ts"; import { Fly, visit, Walk } from "./visit.ts"; import { crew, World } from "./world.ts"; import { settings } from "./settings.ts"; import { Operate, Works, type Site } from "./works.ts";
// The released page (release.ts) is told where its files lie and takes nothing of that from its address.
const ask = new URLSearchParams(location.search), told = (window as { PUBLIC?: Omit<Parameters<typeof visit>[0], "level" | "places"> & { quarry: Site } }).PUBLIC, heights = ask.get("heights") ?? "heights", quarry: Site = told?.quarry ?? { heights: "halden-quarry-heights.json", line: `ws://${location.hostname}:${ask.get("port") ?? 4341}/` }, site = { ...quarry, heights: new URL(quarry.heights, location.href).href },
  // in another page's frame, and for a picture, the quarry is scenery
  visited = !ask.has("framed") && (told || !ask.has("still")), works = new Works(visited ? site : { heights: site.heights }, ask.get("place") === Works.id && /^[A-Za-z0-9_-]{1,64}$/.test(ask.get("with") ?? "") ? ask.get("with")! : undefined, ask.get("name") ?? undefined), rest = told ? { ...told, level: settings.heightLevel } : { facts: ask.get("facts") ?? "facts", heights, builder: "builder.js", atlas: { style: "/map/style.json", script: "atlas-map.js", worker: "map-worker.mjs" }, level: Number(ask.get("level") ?? settings.heightLevel) }, files = { ...rest, places: [works.bare] };
/** The visitor's page; an address that names the quarry opens there: on foot, or `as` the loader, the truck or a drone over it. */
async function visitor() {
  const page = await visit(files, [new Walk(), new Drive(), new Fly(), new Operate(works, "loader", "Loader"), new Operate(works, "truck", "Truck")], undefined, works); if (ask.get("place") !== Works.id) return;
  if (ask.get("as") === "above") { const [e, n] = works.spot; await page.go(e, n - 30, "Fly"); (window as unknown as { visiting: { hold(turn: number, tilt: number, high: number): void } }).visiting.hold(0, -.95, 42); return; }
  await page.go(...works.spot, ({ loader: "Loader", truck: "Truck" } as Record<string, string>)[ask.get("as") ?? ""] ?? "Walk");
}
if (told || !ask.has("still")) (ask.has("framed") ? framed(files, works) : visitor()).catch((e: Error) => { const w = document.getElementById("wait")!; w.hidden = false; w.textContent = e.message; });
else {
  const at = (ask.get("at") ?? "").split(",").map(Number) as [number, number], world = new World(files, crew(files.builder), at, true, Number(ask.get("aside") ?? 0), works.over); document.body.replaceChildren(world.renderer.domElement); addEventListener("resize", () => world.size());
  /** Eye and aim as east, height over the ground, north; done when everything stands. */
  const still = async (eye: [number, number, number], aim: [number, number, number], fov = 48, /** heights in metres above the sea, not above the ground */ abs = false) => { const of = ([e, h, n]: [number, number, number]): [number, number, number] => { const [x, z] = world.country.into(e, n); return [x, abs ? h : world.ground(x, z) + h, z]; }, pose = () => { world.look(of(eye), of(aim), fov); }; await world.settle(pose); pose(); await world.renderer.compileAsync(world.scene, world.camera); world.draw(true); const i = world.renderer.info; return { ...world.country.state, pieces: world.pieces.levels, slowest: Math.round(world.pieces.slowest), plants: world.growth.count, shown: world.growth.shown, triangles: i.render.triangles, calls: i.render.calls, memory: { ...i.memory } }; };
  Object.assign(window, { world, still });
}
