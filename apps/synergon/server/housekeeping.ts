// House rules of an installation (owner, 2026-12-02: no old builds on the server, keep it lean). A scene names editions only
// and is read with the library of today (server/scene-today.ts): no stored scene, named version, saved run or package needs a
// build of another release. So at every start, once, when the library has installed what this release ships, every other
// build goes, with its releases (archive.discard), and so does what a stopped start of the store left half made. No stored
// scene is written: a scene the library takes something from says so when it is opened, and is written so at its next change.
import { join, sep } from "node:path";
import type { RoomCatalog } from "../shared/room.ts";

/** What the start did: the builds it deleted, and why it ended early, if it did (a full disk, another fault); the next start
 *  tries again. */
export interface House { deleted: number; stopped?: "disk" | "error" }

export function keepHouse(dataDir: string, catalog: RoomCatalog, log = (what: object) => console.log(JSON.stringify(what))): House {
  const archive = catalog.archive, house: House = { deleted: 0 };
  // the archive of another data folder (a test, a tool): its builds are that folder's own
  if (!archive || !archive.folder.startsWith(dataDir + sep)) return house;
  try {
    for (const digest of archive.old()) { archive.discard(digest); house.deleted++; }
  } catch (e) {
    house.stopped = (e as { code?: string }).code === "ENOSPC" ? "disk" : "error";
    if (house.stopped === "error") console.error("housekeeping:", e);
  }
  if (house.deleted || house.stopped) log({ house });
  return house;
}

/** Sessions nobody had open and nothing changed for LIMITS.sessionUnusedDays are deleted (owner, 21 December 2026), at the
 *  start and once a day; a scene never is (server/scene-store.ts sweep). */
export function sweepSessions(store: { sweep(now?: number): number }, now = Date.now()): number {
  try { return store.sweep(now); }
  catch (e) { console.error("housekeeping:", e); return 0; }
}
