// The page: a visitor's (./visit.ts), or, with ?still&at=<east>,<north> on the national grid, one for pictures by script.
import { Drive } from "./drive.ts"; import { Fly, visit, Walk } from "./visit.ts"; import { crew, World } from "./world.ts"; import { settings } from "./settings.ts";
// The released page (release.ts) is told where its files lie and takes nothing of that from its address.
const ask = new URLSearchParams(location.search), told = (window as { PUBLIC?: { facts: string; heights: string; builder: string } }).PUBLIC, files = told ? { ...told, level: settings.heightLevel } : { facts: ask.get("facts") ?? "facts", heights: ask.get("heights") ?? "heights", builder: "builder.js", level: Number(ask.get("level") ?? settings.heightLevel) };
if (told || !ask.has("still")) visit(files, [new Walk(), new Drive(), new Fly()]).catch((e: Error) => { const w = document.getElementById("wait")!; w.hidden = false; w.textContent = e.message; });
else {
  const at = (ask.get("at") ?? "").split(",").map(Number) as [number, number], world = new World(files, crew(files.builder), at, true, Number(ask.get("aside") ?? 0)); document.body.replaceChildren(world.renderer.domElement); addEventListener("resize", () => world.size());
  /** Eye and aim as east, height over the ground, north; done when everything stands. */
  const still = async (eye: [number, number, number], aim: [number, number, number], fov = 48, /** heights in metres above the sea, not above the ground */ abs = false) => { const of = ([e, h, n]: [number, number, number]): [number, number, number] => { const [x, z] = world.country.into(e, n); return [x, abs ? h : world.ground(x, z) + h, z]; }, pose = () => { world.look(of(eye), of(aim), fov); }; await world.settle(pose); pose(); await world.renderer.compileAsync(world.scene, world.camera); world.draw(true); const i = world.renderer.info; return { ...world.country.state, pieces: world.pieces.levels, slowest: Math.round(world.pieces.slowest), plants: world.growth.count, shown: world.growth.shown, triangles: i.render.triangles, calls: i.render.calls, memory: { ...i.memory } }; };
  Object.assign(window, { world, still });
}
