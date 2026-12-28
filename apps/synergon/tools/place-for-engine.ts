// Writes a worked place as one file for a program that runs its machines and cannot read this site's files: the scene (what stands where), the ground (the loose
// material, the walls and the hard floor under them), and the values each machine's simulation is run with, exactly as its card carries them (the component's facts,
// what its simulation assumes, and what is measured on its model as it is built now). One file, so that one checksum names everything that decides how the place goes on.
//   bun tools/place-for-engine.ts <place> <folder>     writes <folder>/<place>.json and says its SHA-256
// Run it again whenever the place's files, a machine's facts or its model change; whoever reads the file holds its checksum and so notices.
import { createHash } from "node:crypto"; import { mkdirSync, writeFileSync } from "node:fs"; import { join, resolve } from "node:path";
import { workedPlaces } from "../packages/place/files.ts"; import type { Values } from "../shared/simulation.ts";
import { ours as loader } from "../simulations/wheel-loading/table.ts"; import { ours as truck } from "../simulations/truck-hauling/table.ts";

/** The values of every machine a place can have, by its component. */ const VALUES: Readonly<Record<string, Values>> = { "wheel-loader": loader, "tipper-truck": truck };
const [id, folder] = process.argv.slice(2), place = id === undefined ? undefined : workedPlaces(true)[id];
if (!place || !folder) { console.error("usage: bun tools/place-for-engine.ts <place> <folder>; places: " + Object.keys(workedPlaces(true)).join(", ")); process.exit(2); }
const { scene, ground, hard } = place, values: Record<string, Values> = {};
for (const { is } of Object.values(scene.parts)) if (is !== "loose-ground") { if (!VALUES[is]) throw new Error(`${id}: no simulation is known here for a ${is}`); values[is] = VALUES[is]!; }
const file = {
  about: `${scene.label}, for a program that runs its machines: the scene, its ground with the hard floor, and the values of each machine's simulation as its card carries them.`,
  "written by": "apps/synergon/tools/place-for-engine.ts",
  from: [`worlds/norway/places/${place.entry.sets.base}`, `worlds/norway/places/${place.entry.works.ground}`, `worlds/norway/places/${place.entry.works.heights} (hard)`, ...Object.keys(values).map((is) => `the card of ${is}: simulation.values`)],
  credit: ground.credit, scene, ground: { ...ground, hard }, values,
};
const text = JSON.stringify(file) + "\n", to = join(resolve(folder), `${id}.json`); mkdirSync(resolve(folder), { recursive: true }); writeFileSync(to, text);
console.log(`${to}: ${text.length} bytes, sha256:${createHash("sha256").update(text).digest("hex")}`);
