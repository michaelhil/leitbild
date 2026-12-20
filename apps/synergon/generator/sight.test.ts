// Work done through openings on a second component, made here: a cupboard with an opening in front and one behind, four screws on a table
// inside it, a lid over them and a post between them. And work in the open on a third, a stand with two rows of jars, one behind the other.
// From their specs to what is in sight, against lines of sight worked out by hand.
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
import { verdict } from "../viewer/src/component-reach.ts";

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

// ---- in the open: somebody stands on the floor at x = 0 and looks along +x; the front row stands from 0.1 to 0.4 m, the rear one, a step
// higher, from 0.5 to 0.8 m with its lids at 1.1 m; two knobs lie on the lids, 0.65 m in
async function jars({ front = .8, over = "over = \"C_front\"\n", lids = "1.1", box = "", stand = `stand = ["0", "0", "0"]\non = "floor"\n`, frontFirst = false } = {}) {
  const dir = join(root, String(n++)), out = join(dir, "build"); for (const d of ["spec", "params", "src", "build"]) mkdirSync(join(dir, d), { recursive: true });
  writeFileSync(join(dir, "src/body.ts"), `const at = (c, x, y, z) => c.kit.part("metal_dark", c.kit.place(c.kit.box(x[1] - x[0], y[1] - y[0], z[1] - z[0]), [(x[0] + x[1]) / 2, (y[0] + y[1]) / 2, z[0]]));
export const components = { C_front: (c) => [at(c, [.1, .4], [-.6, .6], [.2, ${front}])], C_rear: (c) => [at(c, [.5, .8], [-.6, .6], [.5, 1.1])], C_box: (c) => [at(c, ${box || "[2, 2.1], [0, .1], [0, .1]"})] };`);
  writeFileSync(join(dir, "params/body.toml"), `[jars]\nknob = { value = 0.65, unit = "m", range = 0.02, class = "assumed", basis = "by_eye", tier = "layout", evidence = "made up" }\nway = { value = [[0, 0, 0.5]], unit = "m", class = "assumed", basis = "by_eye", tier = "layout", evidence = "made up" }\n`);
  writeFileSync(join(dir, "spec/rig.toml"), `asset = "jars"\ntitle = "Jars"\ngroups = ["body"]\n[nodes.C_jars]\nlabel = "Jars"\nassembly = true\n${[["C_front", "Front row"], ["C_rear", "Rear row"], ["C_box", "Box"]].map(([id, label]) => `[nodes.${id}]\nparent = "C_jars"\nlabel = "${label}"\ngroup = "body"\n`).join("")}`
    + `[ways]\n${(frontFirst ? ["C_front", "C_rear"] : ["C_rear"]).map((id) => `${id} = { moves = "jars.way" }\n`).join("")}[work.rear_knobs]\nnode = "C_rear"\nlabel = "Knobs of the rear row"\nthings = "knobs"\npoints = [["jars.knob", "-0.1", "${lids}"], ["jars.knob", "0.1", "${lids}"]]\n${stand}${over}[joints]\n[motion]\n`);
  const spec = loadSpec(join(dir, "spec")), params = loadParams(join(dir, "params"), spec.groups), asm = await assemble(spec, params, { srcDir: join(dir, "src") }); if (asm.errors.length) throw new Error(asm.errors.join("\n"));
  writeFileSync(join(out, "jars.glb"), writeGlb(asm.root, paletteOf(spec), {}, {}).bytes); writeFileSync(join(out, "jars.manifest.json"), JSON.stringify({ components: asm.components, joints: asm.joints, ways: asm.ways }));
  const w = sighted(asm.work, out, "jars")[0]!; return { w, wrong: misplaced([w], out, "jars"), of: scan(w)[0]!.of, said: verdict(w, scan(w)) };
}
test("in the open: what is reached over is measured from the model, and the knobs are in sight from where a line drawn by hand clears it", async () => {
  const { w, wrong, of, said } = await jars({ front: 1.25 }); expect(wrong).toEqual([]); expect(w.range).toBeCloseTo(.02, 6); expect(w.sight.over).toEqual({ height: 1.25, depth: .4 });
  // the line to a knob passes the far edge of the front row, 0.4 of the 0.655 m in, above 1.25 m
  for (let z = 1.43; z < 1.8; z += .01) { const clears = (e: number) => e + (1.1 - e) * .405 / .655 > 1.25; if (clears(z - .002) === clears(z + .002)) expect([z, inSight(w, z, [0])]).toEqual([z, clears(z) ? 3 : 0]); }
  expect(of.map((a) => [a.sight, a.sees])).toEqual([["no", 0], ["yes", 2]]); expect(said[0]).toBe("Standing upright on the floor, the small woman sees none of the 2 knobs, the tall man sees all 2 knobs.");
});
test("in the open: who reaches it over the front row and by how much; once that row is away, further", async () => {
  const over = await jars({ front: 1.25 }), low = await jars(), away = await jars({ front: 1.25, frontFirst: true }), none = await jars({ over: "" }), best = (x: typeof over) => x.of.map((a) => a.best.short);
  expect(away.w.sight.over).toBeUndefined(); expect(away.of[0]!.sight).toBe("yes"); expect(best(away)).toEqual(best(none)); for (const i of [0, 1]) { expect(best(over)[i]!).toBeGreaterThan(best(low)[i]!); expect(best(low)[i]!).toBeGreaterThanOrEqual(best(none)[i]!); }
  expect(low.of.map((a) => a.reach)).toEqual(["yes", "yes"]); expect(low.said[1]).toMatch(/^By hand, over the front row: the small woman reaches all 2, leaning forward, with \d+ cm to spare; the tall man reaches all 2, leaning forward, with \d+ cm to spare\.$/);
  const far = await jars({ stand: `stand = ["-0.6", "0", "0"]\non = "floor"\n` }); expect(far.of.map((a) => a.reach)).toEqual(["no", "no"]); expect(far.said[1]).toContain(`the small woman's arm is ${Math.round(far.of[0]!.best.short * 100)} cm too short`);
});
test("in the open: a knob that is not on its part, or not behind what is reached over, a place that is taken and a deck under the feet are told apart", async () => {
  expect((await jars({ lids: "1.15" })).wrong).toEqual([1, 2].map((k) => `rear-knobs: point ${k} is not on C_rear`));
  expect((await jars({ box: "[.1, .9], [-.6, .6], [1.2, 1.3]", over: "over = \"C_box\"\n" })).wrong).toEqual([1, 2].map((k) => `rear-knobs: point ${k} is neither behind C_box nor above it`));
  const taken = await jars({ box: "[-.25, -.1], [-.1, .1], [0, .5]" }); expect(taken.wrong).toEqual(["rear-knobs: no room to stand: something of the model is in the way up to 0.50 m above the floor"]); expect(taken.said).toEqual(["There is no room to stand here: the model is in the way.", ""]);
  const deck = await jars({ box: "[-.8, 0], [-.5, .5], [.2, .3]", stand: `stand = ["0", "0", "0.3"]\non = "deck"\n` }); expect(deck.wrong).toEqual([]); expect(deck.of.map((a) => a.sight)).toEqual(["yes", "yes"]); expect(deck.said[0]).toContain("on the deck, both see all 2 knobs");
});
test("in the open: a spec that says too little or two things at once is refused", async () => {
  const refused = async (o: Parameters<typeof jars>[0]) => jars(o).then(() => "", (e: Error) => e.message);
  expect(await refused({ stand: "", over: "" })).toContain("through an opening (through) or in the open (stand), one of the two"); expect(await refused({ stand: `stand = ["0", "0"]\non = "floor"\n` })).toContain("stand is the place [x, y, z]"); expect(await refused({ stand: `stand = ["0", "0", "0"]\n` })).toContain("on says in a word");
  expect(await refused({ over: "over = \"C_middle\"\n" })).toContain("'C_middle' is not a component"); expect(await refused({ over: "count = \"4\"\n" })).toContain("a list of [x, y, z], or count, radius and height"); expect(await refused({ stand: `stand = ["jars.knob", "0", "0"]\non = "floor"\n` })).toContain("somebody has to stand before them");
});
