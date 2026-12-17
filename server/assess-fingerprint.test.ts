// The viewing check's fingerprint of its inputs (DESIGN-v6 section 10, item 5): every input the fingerprint covered before
// rooms were made of parts still changes it, read from the scene of parts: the room's size, an asset's place and pose, a
// person's state and place, an opening's offset and width, and the build an asset is drawn with (a library that draws its
// edition with another build).
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Manifest } from "../shared/manifest.ts";
import type { RoomCatalog } from "../shared/room.ts";
import type { AssetPart, OpeningPart, PersonPart, RoomPart, SceneDoc } from "../shared/scene.ts";
import { createViewingCheck } from "./assess.ts";
import { releaseInventory, servedAt } from "./room-installed.ts";
import { loadRoomLibrary } from "./room-library.ts";
import { draftView, newRoom } from "./room-model.ts";
import { written } from "../shared/scene-form.ts";
import { unwritten } from "./test-stored.ts";

const root = mkdtempSync(join(tmpdir(), "synergon-fingerprint-"));
let library: Awaited<ReturnType<typeof loadRoomLibrary>>;
beforeAll(async () => { library = await loadRoomLibrary(join(root, "build")); }, 120_000);
afterAll(() => rmSync(root, { recursive: true, force: true }));

/** A library that draws a current edition with another build of it (the same files with another description). */
function otherBuild(asset: string, change: (m: Manifest) => void) {
  const now = library.catalog.releases.find(r => r.asset === asset)!;
  const inventory = JSON.parse(library.files.get(servedAt(now, "inventory.json"))!.toString()) as { path: string }[];
  const payload = new Map(inventory.map(f => [f.path, Buffer.from(library.files.get(servedAt(now, f.path))!)])), manifest = JSON.parse(payload.get("manifest.json")!.toString());
  change(manifest); payload.set("manifest.json", Buffer.from(JSON.stringify(manifest)));
  const pin = now.asset + "@" + now.version + "#" + releaseInventory(payload).digest;
  library.install(pin, payload);
  const all = library.catalog.releases, catalog: RoomCatalog = { ...library.catalog, releases: [all.find(r => r.id === pin)!, ...all.filter(r => r.id !== pin)] };
  return { pin, catalog };
}

test("the viewing check's fingerprint changes with the room, places, pose, people, openings and the build drawn", () => {
  const check = createViewingCheck();
  // the cases change room documents by hand until those go (plan 2b, step 3)
  const reply = (doc: SceneDoc, catalog = library.catalog) => check(draftView(written(doc), catalog), catalog, { id: "assessment.check", args: { viewer: "operator-a" } });
  const fingerprint = (doc: SceneDoc) => reply(doc).fingerprint;
  const base = unwritten(newRoom("5c1e0a11-0d00-4000-8000-0000000000f1", "Small", library.catalog, "small"));
  // a check that finds something: operator A's screens are checked
  expect(reply(base).findings.length).toBeGreaterThan(0);
  const was = fingerprint(base);
  // the same scene of parts, read again: the same fingerprint
  expect(fingerprint(structuredClone(base))).toBe(was);
  const room = (d: SceneDoc) => d.parts.room as RoomPart, door = (d: SceneDoc) => room(d).parts["wall-0"]!.parts!["door-1"] as OpeningPart;
  const station = (d: SceneDoc) => d.parts["station-a"] as AssetPart, standing = (d: SceneDoc) => d.parts["standing-1"] as PersonPart;
  const changes: Record<string, (d: SceneDoc) => void> = {
    "the room's width": d => { room(d).width += 1; },
    "the room's depth": d => { room(d).depth += 0.5; },
    "an asset's place": d => { (d.parts["display-a"] as AssetPart).at.pos[0] += 0.1; },
    "an asset's turn": d => { (d.parts["display-a"] as AssetPart).at.turn! += 5; },
    "an asset's pose": d => { station(d).pose.J_mon_height = -0.05; },
    "a seated person's state": d => { const p = station(d).parts!["operator-a"]!; p.state = { ...p.state, glasses: !p.state.glasses }; },
    "a standing person's state": d => { const p = standing(d); p.state = { ...p.state, headset: !p.state.headset }; },
    "a standing person's place": d => { standing(d).at!.pos[0] += 0.1; },
    "a door's offset": d => { door(d).at.pos[0] += 0.1; },
    "a door's width": d => { door(d).width += 0.1; },
  };
  const seen = new Map<string, string>([[was, "the scene as made"]]);
  for (const [what, change] of Object.entries(changes)) {
    const d = structuredClone(base);
    change(d);
    const now = fingerprint(d);
    // each change gives a fingerprint of its own: not the scene's as made, nor another change's
    expect([what, seen.get(now)]).toEqual([what, undefined]);
    seen.set(now, what);
  }
  // the same scene, with a library that draws the station's edition with another build: read through the view
  const rig = otherBuild("rig-b", m => { m.title += " (another build)"; });
  expect(draftView(written(base), rig.catalog).byId.get("station-a")!.release).toBe(rig.pin);
  expect(seen.get(reply(base, rig.catalog).fingerprint)).toBeUndefined();
}, 120_000);
