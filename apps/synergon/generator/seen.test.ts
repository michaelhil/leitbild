// bun test generator — a part that is there only in some states (spec `seen`, shared/pose.ts): checked in the spec and in the build, and carried into the
// description file and the model's own node, so that whoever draws it or tests its parts can leave it out.
import { test, expect, afterAll } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadSpec, assemble } from "./assemble.ts";
import { loadParams } from "./params.ts";

const root = mkdtempSync(join(tmpdir(), "synergon-seen-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));
let n = 0;
const JOINT = (more = "") => `type = "prismatic"\naxis = [0, 0, 1]\nlower = "0"\nupper = "1"\nneutral = "0"\nkind = "control"\nevidence = "assumed"\nlocked = false\nsignal = "set"\n${more}`;
/** A mast with a halyard joint, a sail that is there in the upper half of it and a bundle that is there in the lower. `sail`: the sail's own lines. */
function spec(sail: string, more = "") {
  const dir = join(root, String(n++)), at = join(dir, "spec"), par = join(dir, "params");
  mkdirSync(at, { recursive: true }); mkdirSync(par, { recursive: true });
  writeFileSync(join(at, "rig.toml"), `asset = "t"\ntitle = "T"\ngroups = ["rig"]\n\n[nodes.C_root]\nlabel = "Root"\nassembly = true\n\n[nodes.C_head]\nparent = "C_root"\ngroup = "rig"\nlabel = "Head"\nassembly = true\njoints = ["J_halyard"]\n\n`
    + `[nodes.C_sail]\nparent = "C_root"\ngroup = "rig"\nlabel = "Sail"\nassembly = true\n${sail}\n\n[nodes.C_bundle]\nparent = "C_root"\ngroup = "rig"\nlabel = "Bundle"\nassembly = true\nseen = { joint = "J_halyard", to = "0.5" }\n\n`
    + `${more}[joints.J_halyard]\n${JOINT()}\n[motion]\nJ_halyard = ["C_head"]\n`);
  writeFileSync(join(par, "rig.toml"), ""); writeFileSync(join(dir, "rig.ts"), "export const components = {};\n");
  return { dir, at, par };
}
async function build(sail: string) { const s = spec(sail), read = loadSpec(s.at); return assemble(read, loadParams(s.par, read.groups), { srcDir: s.dir }); }
const refused = (sail: string, more?: string) => { try { loadSpec(spec(sail, more).at); return ""; } catch (e) { return String((e as Error).message); } };

test("seen is carried into the description file and onto the model's node", async () => {
  const asm = await build(`seen = { joint = "J_halyard", from = "0.5" }`);
  expect(asm.errors).toEqual([]);
  expect(asm.components.find((c) => c.id === "C_sail")!.seen).toEqual({ joint: "J_halyard", from: 0.5 });
  expect(asm.components.find((c) => c.id === "C_head")!.seen).toBeUndefined();
  const node = (id: string) => { const find = (o: typeof asm.root): typeof asm.root | undefined => o.name === id ? o : o.children.map(find).find(Boolean); return find(asm.root)!; };
  expect(node("C_sail").extras.seen).toEqual({ joint: "J_halyard", from: 0.5 });
  expect(node("C_bundle").extras.seen).toEqual({ joint: "J_halyard", to: 0.5 });
  expect("seen" in node("C_head").extras).toBe(false);
});

test("a range the joint never reaches, or one that ends before it begins, stops the build", async () => {
  expect((await build(`seen = { joint = "J_halyard", from = "2", to = "3" }`)).errors.join("\n")).toContain("C_sail: seen from 2 to 3 must be a range that J_halyard reaches (0 to 1)");
  expect((await build(`seen = { joint = "J_halyard", from = "0.8", to = "0.2" }`)).errors.join("\n")).toContain("C_sail: seen from 0.8 to 0.2 must be a range");
  expect((await build(`seen = { joint = "J_halyard", to = "0" }`)).errors.join("\n")).toContain("C_sail: seen to 0 must be a range that J_halyard reaches (0 to 1); the part is not there at 'to' itself");
  expect((await build(`seen = { joint = "J_halyard", from = "0", to = "1" }`)).errors).toEqual([]);
});

test("the spec says what seen is, where it belongs and which joint it may name", () => {
  expect(refused(`seen = { joint = "J_halyard" }`)).toContain("node 'C_sail': seen is { joint, from, to }");
  expect(refused(`seen = { joint = "J_halyard", from = "0.5", to = "1", fade = true }`)).toContain("node 'C_sail': seen is { joint, from, to }");
  expect(refused(`seen = { joint = "J_none", from = "0.5", to = "1" }`)).toContain("seen names 'J_none', which is not a joint with one value");
  const follower = `[nodes.C_block]\nparent = "C_root"\ngroup = "rig"\nlabel = "Block"\nassembly = true\njoints = ["J_block"]\n\n[joints.J_block]\n${JOINT().replace("locked = false", "locked = true").replace(`signal = "set"\n`, "").replace(`kind = "control"`, `kind = "adjustment"`)}follows = { joint = "J_halyard", points = [["0", "0"], ["1", "1"]] }\n\n`;
  expect(refused(`seen = { joint = "J_block", from = "0.5", to = "1" }`, follower)).toContain("seen names 'J_block', which another joint moves: name one that somebody sets");
  expect(refused("", `[nodes.D_eye]\nparent = "C_root"\nlabel = "Eye"\nseen = { joint = "J_halyard", from = "0", to = "1" }\n\n`)).toContain("node 'D_eye': seen belongs on a part (a C_ node), not on the root");
});
