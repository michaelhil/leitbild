// Writes a worked place as one file for a program that runs its machines and cannot read this site's files (packages/place/for-engine.ts says what is in it).
//   bun tools/place-for-engine.ts <place> <folder>     writes <folder>/<place>.json and says its SHA-256
// Run it again whenever the place's files, a machine's facts or its model change; whoever reads the file holds its checksum and so notices.
import { mkdirSync, writeFileSync } from "node:fs"; import { join, resolve } from "node:path";
import { placeForEngine, placesWorkedIn } from "../packages/place/for-engine.ts";

const [id, folder] = process.argv.slice(2), file = id === undefined ? undefined : placeForEngine(id);
if (!file || !folder) { console.error("usage: bun tools/place-for-engine.ts <place> <folder>; places: " + placesWorkedIn().join(", ")); process.exit(2); }
const to = join(resolve(folder), `${id}.json`); mkdirSync(resolve(folder), { recursive: true }); writeFileSync(to, file.text);
console.log(`${to}: ${file.text.length} bytes, sha256:${file.sha256}`);
