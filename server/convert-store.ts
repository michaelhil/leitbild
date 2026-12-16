// The store of the releases before this one, <data>/scene-1, holds a scene in the form or as its room document (`scene`), and
// with the builds it was made with (`lock`); the store of this release, <data>/scene-2 (server/store-facts.ts), holds the form
// alone and reads nothing else. At the first start it is made once from scene-1: its projects are copied into a stage, beside
// the library of this release opened there; every scene, named version and saved run's scene is read as the release before
// read it, follows the library of today (server/scene-today.ts) and is written as this store writes it; then the stage is
// renamed into place. scene-1 is never written (only its lock is taken, so that the release before has stopped). A file the
// release before could not read either stays as it was, for the store to count; a start stopped half way leaves a stage, which
// the next one removes. scene-2/converted.json says which release made it, from scene-1's projects as they were when (`from`,
// their newest change time) and what it lost. A deploy gone back to a release before writes scene-1 again; a start after that
// (scene-1's projects changed), or the start of another release after a conversion that lost something (the deploy goes back
// on it: tools/deploy.ts storedData), moves scene-2 aside to scene-2.replaced-<time>, never deleting it, and converts afresh.
// This file goes with scene-1, in the release after this one.
import { cpSync, existsSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { RoomCatalog } from "../shared/room.ts";
import { written } from "../shared/scene-form.ts";
import type { SceneDoc } from "../shared/scene.ts";
import { assessmentPin } from "./assessment.ts";
import { lockDataFolder } from "./data-lock.ts";
import { sceneFile, versionFile } from "./project-store.ts";
import { parseRoom } from "./room-model.ts";
import { follow, followDoc } from "./scene-today.ts";
import { convertedOf, PREVIOUS, STORE, type Converted } from "./store-facts.ts";

/** A scene as the release before read it, in the form; the builds it was made with go. */
const formOf = ({ scene, ...rest }: Record<string, any>) => scene === undefined ? rest : { ...rest, ...written(scene) };
const docOf = ({ lock: _lock, ...doc }: SceneDoc & { lock?: unknown }) => doc as SceneDoc;
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]);
/** The newest change time in a folder, its folders' included (a file deleted changes its folder's). */
const newest = (dir: string): number => readdirSync(dir, { withFileTypes: true }).reduce((n, e) => Math.max(n, e.isDirectory() ? newest(join(dir, e.name)) : statSync(join(dir, e.name)).mtimeMs), statSync(dir).mtimeMs);

/** Makes <data>/scene-2 from <data>/scene-1, when there is none yet or when it is to be made again (above); `release`: this
 *  release; `open` opens its library in a folder. `lost`: the files that lost something to the library of today; `unread`:
 *  those left as they were. */
export async function convertStore(data: string, release: string, open: (folder: string) => RoomCatalog | Promise<RoomCatalog>): Promise<Converted | undefined> {
  const from = join(data, PREVIOUS), store = join(data, STORE), at = new Date().toISOString();
  if (!existsSync(join(from, "projects"))) return;
  const was = existsSync(store) && convertedOf(store);
  if (was && was.from === newest(join(from, "projects")) && !(was.lost && was.release !== release)) return;
  const unlock = lockDataFolder(from), done: Converted = { release, from: newest(join(from, "projects")), files: 0, lost: 0, unread: 0 };
  try {
    if (existsSync(store)) { lockDataFolder(store)(); renameSync(store, store + ".replaced-" + at); }
    for (const name of readdirSync(data)) if (name.startsWith(".convert-")) rmSync(join(data, name), { recursive: true, force: true });
    const stage = join(data, ".convert-" + process.pid), catalog = await open(stage);
    cpSync(join(from, "projects"), join(stage, "projects"), { recursive: true });
    for (const file of files(join(stage, "projects"))) {
      const kind = /\/scenes\/[^/]+\.json$/.test(file) ? "scene" : /\/versions\/[^/]+\.json$/.test(file) ? "version" : file.endsWith("/assessment.json") ? "runs" : undefined;
      if (!kind) continue;
      try {
        const raw = JSON.parse(readFileSync(file, "utf8"));
        let lost = 0;
        if (kind === "scene") {
          const record = follow(parseRoom(JSON.stringify(formOf(raw.record))), catalog, at);
          lost = record.history[0]?.cleared?.lost?.length ?? 0;
          writeFileSync(file, sceneFile({ portableId: raw.portableId, sourceRevision: record.doc.version }, record));
        } else if (kind === "version") {
          const { arranged, told } = formOf(raw), read = followDoc(parseRoom(JSON.stringify({ arranged, told, history: [], historyStart: told.version })).doc, catalog);
          lost = read.lost.length;
          writeFileSync(file, versionFile(raw, read.doc));
        } else {
          // a saved run keeps its report; its scene is today's, and its pins say so
          for (const run of raw.runs ?? []) {
            const read = followDoc(docOf(run.inputs.scene), catalog), { digest: _digest, ...rest } = run;
            lost += read.lost.length; run.inputs.scene = read.doc;
            run.report.inputsPin = assessmentPin(run.inputs); run.digest = assessmentPin(rest);
          }
          writeFileSync(file, JSON.stringify(raw));
        }
        done.files++; if (lost) done.lost++;
      } catch { done.unread++; }
    }
    writeFileSync(join(stage, "converted.json"), JSON.stringify(done));
    renameSync(stage, store);
    return done;
  } finally { unlock(); }
}
