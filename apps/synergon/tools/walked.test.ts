import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SIMULATIONS } from "../simulations/index.ts";
import { ROOT } from "./timeline.ts";
import { changedSinceLive, keepWalks, loadedByModels, MODEL_PROGRAMS, modelChecked, readByAllModels, UNLIKE, walked, walksSaid } from "./walked.ts";

test("before a release: every component with a changed model, job or simulation, and three unlike ones", async () => {
  expect(walked(["viewer/src/main.ts", "wiki/log.md"])).toEqual(UNLIKE);
  expect(walked(["assets/lead-coolant-pump/src/body.ts", "jobs/vital-battery/0-look.toml", "simulations/truck-hauling/model.ts", "assets/library.toml", "assets/gone-since/spec/rig.toml", "jobs/vital-battery/1.toml"]))
    .toEqual(["lead-coolant-pump", "vital-battery", "tipper-truck", ...UNLIKE]);
  for (const id of UNLIKE) expect(existsSync(join(ROOT, "assets", id, "component.toml"))).toBe(true);
  expect(await Promise.all(UNLIKE.map(async (id) => !!(await SIMULATIONS[id]!.load()).simulation.controls))).toEqual([true, true, false]);
});
test("before a release: a component by its description in the shared library, and one that is new", () => {
  expect(walked(["packages/components/src/common/electric-regional-train/component.toml"])).toEqual(["electric-regional-train", ...UNLIKE]);
  expect(walked(["assets/quite-new/component.toml"], (id) => id === "quite-new")).toEqual(["quite-new", ...UNLIKE]);
});
test("before a release: every component when what their pages share has changed", () => {
  for (const f of ["viewer/src/component-view.ts", "viewer/src/component-app.ts", "viewer/src/component-move.ts", "viewer/src/drive.css", "viewer/component.css", "shared/pose.ts", "generator/component-cards.ts", "tools/component-links-check.ts", "packages/components/src/reader.ts", "packages/components/src/common/library.toml"])
    expect([f, walked(["jobs/vital-battery/1.toml", f])]).toEqual([f, null]);
  for (const f of ["viewer/src/component-cut.test.ts", "viewer/components/bookcase.e0d419fef160.webp", "packages/components/tests/corpus.test.ts"]) expect(walked([f])).toEqual(UNLIKE);
});
test("before a release: the model checks of every component with a changed file of its own, and of the three unlike ones", () => {
  for (const id of UNLIKE) expect(existsSync(join(ROOT, "assets", id, "spec", "rig.toml"))).toBe(true);
  // the worlds, the wiki, what a release is made with, texts for readers and a test file are read by no model check
  expect(modelChecked(["worlds/norway/drive.ts", "wiki/log.md", "deploy/setup-server.sh", "CLAUDE.md", "README.md", ".claude/skills/a/SKILL.md", "server/room-api.test.ts", "tools/gate.test.ts", "packages/components/tests/corpus.test.ts"])).toEqual(UNLIKE);
  expect(modelChecked(["assets/lead-coolant-pump/src/body.ts", "assets/lead-coolant-pump/params/main.toml", "jobs/vital-battery/0-look.toml", "simulations/truck-hauling/model.ts", "packages/components/src/common/electric-regional-train/component.toml", "assets/gone-since/spec/rig.toml", "wiki/log.md"]))
    .toEqual(["lead-coolant-pump", "vital-battery", "tipper-truck", "electric-regional-train", ...UNLIKE]);
  // one that is new has a model; one without a model of its own has no such check
  expect(modelChecked(["assets/quite-new/spec/rig.toml", "packages/components/src/common/only-described/component.toml"], (id) => id === "quite-new", () => false)).toEqual(["quite-new", ...UNLIKE]);
});
test("before a release: every component's model checks when a changed file is anything else, known or not", () => {
  for (const f of ["generator/build.ts", "shared/pose.ts", "viewer/src/main.ts", "tools/check.ts", "tools/gate.ts", "tools/render.ts", "tools/edition.ts", "tools/clearance.ts", "tools/glb_inspect.py", "server/room-library.ts", "server/live-apps.json", "server/quite-new.ts", "packages/bar/input.ts", "scenes/office.json", "assets/library.toml", "assets/manikin/params/body.toml", "jobs/card.ts",
    "simulations/index.ts", "simulations/layouts/a.ts", "packages/components/src/reader.ts", "packages/components/src/common/library.toml", "packages/components/package.json", "package.json", "bun.lock", ".bun-version", "tsconfig.json", "a-new-folder/x.ts"]) {
    expect([f, modelChecked(["assets/lead-coolant-pump/src/body.ts", f], undefined, undefined, (file) => file === "server/quite-new.ts" || loadedByModels(file))]).toEqual([f, null]);
    if (f !== "server/quite-new.ts") expect(readByAllModels(["wiki/log.md", f, "assets/lead-coolant-pump/src/body.ts"])).toEqual([f]);
  }
});
test("before a release: a file of the server or of the tools that no model check can load is not read by one", () => {
  // other checks' programs, the release tool, the public server
  const others = ["tools/deploy.ts", "tools/component-drive-check.ts", "tools/room-people-check.ts", "tools/dist.ts", "server/room-public.ts"];
  for (const f of others) expect([f, existsSync(join(ROOT, f)), loadedByModels(f)]).toEqual([f, true, false]);
  expect(modelChecked([...others, "assets/lead-coolant-pump/src/body.ts"])).toEqual(["lead-coolant-pump", ...UNLIKE]);
  // the check starts some programs by name: each is one a model check runs, or known to be another row's
  const started = [...readFileSync(join(ROOT, "tools", "check.ts"), "utf8").matchAll(/join\(ROOT, "(tools|generator|server)", "([\w.-]+\.ts)"\)/g)].map((m) => `${m[1]}/${m[2]}`);
  expect([...new Set(started)].filter((f) => !MODEL_PROGRAMS.includes(f)).sort()).toEqual(["server/room-public.ts", "tools/cards.ts", "tools/dist.ts", "tools/drive-sound.test.ts"]);
  for (const f of MODEL_PROGRAMS) expect([f, loadedByModels(f)]).toEqual([f, true]);
});
test("without a copy of the live release nothing is said to be unchanged", () => expect(changedSinceLive(join(ROOT, "nowhere"))).toBeNull());
test("the next release is told what the walks after the last one found, and when they were not run", () => {
  const dir = mkdtempSync(join(tmpdir(), "synergon-walks-")), file = join(dir, "work", "walks.json"), live = "abcdef0123456789";
  try {
    expect(walksSaid(live, file)).toContain("never walked");
    keepWalks({ commit: "abcdef012", finished: "then", result: "failed", failed: ["component move: 1 wrong", "  a-pump: nothing to touch"] }, file);
    expect(walksSaid(live, file)).toMatch(/failed\n +component move: 1 wrong\n +a-pump: nothing to touch$/);
    expect(walksSaid("fedcba9876", file)).toContain("NOT walked since fedcba987 went live");
    // a run from before the model checks were in it says so, until the next one
    expect(walksSaid(live, file)).toContain("driving (the model checks of every component were NOT in that run: bun run check --walks --run-on), walked on");
    keepWalks({ commit: "abcdef012", finished: "then", result: "passed", failed: [], models: 131 }, file);
    expect(walksSaid(live, file)).toBe("every component's links, moves and driving and 131 components' model checks, walked on abcdef012 (then): passed");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
