// The scenes of the release: under their own ids, written again only when they changed, played in sessions and changed by nobody.
import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { body, COMMON, read } from "@shared/components";
import { editions } from "./room-library.ts";
import { NO_EDITIONS, type RoomCatalog, type RoomRelease } from "../shared/room.ts";
import { createRoomApi } from "./room-api.ts";
import { openScene, validatePeople } from "./room-model.ts";
import { HEADERS } from "./scene-requests.ts";
import { SceneStore } from "./scene-store.ts";
import { STANDING, standingScenes } from "../scenes/standing.ts";
import { testEditions } from "./test-editions.ts";

const thing = (asset: string, more: Partial<RoomRelease> = {}): RoomRelease => ({
  id: asset + "@1#aaa", label: asset, asset, version: "1", digest: "aaa", modelUrl: "/a", manifestUrl: "/b", anchor: [0, 0, 0], kind: "equipment",
  roles: ["equipment"], seat: false, people: false, members: [], joints: [], footprint: { min: [-.5, -.5], max: [.5, .5] }, ...more,
});
const releases = [thing("lead-plant-reactor-building", { kind: "building", roles: ["building"], footprint: { min: [-14, -20], max: [22, 20] }, inside: { min: [-7, -13, -13], max: [15, 13, 15] },
  storeys: [-12.8, -8.5, -4.2, 0, 4.7, 9.4].map((z, i) => ({ n: i + 1, id: "D_storey_" + (i + 1), label: "Floor " + (i + 1), z })) }),
  ...["lead-pool-vessel", "spiral-tube-steam-generator", "lead-coolant-pump", "vessel-air-cooling", "outline-lead-reactor-pipes", "lead-relief-system", "outline-cabinet-row"].map((a) => thing(a))];
const library = (of: RoomRelease[]) => { const c: RoomCatalog = { editions: NO_EDITIONS, releases: of, point: () => [0, 0, 0], eye: () => [0, 0, 1.6] }; c.editions = testEditions(c); return c; };
const catalog = library(releases), [standing] = standingScenes(catalog), dirs: string[] = [];
const folder = () => { const d = mkdtempSync(join(tmpdir(), "synergon-standing-")); dirs.push(d); return d; };
afterAll(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

test("a unit's things stand at the heights of its building's floors; a library that lacks one of them has no such scene", () => {
  const at = (id: string) => standing!.assets.find((a) => a.id === id)!;
  expect([at("vessel").z, at("lead-pump-5").z, at("relief-tank").z, at("electrics-b-1").z]).toEqual([-4.2, -4.2, -8.5, 4.7]);
  expect(new Set(standing!.assets.map((a) => a.id)).size).toBe(standing!.assets.length);
  expect(standingScenes(library(releases.slice(0, -1)))).toEqual([]);
});
test("it is written at the first start, and again only when the release has it otherwise", () => {
  const dir = folder(), { id, label, assets } = standing!, store = () => new SceneStore(dir, catalog, false, "empty"), versions = (s: SceneStore) => s.versions(id).map((v) => v.version);
  store().stand(id, openScene(id, label, assets));
  const again = store(); again.stand(id, openScene(id, label, assets));
  expect(versions(again)).toEqual([0]);
  expect(again.read(id).arranged.parts["lead-pump-1"]).toMatchObject({ label: "Lead pump 1" });
  again.stand(id, openScene(id, label, assets.slice(0, 5)));
  expect(versions(again)).toEqual([0, 1]);
  expect(again.read(id).arranged.parts["lead-pump-8"]).toBeUndefined();
});
test("every scene of the release can be written: its ids are free and told apart, and a house's things turn with it", () => {
  const storeys = [-10, -5, 0, 5, 10, 15].map((z, i) => ({ n: i + 1, id: "D_storey_" + (i + 1), label: "Floor " + (i + 1), z })), inside = { min: [-20, -20, -12] as [number, number, number], max: [20, 20, 40] as [number, number, number] };
  const all = library([...new Set(editions.map((e) => e.asset))].map((a) => /-(building|hall)$/.test(a) ? thing(a, { kind: "building", roles: ["building"], storeys, inside }) : thing(a)));
  const scenes = standingScenes(all), store = new SceneStore(folder(), all, false, "empty");
  expect(scenes.map((s) => s.id)).toEqual([...STANDING]);
  for (const s of scenes) { expect(new Set(s.assets.map((a) => a.id)).size).toBe(s.assets.length); store.stand(s.id, openScene(s.id, s.label, s.assets)); }
  const at = (scene: string, id: string) => scenes.find((s) => s.label === scene)!.assets.find((a) => a.id === id)!, alone = at("LD-01, turbine building", "feed-tank"), there = at("LD-01, the station", "feed-tank");
  expect([there.x, there.y, there.yaw]).toEqual([10 + alone.y, 89.5 - alone.x, 270]);
});
test("a person beside a house turns with it, is written with the scene, and is left out where no workstation can draw them", () => {
  const assets = [...new Set(editions.map((e) => e.asset))], storeys = [1, 2, 3, 4, 5, 6].map((n) => ({ n, id: "D_storey_" + n, label: "Floor " + n, z: n }));
  const plain = library(assets.map((a) => /-(building|hall)$/.test(a) ? thing(a, { kind: "building", roles: ["building"], storeys }) : thing(a)));
  const seat = thing("rig-b", { roles: ["station"], seat: true, people: true }), able = library([...plain.releases.filter((r) => r.asset !== "rig-b"), seat]); able.defaultPerson = () => ({ preset: null }) as never;
  const of = (c: RoomCatalog, scene: string) => standingScenes(c).find((s) => s.label === scene)!, alone = of(able, "LD-01, turbine building"), there = of(able, "LD-01, the station");
  const [a, b] = [alone.people![0]!.stand!, there.people![0]!.stand!];
  expect([b.x, b.y, b.heading]).toEqual([10 + a.y, 89.5 - a.x, (a.heading + 270) % 360]);
  expect(openScene(alone.id, alone.label, alone.assets, alone.people).arranged.parts[alone.people![0]!.id]).toMatchObject({ is: "person", at: { pos: [a.x, a.y, 0] } });
  expect(of(plain, "LD-01, turbine building").people).toBeUndefined();
  // the scene may be changed in a session: the person stands on the building's grounds, and nowhere else outside a room
  expect(() => validatePeople({ rooms: [], assets: alone.assets, people: alone.people! }, able)).not.toThrow();
  const far = [{ ...alone.people![0]!, stand: { ...a, x: 900 } }];
  expect(() => validatePeople({ rooms: [], assets: alone.assets, people: far }, able)).toThrow("outside the room");
  expect(() => validatePeople({ rooms: [], assets: [], people: alone.people! }, able)).toThrow("outside the room");
});
test("a visitor gets a session of it, and without its token nobody changes the scene itself", async () => {
  const api = createRoomApi({ dataDir: folder(), catalog }), post = async (path: string, data: object) => { const r = await api.fetch(new Request("http://127.0.0.1/api/scenes/" + standing!.id + path, { method: "POST", headers: HEADERS, body: JSON.stringify(data) })); return { status: r.status, body: await r.json() as { error?: { code: string } } }; };
  try {
    expect((await post("/sessions", {})).status).toBe(201);
    expect((await post("/command", { id: "parts.remove", args: { part: "vessel" } })).body.error?.code).toBe("edit_token");
  } finally { api.close(); }
});
test("a component's page leads only to a scene that stands", () => {
  const lib = read([COMMON]), named = [...lib.comps.keys()].flatMap((c) => body(lib, c).carried.filter((x) => x.owner === "synergon" && x.data.scene).map((x) => String(x.data.scene)));
  expect(named.length).toBeGreaterThan(0);
  expect(named.filter((id) => !STANDING.includes(id))).toEqual([]);
});
