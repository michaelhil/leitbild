// The words Synergon declares about its scenes, as the scene's text reads them (packages/components, sceneText): what its
// answers give of each component's settings and values (scene-answers.ts), and what each component is called, the common
// components in the library the answers read and every release in the catalogue under its label. Nothing is written down twice.
import type { SceneWords } from "@shared/components";
import { releaseOf, type RoomCatalog } from "../shared/room.ts";
import { answers, library } from "./scene-answers.ts";

/** Synergon's words for the text of a scene, from its catalogue. */
export function sceneWords(catalog: Pick<RoomCatalog, "releases" | "editions">): SceneWords {
  const said = answers(catalog), comps = library(catalog).comps;
  const releases = new Map(catalog.releases.map((r) => [releaseOf(r.id), r.label] as const));
  return {
    label: (is) => releases.get(is) ?? comps.get(is)?.label,
    ...(said.settings && { settings: said.settings }),
    ...(said.values && { values: said.values }),
  };
}
