// For tests only: the release store of a catalogue a test makes by hand (RoomRelease records with no library behind them).
// Each build gets one release of its edition, frozen as the package freezes one (shared/components/src/release.ts): its
// type offers its frames (D_floor and every member of the build, at the origin) and its ports, and its joints as the build's lifted
// view states them (generator/lift.ts: a frame with its joint, a property with its neutral and limits). The product never
// imports this file; a test that needs the real releases loads the library (server/room-library.ts loadRoomLibrary).
import { createHash } from "node:crypto";
import { canonical, FORMAT, releaseDigest, type Release } from "../shared/components/src/index.ts";
import { releaseId, releaseOf, type RoomCatalog, type RoomEditions, type RoomRelease } from "../shared/room.ts";

const releaseOfBuild = (r: RoomRelease) => releaseOf(r.id) || releaseId(r.asset, r.version);
const sha = (s: string) => createHash("sha256").update(s).digest("hex"), BALL = ["roll", "pitch", "yaw"] as const;
/** The release a test gives a hand-made build: its release id, its build pin, and its frames and ports. */
export function testRelease(r: RoomRelease): Release {
  const at = { parent: "origin", pos: [0, 0, 0], rot: [0, 0, 0, 1] }, frames: Record<string, typeof at & { joint?: object }> = { D_floor: at };
  for (const m of r.members) frames[m.id] = at;
  for (const p of r.ports ?? []) frames[p.id] = at;
  const props: Record<string, { decl: { allowed: [number, number]; unit: string }; stmts: string[] }> = {};
  const limits: Release["limits"] = {}, units: Release["units"] = {};
  for (const j of r.joints) {
    const ball = j.type === "ball", names = ball ? BALL.map(b => j.id + "." + b) : [j.id], neutral = [j.neutral].flat(), unit = j.type === "prismatic" ? "m" : "rad";
    frames[j.id] = { ...at, joint: { type: j.type, ...(j.axis && { axis: j.axis }), use: j.control ? "control" : "adjustment", locked: !!j.locked, ...(j.assumed && { assumed: true }), position: ball ? names : j.id } };
    names.forEach((n, i) => {
      const allowed: [number, number] = ball ? [neutral[i]! + j.lower, neutral[i]! + j.upper] : [j.lower, j.upper];
      props[n] = { decl: { allowed, unit }, stmts: [JSON.stringify({ class: "assumed", evidence: "a test's hand-made build", unit, value: neutral[i] })] };
      limits[n] = { allowed }; units[n] = unit;
    });
  }
  const ports = Object.fromEntries((r.ports ?? []).map(p => [p.id, { kind: p.class, dir: p.dir, count: p.count, frame: p.id, values: {}, carried: [] }]));
  const type = { id: r.asset, roles: [], props, more: { frames, ports } }, none = (ids: string[]) => Object.fromEntries(ids.map(id => [id, [] as string[]]));
  const record = { format: FORMAT, id: releaseOfBuild(r), type: r.asset, component: { types: [type] }, lock: { [r.asset]: sha(canonical(type)) }, files: {}, build: r.id,
    names: { type: none([r.asset]), property: none(Object.keys(props)), frame: none(Object.keys(frames)), port: none(Object.keys(ports)) }, limits, units };
  return { ...record, digest: releaseDigest(record) } as Release;
}
/** The releases of a hand-made catalogue's builds, read from its list each time (a test may install more). */
export function testEditions(catalog: Pick<RoomCatalog, "releases">): RoomEditions {
  return {
    of: build => catalog.releases.map(testRelease).find(r => r.build === build),
    current: id => { const b = catalog.releases.find(r => releaseOfBuild(r) === id); return b && testRelease(b); },
  };
}
/** A hand-made catalogue with its builds' releases. */
export function withReleases<C extends RoomCatalog>(catalog: C): C {
  const out = { ...catalog };
  out.editions = testEditions(out);
  return out;
}
/** An installation's editions with a test release for each build of its catalogue that has none: a build a test installs
 *  by hand (a changed copy, say) stands for one an installation's library would bring with its release. */
export function withTestReleases(base: RoomEditions, catalog: Pick<RoomCatalog, "releases">): RoomEditions {
  const extra = testEditions(catalog);
  return { of: build => base.of(build) ?? extra.of(build), current: edition => base.current(edition) ?? extra.current(edition) };
}
