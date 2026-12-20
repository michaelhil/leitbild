// The check of closed, separate solids (tools/solids.ts) on small models made here, each with one fault or none.
import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { quatFromAxisAngle, type Quat, type Vec3 } from "../shared/math.ts";
import { loose, solids } from "../tools/solids.ts";
import { writeGlb, type OutNode } from "./glb.ts";
import { box, merge, place, type Mesh } from "./kit.ts";
import { hollow } from "./lattice.ts";
import { PALETTE } from "./materials.ts";

const root = mkdtempSync(join(tmpdir(), "synergon-solids-")); let n = 0;
afterAll(() => rmSync(root, { recursive: true, force: true }));
interface Part { mesh: Mesh; at?: Vec3; turn?: number }
/** A model of these parts, `turn` round the upright axis, in a folder of its own; and what the check says of it. */
const said = (parts: Record<string, Part>) => solids(built(parts), "model");
function built(parts: Record<string, Part>): string {
  const dir = join(root, String(n++)); mkdirSync(dir);
  const node = (name: string, { mesh, at = [0, 0, 0], turn = 0 }: Part): OutNode => ({ name, translation: at, rotation: quatFromAxisAngle([0, 0, 1], turn), parts: [{ material: "metal_dark", mesh }], children: [], extras: {} });
  const whole: OutNode = { name: "C_model", translation: [0, 0, 0], rotation: [0, 0, 0, 1] as Quat, parts: [], children: Object.entries(parts).map(([id, p]) => node(id, p)), extras: {} };
  writeFileSync(join(dir, "model.glb"), writeGlb(whole, PALETTE, {}, {}).bytes);
  writeFileSync(join(dir, "model.manifest.json"), JSON.stringify({ joints: [] }));
  return dir;
}
const wall = { mesh: box(.1, 1, 1), at: [.11, 0, 0] as Vec3 };      // its near face stands at x = 0.06

test("parts that touch, or have a gap, are free", () => {
  expect(said({ C_wall: wall, C_post: { mesh: box(.1, .1, 1) }, C_block: { mesh: box(.1, .1, .1), at: [.11, 0, 1] } })).toEqual([]);
});
test("a part that only reaches another because it is turned is found", () => {
  const [one, ...more] = said({ C_wall: wall, C_post: { mesh: box(.1, .1, 1), turn: Math.PI / 4 } });      // its corner then stands at 0.0707
  expect(more).toEqual([]); expect(one).toMatch(/^C_post reaches 10\.7 mm into C_wall/);
});
test("a thin bar through a thin sheet is found, although no corner of either is inside the other", () => {
  expect(said({ C_sheet: { mesh: box(.002, 1, 1) }, C_bar: { mesh: box(1, .002, .002), at: [.1, .13, .41] } })).toHaveLength(1);
});
test("what lies in a hollow is free, and what lies in the metal is not", () => {
  const shell = merge(box(1, 1, 1), hollow(place(box(.8, .8, .8), [0, 0, .1])));
  expect(said({ C_shell: { mesh: shell }, C_ball: { mesh: box(.1, .1, .1), at: [0, 0, .4] } })).toEqual([]);
  expect(said({ C_shell: { mesh: shell }, C_ball: { mesh: box(.02, .02, .02), at: [.45, 0, .4] } })).toHaveLength(1);
});
test("a mesh with a triangle missing is found", () => {
  const mesh = box(.1, .1, .1); mesh.indices = mesh.indices.slice(3);
  expect(said({ C_box: { mesh } })).toEqual([expect.stringMatching(/^C_box \(metal_dark\) is not closed: 3 open edge\(s\)/)]);
});
test("a piece that touches nothing is told, though it belongs to a part that does; what touches through another is not", () => {
  const dir = built({ C_wall: wall, C_shelf: { mesh: merge(box(.1, .1, .1), place(box(.05, .05, .05), [0, 0, 2])), at: [.21, 0, 0] }, C_cup: { mesh: box(.05, .05, .05), at: [.21, 0, .1] } });
  expect(loose(dir, "model").map((p) => p.part)).toEqual(["C_shelf"]);
});
