// bun test generator — a switched lamp's colour (spec `lit` and `lamp` on a part): checked in the build, carried into the description file and the model.
import { test, expect, afterAll } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadSpec, assemble } from "./assemble.ts";
import { loadParams } from "./params.ts";

const root = mkdtempSync(join(tmpdir(), "synergon-lit-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));
let n = 0;
async function build(lamp: string) {
  const dir = join(root, String(n++)), spec = join(dir, "spec"), par = join(dir, "params");
  mkdirSync(spec, { recursive: true }); mkdirSync(par, { recursive: true });
  writeFileSync(join(spec, "rig.toml"), `asset = "t"\ntitle = "T"\ngroups = ["lamps"]\n\n[nodes.C_root]\nlabel = "Root"\nassembly = true\n\n[nodes.C_lamp]\nparent = "C_root"\ngroup = "lamps"\nlabel = "Lamp"\nassembly = true\n${lamp}\n`);
  writeFileSync(join(par, "lamps.toml"), ""); writeFileSync(join(dir, "lamps.ts"), "export const components = {};\n");
  const s = loadSpec(spec); return assemble(s, loadParams(par, s.groups), { srcDir: dir });
}

test("a part's lit colour and its signal reach the description file, the colour in small letters, and stay off other parts", async () => {
  const asm = await build(`lit = "#FF9400"\nlamp = "left"`);
  expect(asm.errors).toEqual([]);
  expect(asm.components.find((c) => c.id === "C_lamp")!.lit).toBe("#ff9400");
  expect(asm.components.find((c) => c.id === "C_lamp")!.lamp).toBe("left");
  expect(asm.components.find((c) => c.id === "C_root")!.lit).toBeUndefined();
});

test("a lit colour without its signal, or a signal without a colour, stops the build", async () => {
  for (const half of [`lit = "#ff9400"`, `lamp = "left"`, `lit = "#ff9400"\nlamp = "Left turn"`]) expect((await build(half)).errors.join("\n")).toContain("a lamp needs both lit");
});

test("a lit that is not a colour stops the build", async () => {
  for (const bad of [`lit = "amber"\nlamp = "left"`, `lit = "#ff94"\nlamp = "left"`]) expect((await build(bad)).errors.join("\n")).toContain("lit is the colour a lamp glows in");
});
