// Releases of the editions (component library step 4). Every build of an edition is frozen as a release of the shared
// package (shared/components/src/release.ts): what the asset's component.toml and the build's lifted view say, a lock of every
// type it reaches, the GLB's checksum, the release format, and the build's own pin (<asset>@<version>#<build digest>) as its
// second key (`build`). A scene names editions only and is read with the library of today (server/scene-today.ts).
// The releases lie in <archive>/releases/<digest>.json, inside the folder the housekeeping never reads for names; a release
// goes with its build (the archive's discard).
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { canonical, open, type Release } from "../shared/components/src/index.ts";
import type { RoomEditions } from "../shared/room.ts";

/** The folder of the releases beside an installation's builds. */
export const releasesFolder = (archive: string) => join(archive, "releases");
const FILE = /^[0-9a-f]{64}\.json$/;

/** The release store of an installation: the releases it ships written first (each verified, a file of one that was changed
 *  written again whole), then every stored release read and verified; one that cannot be read or does not verify is left out
 *  and counted, never stops the server. What a write left half done (a temporary file) is removed. */
export function openEditions(folder: string, shipped: Release[]) {
  mkdirSync(folder, { recursive: true });
  for (const name of readdirSync(folder)) if (!FILE.test(name)) rmSync(join(folder, name), { recursive: true, force: true });
  for (const r of shipped) {
    const ok = open(r, { id: r.id, digest: r.digest });
    if ("problem" in ok) throw new Error("A shipped release does not verify: " + ok.problem);
    const file = join(folder, r.digest + ".json"), text = canonical(r);
    if (existsSync(file) && readFileSync(file, "utf8") === text) continue;
    const tmp = join(folder, "." + r.digest + "." + process.pid + ".tmp");
    try { writeFileSync(tmp, text); renameSync(tmp, file); } finally { rmSync(tmp, { force: true }); }
  }
  const byDigest = new Map<string, Release>(), told = new Set<string>();
  let skipped = 0;
  // every record not yet read, read and verified; one that cannot be is counted (and logged once). At the start, and again
  // at each round's look at the records (releases()), so that a record repaired while the server runs is read then, and the
  // round no longer reports it unread (REVIEW-D-2 m-g)
  const read = () => {
    skipped = 0;
    for (const name of readdirSync(folder)) {
      const digest = name.slice(0, 64);
      if (!FILE.test(name) || byDigest.has(digest)) continue;
      try {
        const raw = JSON.parse(readFileSync(join(folder, name), "utf8")), ok = open(raw, { id: typeof raw?.id === "string" ? raw.id : "?", digest });
        if ("problem" in ok) throw new Error(ok.problem);
        byDigest.set(digest, ok.release);
      } catch (e) {
        skipped++;
        if (!told.has(digest)) { told.add(digest); console.error(JSON.stringify({ skipped: "releases", what: digest, why: String(e instanceof Error ? e.message : e).slice(0, 300) })); }
      }
    }
  };
  read();
  const ships = new Set(shipped.map(r => r.digest)), editions = editionsOver(byDigest, shipped);
  const buildDigest = (build: string) => build.slice(build.lastIndexOf("#") + 1);
  return {
    editions,
    /** Deletes the releases of a build that goes (never a shipped one). */
    drop(build: string) {
      for (const [digest, r] of byDigest) if (r.build === build && !ships.has(digest)) { byDigest.delete(digest); rmSync(join(folder, digest + ".json"), { force: true }); }
    },
    health: () => ({ releases: byDigest.size, skipped }),
    /** Every release record that could be read, by digest: the digest of its build, whether that build is in the catalogue
     *  or not (REVIEW-D B2). And how many records could not be read. */
    releases: () => (read(), { named: new Map([...byDigest.values()].flatMap(r => r.build ? [[r.digest, buildDigest(r.build)] as const] : [])), skipped }),
  };
}

/** The editions over a set of stored releases and the ones this installation ships. */
function editionsOver(byDigest: ReadonlyMap<string, Release>, shipped: Release[]): RoomEditions {
  const ships = new Set(shipped.map(r => r.digest)), current = new Map(shipped.map(r => [r.id, r]));
  const editions: RoomEditions = {
    of(build) {
      const of = [...byDigest.values()].filter(r => r.build === build);
      return of.find(r => ships.has(r.digest)) ?? of.sort((a, b) => a.digest < b.digest ? -1 : 1)[0];
    },
    current(edition) {
      const now = current.get(edition);
      if (now) return now;
      // an edition renamed: the shipped release of the same version whose type names the old asset as an earlier name
      const at = edition.lastIndexOf("@"), asset = edition.slice(0, at), version = edition.slice(at + 1);
      const named = shipped.filter(r => r.id.endsWith("@" + version) && (r.names.type[r.type] ?? []).includes(asset));
      return named.length === 1 ? named[0] : undefined;
    },
  };
  return editions;
}
/** The editions of an installation with no release store of its own (a catalogue made of installed packages): none. */
export const memoryEditions = (): RoomEditions => editionsOver(new Map(), []);

