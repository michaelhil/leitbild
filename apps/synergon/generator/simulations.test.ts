// What a run moves of a model, on a sluice made here: a gate that slides up on a joint, a crank that hangs on a joint with a level axis,
// beside it, and a cap that hangs on none. From its spec and a made-up simulation to where the parts of the loaded model stand.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { Reading, Simulation } from "../shared/simulation.ts";
import { COMMON, read } from "@shared/components";
import { ROOT } from "../tools/timeline.ts";
import { moveParts } from "../viewer/src/component-view.ts";
import { PlacedAsset, type RoomAsset } from "../viewer/src/room-assets-renderer.ts";
import { assemble, loadSpec, paletteOf, type Assembly } from "./assemble.ts";
import { writeGlb } from "./glb.ts";
import { loadParams } from "./params.ts";
import { movedJoints } from "./simulations.ts";

const dir = mkdtempSync(join(tmpdir(), "synergon-moves-")), { words } = read([join(ROOT, "simulations"), COMMON]); let built: Assembly, placed: PlacedAsset;
afterAll(() => rmSync(dir, { recursive: true, force: true }));
beforeAll(async () => {
  for (const d of ["spec", "params", "src"]) mkdirSync(join(dir, d));
  writeFileSync(join(dir, "src/body.ts"), `const at = (c, x, y, z) => [c.kit.part("metal_dark", c.kit.place(c.kit.box(.1, .1, .1), [x, y, z - .05]))];
export const components = { C_gate: (c) => at(c, 0, 0, 0), C_crank: (c) => at(c, 0, 0, .2), C_cap: (c) => at(c, .3, 0, 0) };`);
  writeFileSync(join(dir, "params/body.toml"), `[sluice]\ntravel = { value = 0.4, unit = "m", class = "assumed", basis = "by_eye", tier = "layout", evidence = "made up" }\n`);
  const part = (id: string, more: string) => `[nodes.${id}]\nparent = "C_sluice"\nlabel = "${id}"\ngroup = "body"\n${more}\n`, joint = (id: string, more: string) => `[joints.${id}]\n${more}\nneutral = "0"\nkind = "control"\nsignal = "${id}"\nevidence = "assumed"\nlocked = false\n`;
  writeFileSync(join(dir, "spec/rig.toml"), `asset = "sluice"\ntitle = "Sluice"\ngroups = ["body"]\n[nodes.C_sluice]\nlabel = "Sluice"\nassembly = true\n${part("C_gate", 'joints = ["J_gate"]')}${part("C_crank", 'joints = ["J_crank"]\npos = ["0", "0.1", "0"]')}${part("C_cap", 'pos = ["0", "0", "2"]')}`
    + `${joint("J_gate", 'type = "prismatic"\naxis = [0, 0, 1]\nlower = "0"\nupper = "sluice.travel"')}${joint("J_crank", 'type = "revolute"\naxis = [1, 0, 0]\npos = ["0", "0", "1"]\nlower = "0"\nupper = "200 * pi"')}${joint("J_ball", 'type = "ball"\nlower = "-1"\nupper = "1"').replace('neutral = "0"', 'neutral = ["0", "0", "0"]')}`
    + `[motion]\nJ_gate = ["C_gate"]\nJ_crank = ["C_crank"]\nJ_ball = ["C_ball"]\n[nodes.C_ball]\nparent = "C_sluice"\ngroup = "body"\nassembly = true\njoints = ["J_ball"]\n`);
  const spec = loadSpec(join(dir, "spec")); built = await assemble(spec, loadParams(join(dir, "params"), spec.groups), { srcDir: join(dir, "src") }); if (built.errors.length) throw new Error(built.errors.join("\n"));
  const glb = writeGlb(built.root, paletteOf(spec), {}, {}).bytes, { scene } = await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength) as ArrayBuffer, "");
  placed = new PlacedAsset({ source: scene, manifest: { joints: built.joints }, nodes: [] } as unknown as RoomAsset, { anchor: [0, 0, 0] } as never, "sluice"); placed.holder.updateMatrixWorld(true);
});
/** The middle of a part in the model's own x, y, z, to a tenth of a millimetre. */
const middle = (id: string) => { const c = new THREE.Box3().setFromObject(placed.objects.get(id)!).getCenter(new THREE.Vector3()); return [c.x, -c.z, c.y].map((v) => Math.round(v * 1e4) / 1e4 + 0); };
const move = (joints: Record<string, number>, turning: string[] = [], angle = 0) => { moveParts(placed, joints, Object.fromEntries(turning.map((n) => [n, angle]))); return ["C_gate", "C_crank", "C_cap"].map(middle); };
const REST = [[0, 0, 0], [0, .1, 1.2], [.3, 0, 2]];

test("a joint stands where a reading says, no further than it goes, and as it was built without one", () => {
  expect(move({})).toEqual(REST); expect(move({ J_gate: .25 })).toEqual([[0, 0, .25], REST[1]!, REST[2]!]); expect(move({ J_gate: 9 })[0]).toEqual([0, 0, .4]); expect(move({})).toEqual(REST);
});
test("a part turns about the axis of the joint it hangs on, and about the upright one through where it stands where it hangs on none", () => {
  // a quarter turn about x takes y to z and z to -y: the crank, 0.1 beside the axis and 0.2 above it, comes to 0.2 on the other side and 0.1 above
  expect(move({ J_gate: .1 }, ["C_crank", "C_cap"], Math.PI / 2)).toEqual([[0, 0, .1], [0, -.2, 1.1], [0, .3, 2]]);
  expect(move({}, ["C_crank", "C_cap"], 0)).toEqual(REST);
});

const reading = (id: string, unit: string, joint?: string): Reading => ({ id, label: id, unit, from: 0, to: 1, digits: 0, ...(joint ? { joint } : {}) });
const sim = (readings: Reading[], is: Record<string, number | [number, number]>) => ({ label: "Open the sluice", readings, starts: [{ id: "shut", label: "Shut" }], begin: () => ({ read: () => is }) }) as unknown as Simulation;
test("a reading moves a joint in any unit of its kind", () => {
  expect(movedJoints(sim([reading("lift", "mm", "J_gate"), reading("crank", "turn", "J_crank"), reading("heat", "K")], { lift: 400, crank: 100, heat: 300 }), {}, built.joints, words)).toEqual({ J_gate: { by: "lift", times: .001, node: "C_gate" }, J_crank: { by: "crank", times: 6.28318530717959, node: "C_crank" } });
});
test("what is drawn as warm as a reading says needs that reading, in the unit of its scale", () => {
  const warm = (by: string) => () => movedJoints({ ...sim([reading("heat", "K")], { heat: 300 }), warmth: { what: "Water", unit: "K", from: 293, to: 618, of: [{ by, parts: ["gate"] }] } }, {}, built.joints, words);
  expect(warm("heat")).not.toThrow(); expect(warm("cold")).toThrow("warmth follows cold: there is no such reading in K");
});
test("a joint that is not there, another kind of unit, two readings for one joint, and a start the joint cannot stand at are refused, all at once", () => {
  const wrong = () => movedJoints(sim([reading("a", "mm", "J_door"), reading("b", "K", "J_gate"), reading("c", "rad", "J_ball"), reading("d", "rad", "J_crank"), reading("e", "deg", "J_crank")], { a: 0, b: 0, c: 0, d: -1, e: 0 }), {}, built.joints, words);
  for (const said of ["a moves J_door: the model has no such joint", "b moves J_gate: \"K\" is a temperature, not a length like \"m\"", "c moves J_ball: one reading cannot say where a ball joint stands", "e moves J_crank: d moves it already", "d moves J_crank: it would begin \"Shut\" at -1 rad, and goes from 0 to 628.318531"]) expect(wrong).toThrow(said);
});
