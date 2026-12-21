// The words Synergon declares about its scenes, as the scene's text reads them (packages/components, sceneText): what its
// answers give of each component's settings and values (scene-answers.ts), and what each component is called, the common
// components in the library and every release in the catalogue under its label. Nothing is written down twice.
import { COMMON, read, type SceneWords } from "@shared/components";
import { releaseOf, type RoomCatalog } from "../shared/room.ts";
import { answers } from "./scene-answers.ts";

/** Synergon's words for the text of a scene, from its catalogue. */
export function sceneWords(catalog: Pick<RoomCatalog, "releases" | "editions">): SceneWords {
  const said = answers(catalog), common = read([COMMON]);
  const releases = new Map(catalog.releases.map((r) => [releaseOf(r.id), r.label] as const));
  return {
    label: (is) => common.comps.get(is)?.label ?? releases.get(is),
    ...(said.settings && { settings: said.settings }),
    ...(said.values && { values: said.values }),
  };
}
