// bun test generator — the light version (generator/light.ts): other numbers only for fineness, parts left out with all that hangs on them.
import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadSpec } from "./assemble.ts";
import { lattice } from "./lattice.ts";
import { lightParams, lightSpec } from "./light.ts";
import { loadParams } from "./params.ts";

// J_wheel follows J_inside, which is left out; J_hub follows J_wheel, which stays
const root = mkdtempSync(join(tmpdir(), "synergon-light-")); afterAll(() => rmSync(root, { recursive: true, force: true }));
const follows: Record<string, string> = { wheel: "J_inside", hub: "J_wheel" };
writeFileSync(join(root, "rig.toml"), `asset = "t"\ntitle = "T"\ngroups = ["shop"]\n[light]\nleft_out = ["C_inside"]\ntriangles = 100\n[nodes.C_root]\nlabel = "Root"\nassembly = true\n` +
  ["C_wheel", "C_inside", "C_hub"].map((id) => `[nodes.${id}]\nparent = "C_root"\ngroup = "shop"\nlabel = "x"\njoints = ["J_${id.slice(2)}"]\n`).join("") + `[nodes.C_lever]\nparent = "C_inside"\ngroup = "shop"\nlabel = "x"\n[nodes.D_eye]\nparent = "C_root"\n` +
  ["wheel", "inside", "hub"].map((id) => `[joints.J_${id}]\ntype = "revolute"\naxis = [0, 1, 0]\nlower = 0\nupper = 1\nneutral = 0\nkind = "adjustment"\nevidence = "assumed"\nlocked = true\n` + (follows[id] ? `follows = { joint = "${follows[id]}", points = [[0, 0], [1, 1]] }\n` : "")).join("") +
  `[motion]\nJ_wheel = ["C_wheel"]\nJ_inside = ["C_inside"]\nJ_hub = ["C_hub"]\n`);
const row = (value: unknown, unit: string, more = "") => `{ value = ${JSON.stringify(value)}, unit = "${unit}", class = "invented", tier = "cosmetic", evidence = "x"${more} }`;
const light = (text: string) => { const dir = mkdtempSync(join(root, "p-")); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "shop.toml"), `[wheel]\nradius = ${row(300, "mm")}\nfaces = ${row(40, "count", ", fine = true")}\nangles = ${row([0, 45, 90], "deg", ", fine = true")}\n`); writeFileSync(join(dir, "light.toml"), text);
  const params = loadParams(dir, ["shop"]); return { params, made: () => lightParams(params, dir) }; };

test("what says only how finely it is drawn gets another number, in its own unit; the full model keeps its own", () => {
  const { params, made } = light("[wheel]\nfaces = 12\nangles = [0, 90]\n"), out = made();
  expect([out.num("wheel.faces"), out.num("wheel.radius"), params.num("wheel.faces")]).toEqual([12, 0.3, 40]); expect(out.arr("wheel.angles")[1]).toBeCloseTo(Math.PI / 2, 12);
  expect(params.warnings).toEqual([]);
});
test("a size or a place is refused, and so is what the asset has no parameter for", () => {
  expect(light("[wheel]\nradius = 299\n").made).toThrow("'wheel.radius' is a size or a place"); expect(light("[wheel]\nspokes = 3\n").made).toThrow("'wheel.spokes' is not a parameter"); expect(light("[wheel]\nangles = 3\n").made).toThrow("is a list");
});
test("a part left out takes along what hangs on it, and their joints; a joint keeps following one that stays", () => {
  const s = lightSpec(loadSpec(root)); expect(Object.keys(s.nodes)).toEqual(["C_root", "C_wheel", "C_hub"]); expect(Object.keys(s.joints)).toEqual(["J_wheel", "J_hub"]);
  expect([s.joints.J_wheel!.follows, s.joints.J_hub!.follows?.joint]).toEqual([undefined, "J_wheel"]);
});
test("a lattice's face alone: the outer side's triangles of the closed solid, turned the same way", () => {
  const at = (i: number, j: number, s: 0 | 1): [number, number, number] => [i, j, s ? 1 : 0], whole = lattice(3, 2, at), top = lattice(3, 2, at, { face: 1 }), under = lattice(3, 2, at, { face: 0 });
  expect(top.indices.length).toBe(under.indices.length); expect(top.indices.length).toBeGreaterThan(0); expect(top.indices.length + under.indices.length).toBeLessThan(whole.indices.length);
  const up = (m: typeof top) => { const [a, b, c] = [0, 1, 2].map((k) => m.positions.slice(3 * m.indices[k]!, 3 * m.indices[k]! + 3)); return (b![0]! - a![0]!) * (c![1]! - a![1]!) - (b![1]! - a![1]!) * (c![0]! - a![0]!); };
  expect([Math.sign(up(top)), Math.sign(up(under))]).toEqual([1, -1]); expect(top.positions.every((v, i) => i % 3 !== 2 || v === 1)).toBe(true);
});
