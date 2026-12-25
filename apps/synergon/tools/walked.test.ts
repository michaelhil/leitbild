import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SIMULATIONS } from "../simulations/index.ts";
import { ROOT } from "./timeline.ts";
import { changedSinceLive, keepWalks, UNLIKE, walked, walksSaid } from "./walked.ts";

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
test("without a copy of the live release nothing is said to be unchanged", () => expect(changedSinceLive(join(ROOT, "nowhere"))).toBeNull());
test("the next release is told what the walks after the last one found, and when they were not run", () => {
  const dir = mkdtempSync(join(tmpdir(), "synergon-walks-")), file = join(dir, "work", "walks.json"), live = "abcdef0123456789";
  try {
    expect(walksSaid(live, file)).toContain("never walked");
    keepWalks({ commit: "abcdef012", finished: "then", result: "failed", failed: ["component move: 1 wrong", "  a-pump: nothing to touch"] }, file);
    expect(walksSaid(live, file)).toMatch(/failed\n +component move: 1 wrong\n +a-pump: nothing to touch$/);
    expect(walksSaid("fedcba9876", file)).toContain("NOT walked since fedcba987 went live");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
