// Work done through openings on a second component, made here: a cupboard with an opening in front and one behind, four screws on a table
// inside it, a lid over them and a post between them. From its spec to what is in sight, against lines of sight worked out by hand.
import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ManifestWork } from "../shared/manifest.ts";
import { BODIES, count, inSight, scan } from "../shared/reach.ts";
import { assemble, loadSpec, paletteOf } from "./assemble.ts";
import { writeGlb } from "./glb.ts";
import { loadParams } from "./params.ts";
import { misplaced, sighted } from "./sight.ts";

const root = mkdtempSync(join(tmpdir(), "synergon-sight-")); let n = 0;
afterAll(() => rmSync(root, { recursive: true, force: true }));

// the walls stand from x = 0.55 to 0.60 and the other way; the openings are 0.8 to 1.3 m high and 0.5 m wide
const SOURCE = `
const at = (c, x, y, z) => c.kit.place(c.kit.box(x[1] - x[0], y[1] - y[0], z[1] - z[0]), [(x[0] + x[1]) / 2, (y[0] + y[1]) / 2, z[0]]);
const wall = (c, x) => [at(c, x, [-.6, .6], [0, .8]), at(c, x, [-.6, .6], [1.3, 1.6]), at(c, x, [-.6, -.25], [.8, 1.3]), at(c, x, [.25, .6], [.8, 1.3])];
export const components = {
  C_case: (c) => [c.kit.part("metal_dark", ...wall(c, [.55, .6]), ...wall(c, [-.6, -.55]))],
  C_table: (c) => [c.kit.part("metal_dark", at(c, [-.4, .4], [-.4, .4], [.3, .4])/*STEP*/)],
  C_post: (c) => [c.kit.part("metal_dark", at(c, [-.05, .05], [-.05, .05], [.4, POST]))],
  C_lid: (c) => [c.kit.part("metal_dark", at(c, [-.3, .3], [-.3, .3], [.6, .62]))],
};`;
async function cupboard({ post = .401, lidFirst = true, low = "box.opening[0]", height = "0.4", step = "" } = {}) {
  const dir = join(root, String(n++)), out = join(dir, "build"); for (const d of ["spec", "params", "src", "build"]) mkdirSync(join(dir, d), { recursive: true });
  writeFileSync(join(dir, "src/body.ts"), SOURCE.replaceAll("POST", String(post)).replace("/*STEP*/", step && `, at(c, ${step})`));
  writeFileSync(join(dir, "params/body.toml"), `[box]\nopening = { value = [0.8, 1.3, 0.5], unit = "m", range = 0.03, class = "assumed", basis = "by_eye", tier = "layout", evidence = "made up" }\nscrews = { value = 0.2, unit = "m", range = 0.04, class = "assumed", basis = "by_eye", tier = "layout", evidence = "made up" }\nway = { value = [[0, 0, 0.5]], unit = "m", class = "assumed", basis = "by_eye", tier = "layout", evidence = "made up" }\n`);
  const part = (id: string) => `[nodes.${id}]\nparent = "C_cupboard"\nlabel = "${id}"\ngroup = "body"\n\n`, ways = ["C_lid", "C_table"], order = lidFirst ? ways : [...ways].reverse();
  writeFileSync(join(dir, "spec/rig.toml"), `asset = "cupboard"\ntitle = "Cupboard"\ngroups = ["body"]\n\n[nodes.C_cupboard]\nlabel = "Cupboard"\nassembly = true\n\n[nodes.D_floor]\nparent = "C_cupboard"\n\n${["C_case", "C_table", "C_post", "C_lid"].map(part).join("")}`
    + `[ways]\n${order.map((id) => `${id} = { moves = "box.way" }`).join("\n")}\n\n[openings.door]\nnode = "C_case"\nlabel = "openings"\ncount = "2"\nouter = "0.6"\ninner = "0.55"\nwidth = "box.opening[2]"\nlow = "${low}"\nhigh = "box.opening[1]"\n\n`
    + `[work.screws]\nnode = "C_table"\nlabel = "Screws"\nthings = "screws"\nthrough = "door"\ncount = "4"\nradius = "box.screws"\nheight = "${height}"\n\n[joints]\n[motion]\n`);
  const spec = loadSpec(join(dir, "spec")), params = loadParams(join(dir, "params"), spec.groups), asm = await assemble(spec, params, { srcDir: join(dir, "src") });
  if (asm.errors.length) throw new Error(asm.errors.join("\n"));
  writeFileSync(join(out, "cupboard.glb"), writeGlb(asm.root, paletteOf(spec), {}, {}).bytes);
  writeFileSync(join(out, "cupboard.manifest.json"), JSON.stringify({ components: asm.components, joints: asm.joints, ways: asm.ways }));
  return { out, work: sighted(asm.work, out, "cupboard") };
}
/** Screw 1 is at x = +0.2, 2 at y = +0.2, 3 at x = -0.2, 4 at y = -0.2, all at height 0.4. From eyes at height z before the front opening
 *  a screw is in sight when the line to it is above the lower edge where it leaves the wall, and below the upper edge where it enters it. */
const open = (z: number, x: number) => { const high = (at: number) => z + (.4 - z) * (.605 - at) / (.605 - x); return high(.55) > .8 && high(.6) < 1.3; };
const heights = (w: ManifestWork) => w.sight.through[0]!.map((_, i) => w.sight.from + i * w.sight.step).filter((z) => [.2, 0, -.2].every((x) => [-.002, .002].every((d) => open(z + d, x) === open(z, x))));

test("the screws are in sight from exactly the heights a line drawn by hand gives, from the front and from behind", async () => {
  const { work: [w], out } = await cupboard(); let some = 0;
  expect(w!.points.map((p) => p.map((x) => Math.round(x * 1000) / 1000 + 0))).toEqual([[.2, 0, .4], [0, .2, .4], [-.2, 0, .4], [0, -.2, .4]]);
  for (const z of heights(w!)) { const front = [.2, 0, -.2, 0].reduce((b, x, i) => open(z, x) ? b | 1 << i : b, 0), behind = [-.2, 0, .2, 0].reduce((b, x, i) => open(z, x) ? b | 1 << i : b, 0);
    expect([z, inSight(w!, z, [0]), inSight(w!, z, [1])]).toEqual([z, front, behind]); some += count(front); }
  expect(some).toBeGreaterThan(50); expect(misplaced([w!], out, "cupboard")).toEqual([]);
});
test("what stands between hides what is behind it, from each side its own", async () => { const { work: [w] } = await cupboard({ post: 1.2 }), z = 1.2; expect(inSight(w!, z, [0])).toBe(0b1011); expect(inSight(w!, z, [1])).toBe(0b1110); expect(inSight(w!, z, [0, 1])).toBe(0b1111); });
// with the lid on, the line from 1.2 m to the nearest screw passes it 11 mm outside its edge; the other lines go through it
test("the lid is in the way only where it does not come off first", async () => { const z = 1.2; expect(count(inSight((await cupboard()).work[0]!, z, [0, 1]))).toBe(4); expect(inSight((await cupboard({ lidFirst: false })).work[0]!, z, [0, 1])).toBe(0b0101); });
test("how far the sizes can be off together: the opening's height and where the screws are", async () => { expect((await cupboard()).work[0]!.range).toBeCloseTo(Math.hypot(.03, .04), 6); });
test("an opening or a screw that is not where the model has it is found", async () => {
  const low = await cupboard({ low: "box.opening[0] - 0.05" }), high = await cupboard({ height: "0.45" });
  expect(misplaced(low.work, low.out, "cupboard")).toEqual([1, 2].map((k) => `screws: the lower edge of opening ${k} is not within 15 mm of where the spec has it`)); expect(misplaced(high.work, high.out, "cupboard")).toHaveLength(4);
});
test("what stands before an opening takes the place of a person, up to its top", async () => { // a step behind, 10 cm out from the wall and 35 cm high; one beside the place is in nobody's way
  expect((await cupboard()).work[0]!.sight.stand).toEqual([.8 - 10, .8 - 10]); expect((await cupboard({ step: "[-.9, -.7], [-.1, .1], [0, .35]" })).work[0]!.sight.stand).toEqual([.8 - 10, .35]); expect((await cupboard({ step: "[-.9, -.7], [.22, .5], [0, .35]" })).work[0]!.sight.stand).toEqual([.8 - 10, .8 - 10]);
  expect((await cupboard({ step: "[-1, -.95], [-.1, .1], [0, .35]" })).work[0]!.sight.stand).toEqual([.8 - 10, .8 - 10]); });
test("the same questions as for any other component get an answer", async () => { const { work: [w] } = await cupboard(), all = scan(w!), least = BODIES.map((_, i) => Math.min(...all.map((x) => x.of[i]!.best.short)));
  for (const i of [0, 1]) expect(all.some((x) => x.of[i]!.sight === "yes")).toBe(true); expect(least[0]!).toBeGreaterThan(least[1]!); expect(least[1]!).toBeLessThan(0); });
test("a spec that names no such opening, or no such part, is refused", async () => { const bad = async (find: string, put: string) => { const dir = join(root, "bad" + n++), from = join(root, "0/spec/rig.toml"); mkdirSync(dir); writeFileSync(join(dir, "rig.toml"), (await Bun.file(from).text()).replace(find, put)); return () => loadSpec(dir); };
  expect(await bad("through = \"door\"", "through = \"window\"")).toThrow("there is no [openings.window]"); expect(await bad("node = \"C_table\"\nlabel = \"Screws\"", "node = \"C_shelf\"\nlabel = \"Screws\"")).toThrow("'C_shelf' is not a component"); });
