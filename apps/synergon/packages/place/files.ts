// What a program is built with of the places that are worked in: their entries (worlds/norway/places/register.json, `works`), scenes and grounds, read when the program is
// bundled or started (`with { type: "macro" }`: what this returns stands in the program in place of the call). So a new place is its entry and its files, and no code names one.
import { readFileSync } from "node:fs"; import { join } from "node:path"; import type { Scene } from "@shared/components"; import type { Entry, Worked } from "../../worlds/norway/register.ts"; import type { PlantFile } from "../../worlds/norway/plant.ts"; import type { Ground, Sheet } from "./ground.ts";
export interface WorkedPlace { entry: Entry & { works: Worked }; scene: Scene; ground: Ground; hard?: Sheet; /** What crushes and carries there, as it is drawn: the exercise knows nothing of it. */ plant?: PlantFile }
const PLACES = join(import.meta.dir, "../../worlds/norway/places"), json = <T>(name: string) => JSON.parse(readFileSync(join(PLACES, name), "utf8")) as T;
/** By the place's id. `hard`: for whoever runs them, with their hard floors; else for whoever draws them, with their plants. */
export function workedPlaces(hard: boolean): Record<string, WorkedPlace> {
  return Object.fromEntries(Object.entries(json<{ places: Record<string, Entry> }>("register.json").places).flatMap(([id, entry]) => entry.works ? [[id, { entry: entry as WorkedPlace["entry"], scene: json<Scene>(entry.sets.base!), ground: json<Ground>(entry.works.ground), ...(hard ? { hard: json<{ hard: Sheet }>(entry.works.heights).hard } : entry.works.plant ? { plant: json<PlantFile>(entry.works.plant) } : {}) }]] : []));
}
