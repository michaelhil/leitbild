// bun test generator — where a component's own page first shows a joint (spec `shown`), when that is not where it is stored: checked in the
// build and carried into the description file.
import { test, expect, afterAll } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadSpec, assemble } from "./assemble.ts";
import { loadParams } from "./params.ts";

const root = mkdtempSync(join(tmpdir(), "synergon-shown-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));
let n = 0;
async function build(shown: string) {
  const dir = join(root, String(n++)), spec = join(dir, "spec"), par = join(dir, "params");
  mkdirSync(spec, { recursive: true }); mkdirSync(par, { recursive: true });
  writeFileSync(join(spec, "rig.toml"), `asset = "t"\ntitle = "T"\ngroups = ["doors"]\n\n[nodes.C_root]\nlabel = "Root"\nassembly = true\n\n[nodes.C_door]\nparent = "C_root"\ngroup = "doors"\nlabel = "Door"\nassembly = true\njoints = ["J_door"]\n\n[joints.J_door]\ntype = "revolute"\naxis = [0, 0, 1]\nlower = "0"\nupper = "2"\nneutral = "0"\nkind = "adjustment"\nevidence = "inferred"\nlocked = false\n${shown}\n\n[motion]\nJ_door = ["C_door"]\n`);
  writeFileSync(join(par, "doors.toml"), ""); writeFileSync(join(dir, "doors.ts"), "export const components = {};\n");
  const s = loadSpec(spec); return assemble(s, loadParams(par, s.groups), { srcDir: dir });
}

test("a joint stored at one end and shown at another carries both into the description file", async () => {
  const asm = await build(`shown = "1.5"`);
  expect(asm.errors).toEqual([]);
  const j = asm.joints.find((x) => x.id === "J_door")!;
  expect(j.neutral).toBe(0);
  expect(j.shown).toBe(1.5);
});

test("without shown, the page shows the stored pose: nothing is written", async () => {
  const asm = await build("");
  expect(asm.errors).toEqual([]);
  expect(asm.joints.find((x) => x.id === "J_door")!.shown).toBeUndefined();
});

test("a shown pose beyond the joint's limits stops the build", async () => {
  expect((await build(`shown = "3"`)).errors.join("\n")).toContain("shown 3 must lie in [0, 2]");
});
