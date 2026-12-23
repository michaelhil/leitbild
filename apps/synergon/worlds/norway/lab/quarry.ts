// The landscape page at a shared place (packages/place/serve.ts runs it): one window drives, every other one looks on. ./serve.ts answers it at /quarry.
//   /quarry?name=<who I am>&session=<word>&seat=truck      `seat`: loader (as without it) or truck, taken if it is free; `watch` instead: looks on, `watch=truck`: at the truck, `watch=above`: from the air
import { Link } from "../../../packages/place/link.ts"; import type { GroundFile } from "../../../packages/place/ground.ts"; import { national } from "../../../packages/ground/frame.ts"; import type { Scene } from "@shared/components";
import { settings } from "../settings.ts"; import { Fly, visit, Walk, type Spot } from "../visit.ts"; import type { World } from "../world.ts"; import { Operate, Works } from "../works.ts"; import scene from "../places/halden-quarry.json"; import ground from "../places/halden-quarry-ground.json";

/** Flown like any other flight, but it begins above the works and looks down on them. */
class Drone extends Fly {
  override readonly title = "Drone";
  override begin(world: World, at: Spot) { const turn = 0, back = 30; super.begin(world, { east: at.east - Math.sin(turn) * back, north: at.north - Math.cos(turn) * back, turn }); this.hold(world, turn, -.95, 42); }
}
const ask = new URLSearchParams(location.search), earth = (scene as unknown as Scene).place!, key = sessionStorage.getItem("seat") ?? crypto.randomUUID(); sessionStorage.setItem("seat", key);
const link = new Link(`ws://${location.hostname}:${ask.get("port") ?? 4341}/${scene.id}/${ask.get("session") ?? "one"}`, { key, name: ask.get("name") ?? "Somebody" }), file = ground as unknown as GroundFile, laidOut = { hard: file.hard, outline: file.outline }, works = new Works(link, file), ways = [new Operate(works, "loader", "Loader", true), new Operate(works, "truck", "Truck", true), new Operate(works, ask.get("watch") || "loader", "Look on", false), new Walk(), new Drone()];
await visit({ facts: ask.get("facts") ?? "maps/national", heights: ask.get("heights") ?? "https://tiles.mapterhorn.com", builder: "builder.js", level: settings.heightLevel, places: [{ earth, ...laidOut }] }, ways, works);
document.getElementById("credits")!.append(` ${ground.credit}`); Object.assign(window, { works });
void (window as unknown as { visiting: { go(e: number, n: number, title: string): Promise<void> } }).visiting.go(...national(earth.lon, earth.lat), ask.get("watch") === "above" ? "Drone" : ask.has("watch") ? "Look on" : ask.get("seat") === "truck" ? "Truck" : "Loader");
