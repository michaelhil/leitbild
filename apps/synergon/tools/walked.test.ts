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
