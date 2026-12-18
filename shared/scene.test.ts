// Synergon's rules of a scene in the one form, those that need no library (formProblems), and the view of a scene (written
// here as a room document, the tests' way: server/test-stored.ts).
import { describe, expect, test } from "bun:test";
import type { Scene } from "./components/src/scene.ts";
import { formProblems } from "./scene-rules.ts";
import { viewScene } from "./scene-reader.ts";
import { catalogBuilds, type Builds } from "./scene-view.ts";
import { SCENE_FORMAT, toScene, type SceneDoc } from "../server/test-stored.ts";
import type { PersonState } from "./person-state.ts";

const view = (doc: SceneDoc, builds: Builds) => { const { scene, beside } = toScene(doc); return viewScene(scene, beside, builds); };

const state = (posture = "operating"): PersonState => ({ style: "dressed", sex: "male", tone: "light", glasses: false, headset: false, preset: null, body: {}, posture });
const digest = (c: string) => c.repeat(64);
/** A small scene: a box room with a door, a station with its operator, a workstation (desk and chair with a person), a
 *  standing person and a tray, cabled. */
function scene(): SceneDoc {
  return {
    format: SCENE_FORMAT, id: "s", name: "S", version: 0,
    parts: {
      room: { kind: "room", width: 8, depth: 6, height: 2.8, parts: {
        "wall-0": { kind: "wall", parts: { "door-1": { kind: "door", at: { pos: [1, 0, 0] }, width: 1.2 } } },
        "wall-1": { kind: "wall" }, "wall-2": { kind: "wall", parts: { "window-1": { kind: "window", at: { pos: [3, 0, 0] }, width: 2 } } }, "wall-3": { kind: "wall" } } },
      "station-a": { is: "rig@1", label: "Station A", at: { pos: [2, 3, 0], turn: 90, frame: "D_floor" }, pose: {}, parts: { "operator-a": { kind: "person", label: "Operator A", state: state() } } },
      "workstation-a": { kind: "workstation", label: "Workstation A", at: { pos: [5, 2, 0], turn: 30 }, parts: {
        "desk-a": { is: "desk@1", label: "Desk A", at: { pos: [0, 0, 0], frame: "D_floor" }, pose: {} },
        "chair-a": { is: "chair@1", label: "Chair A", at: { pos: [-0.5, 0, 0], frame: "D_floor" }, pose: { J_seat_height: 0.48 }, parts: {
          "operator-d": { kind: "person", label: "Operator D", drawn_by: "rig@1", state: state("seated") } } } } },
      "standing-1": { kind: "person", label: "Standing 1", drawn_by: "rig@1", at: { pos: [4, 4, 0], turn: 370 }, state: state("standing"), aims: { look: { part: "desk-a", member: "S_screen" } } },
      T1: { kind: "tray", way: "tray", label: "Data tray", points: [[0.5, 0.5, -0.15], [7.5, 0.5, -0.15]], section: [0.2, 0.054], carries: ["data"] },
    },
    connections: { W001: { a: { part: "desk-a", port: "D_port_data#1" }, b: { part: "station-a", port: "D_port_data" }, carrier: "data-cord", via: ["T1"] } },
  };
}
/** The same scene in the one form, as it is stored, open to change. */
const form = (): Record<string, any> => JSON.parse(JSON.stringify(toScene(scene()).scene));

describe("the scene form", () => {
  test("a well-formed scene has no problem", () => expect(formProblems(form())).toEqual([]));
  test("each rule, one problem each", () => {
    const cases: [string, (s: any) => void, RegExp][] = [
      ["an id with a leading digit", s => { s.parts["1desk"] = s.parts["station-a"]; delete s.parts["station-a"]; }, /^1desk: an id is a letter/],
      ["ids equal but for case", s => { s.parts["workstation-a"].parts["Desk-A"] = { is: "desk", label: "x", at: { pos: [1, 0, 0], frame: "D_floor" } }; }, /Desk-A: the same id as desk-a but for case/],
      ["a reserved id that is no room or wall", s => { s.parts["wall-9"] = { is: "cable-way", set: { way: "tray", points: [[0, 0, 0], [1, 0, 0]], section: [0.1, 0.1], carries: ["data"] } }; }, /wall-9: room and wall-<n> are the room's own ids/],
      ["a workstation in a workstation", s => { s.parts["workstation-a"].parts.inner = { is: "workstation", label: "x", at: { pos: [0, 0, 0] }, parts: {} }; }, /inner: a workstation cannot be in a workstation/],
      ["two people in one seat", s => { s.parts["station-a"].parts.extra = { is: "person", label: "x", set: state() }; }, /station-a: one person per seat/],
      ["a wall missing", s => { s.parts.room.set.walls.pop(); }, /room: lists one wall for each of its 4 edges/],
      ["an asset placed by another frame", s => { s.parts["station-a"].at.frame = "D_top"; }, /station-a: an asset is placed by its floor datum/],
      ["a standing person without drawn_by", s => { delete s.parts["standing-1"].set.drawn_by; }, /standing-1: a standing person has a place \(at\) and drawn_by/],
      ["an empty workstation", s => { s.parts["workstation-a"].parts = {}; }, /workstation-a: a workstation holds at least one asset/],
      ["a workstation with settings", s => { s.parts["workstation-a"].set = { height: 1 }; }, /workstation-a\.set\.height: workstation offers no settings/],
      ["a connection via a thing that is no cable way", s => { s.connections.W001.via = ["desk-a"]; }, /connections.W001: by names a cable type, and via the cable ways it runs in/],
      ["a source of the screens' content named as before plan 2b", s => { s.parts["shown.page"] = { is: "web-page", label: "Page", set: { url: "https://example.org/" } }; }, /shown\.page: an id is a letter, then letters/],
    ];
    for (const [what, change, want] of cases) {
      const s = form(); change(s);
      const found = formProblems(s);
      if (!found.some(p => want.test(p))) throw new Error(what + ": " + JSON.stringify(found));
    }
  });
});

describe("a malformed file is reported, never thrown on", () => {
  const cases: [string, (s: any) => void, RegExp][] = [
    ["an asset with at but no pos", s => { s.parts["station-a"].at = { frame: "D_floor" }; }, /station-a: an asset is placed by its floor datum/],
    ["a workstation with at null", s => { s.parts["workstation-a"].at = null; }, /workstation-a: a workstation has a place/],
    ["an opening whose pos is a number", s => { s.parts["wall-0"].parts["door-1"].at = { pos: 5 }; }, /door-1: an opening's place is at = /],
    ["a connection to a cable way", s => { s.connections.W001.b = { part: "T1", port: "D_port_data" }; }, /connections\.W001: b: "T1" is a cable-way, which has no ports/],
    ["an outline of numbers", s => { s.parts.room.set.outline = [1, 2, 3, 4]; }, /room\.set\.outline: /],
    ["an outline that is a text", s => { s.parts.room.set.outline = "abcd"; }, /room\.set\.outline: /],
    ["an outline with a null point", s => { s.parts.room.set.outline = [[0, 0], null, [8, 6], [0, 6]]; }, /room\.set\.outline: /],
    ["an empty outline", s => { s.parts.room.set.outline = []; }, /room: The outline needs 3 to 32 points/],
    ["a cable way without its way", s => { delete s.parts.T1.set.way; }, /T1: way is a lower-case word/],
    ["a scene that is no table", s => { s.parts = 5; }, /parts: holds named tables/],
  ];
  for (const [what, change, want] of cases) test(what, () => {
    const s = form(); change(s);
    let found: string[] = [];
    expect(() => { found = formProblems(s); }).not.toThrow();
    if (!found.some(p => want.test(p))) throw new Error(what + ": " + JSON.stringify(found));
  });
});

test("a cable whose thing was removed waits: the form keeps it, as aims and shows (DESIGN-v6 section 7)", () => {
  const s = form(); delete s.parts["station-a"];
  expect(formProblems(s)).toEqual([]);
  expect(viewScene(s as Scene, { version: 0 }, () => undefined).connections.W001!.b.part).toBe("station-a");
});

describe("the view", () => {
  const builds = (release: string) => (release.includes("@") ? release : release + "@1") + "#" + "0".repeat(64);
  test("assets in walk order, in room coordinates by their floor datum, on the builds of their releases", () => {
    const v = view(scene(), builds);
    expect(v.assets.map(a => [a.id, a.parent ?? "", a.release.split("#")[0]])).toEqual([["station-a", "", "rig@1"], ["desk-a", "workstation-a", "desk@1"], ["chair-a", "workstation-a", "chair@1"]]);
    const chair = v.byId.get("chair-a")!, c = Math.cos(Math.PI / 6), s = Math.sin(Math.PI / 6);
    expect([chair.x, chair.y, chair.yaw]).toEqual([5 + (c * -0.5 - s * 0), 2 + (s * -0.5 + c * 0), 30]);
    expect(chair.path).toEqual(["workstation-a", "chair-a"]);
  });
  test("people: the seated in their seats' tree order, then the standing; a chair's person names its drawing release", () => {
    const v = view(scene(), builds);
    expect(v.people.map(p => p.id)).toEqual(["operator-a", "operator-d", "standing-1"]);
    expect(v.people[0]).toMatchObject({ seat: "station-a" });
    expect(v.people[0]!.sit).toBeUndefined();
    expect(v.people[1]).toMatchObject({ seat: "chair-a", sit: { release: "rig@1#" + "0".repeat(64) } });
    expect(v.people[2]!.stand).toMatchObject({ x: 4, y: 4, heading: 370, release: "rig@1#" + "0".repeat(64) });
  });
  test("the server and a viewer draw a release with the catalogue's first build of it, never a build of another edition", () => {
    const b = (id: string) => ({ id }) as never;
    const builds = catalogBuilds([b("desk@1#" + digest("2")), b("desk@1#" + digest("1")), b("chair@1#" + digest("3")), b("desk@2#" + digest("5"))]);
    expect([builds("desk"), builds("chair"), builds("desk@2")]).toEqual(["desk@1#" + digest("2"), "chair@1#" + digest("3"), "desk@2#" + digest("5")]);
    // a release with no build here: nothing
    expect([builds("shelf"), builds("desk@1")]).toEqual([undefined, undefined]);
  });
  test("a release this installation has no build of leaves the release id, which no build has", () => {
    expect(view(scene(), () => undefined).assets[0]!.release).toBe("rig");
  });
});
