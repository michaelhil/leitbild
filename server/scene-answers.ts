// What Synergon answers when a scene is checked (shared/components/src/scene.ts, faults) and brought to today (today.ts): the
// shared package's answers (answers.ts) of one library, read by the package's one reader (reader.ts, read): the common
// components (room, wall, person …) and every release this installation has, each a component of its own under its release
// id ("desk", "desk@2"), as it was frozen. Synergon's plugin adds a lamp and what its screens show to every release with a
// model, owns a scene's light, and says what is wrong with a thing's settings taken together (shared/scene-rules.ts, whole).
import { copyFileSync, cpSync } from "node:fs";
import { dirname, join } from "node:path";
import { answers as packageAnswers, COMMON, read, type Answers, type Plugin, type Release } from "../shared/components/src/index.ts";
import { whole } from "../shared/scene-rules.ts";
import { releaseOf, type RoomCatalog, type RoomEditions } from "../shared/room.ts";
import { SOURCES } from "../shared/scene-reader.ts";
import { catalogBuilds } from "../shared/scene-view.ts";

/** The words Synergon adds to every component with a model: its lamp and what its screens show. */
const ADDED = { light: { holds: "table" }, shows: { holds: "table", by: "view" } } as const;

/** Puts the components without a model (room, wall, person …) and the units they are read in beside a bundled server, in
 *  `server`, its folder: a bundle reads them from its own folder (shared/components/src/reader.ts, COMMON), and every scene is
 *  read with them (scene-today.ts). */
export function placeCommon(server: string): void {
  cpSync(COMMON, join(server, "common"), { recursive: true });
  copyFileSync(join(dirname(COMMON), "units.toml"), join(server, "units.toml"));
}

/** The release of each release id a catalogue has a build of: the one of the build the reader draws it with (its first). */
function frozen({ releases, editions }: Pick<RoomCatalog, "releases" | "editions">): Release[] {
  const builds = catalogBuilds(releases);
  return [...new Set(releases.map((r) => releaseOf(r.id)))].flatMap((id) => { const b = builds(id), r = b === undefined ? undefined : editions.of(b); return r ? [r] : []; });
}

/** The answers of a catalogue, kept while its releases are the same (a test may install more). */
const kept = new WeakMap<RoomEditions, { key: string; answers: Answers }>();
/** What the library answers: every release as this installation has it, and every thing Synergon draws. A library the package
 *  finds an error in (a release it does not read, a word two say) is no library to check scenes with: it throws, so that no
 *  scene loses a thing to a library read wrong. */
export function answers(catalog: Pick<RoomCatalog, "releases" | "editions">): Answers {
  const releases = frozen(catalog), key = releases.map((r) => r.digest).join(), was = kept.get(catalog.editions);
  if (was?.key === key) return was.answers;
  const library = read([COMMON], releases), modelled = new Set(releases.map((r) => r.id));
  const synergon: Plugin = { id: "synergon", words: (is) => modelled.has(is) ? ADDED : undefined, conditions: { light: { holds: "table" } }, whole };
  const said = packageAnswers(library, [synergon]), errors = [...library.findings, ...said.findings].filter((f) => f.level === "error");
  if (errors.length) throw new Error("The component library cannot be read: " + errors.map((f) => f.where + ": " + f.text).join("; "));
  // what a screen shows of another scene or a page is a view of that program or page, which no library here knows: any is taken
  const out: Answers = { ...said, views: (is) => SOURCES.has(is) ? undefined : said.views?.(is) };
  kept.set(catalog.editions, { key, answers: out });
  return out;
}
