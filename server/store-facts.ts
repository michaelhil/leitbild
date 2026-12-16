// The data folders (DESIGN-v6 section 9). A release keeps its store in <data>/<STORE>, named for what it holds: scenes in the
// one form of every program (shared/scene-form.ts), read with the library of today. A store whose files change their kind
// gets a new name, and a release that brings it makes it once from the one before (server/convert-store.ts), so that the
// release before finds its own folder as it left it when a failed deploy goes back to it.
//   scene-1: the releases from step 5 to the lock's end, scenes as their room document or in the form, with a lock of builds
//   scene-2: this release, the form alone; made from scene-1 at its first start, and again after a deploy went back to a
//            release before (the one before set aside as scene-2.replaced-<time>). scene-1 is never written by this release, and
//            goes with the converter in the release after.

import { readFileSync } from "node:fs";
import { join } from "node:path";

/** The store of this release, and the one it is made from: literal names, never computed. */
export const STORE = "scene-2", PREVIOUS = "scene-1";
/** scene-2/converted.json: the release that made the store, from scene-1's projects as they were when (their newest change
 *  time), how many files it read, how many lost something and how many it could not read (server/convert-store.ts). */
export interface Converted { release: string; from: number; files: number; lost: number; unread: number }
export function convertedOf(store: string): Converted | undefined {
  try { return JSON.parse(readFileSync(join(store, "converted.json"), "utf8")); } catch { return undefined; }
}
