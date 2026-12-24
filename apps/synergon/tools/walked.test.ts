import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { SIMULATIONS } from "../simulations/index.ts";
import { ROOT } from "./timeline.ts";
import { changedSinceLive, UNLIKE, walked } from "./walked.ts";

test("before a release: every component with a changed model, job or simulation, and three unlike ones", async () => {
  expect(walked(["viewer/src/main.ts", "wiki/log.md"])).toEqual(UNLIKE);
  expect(walked(["assets/lead-coolant-pump/src/body.ts", "jobs/vital-battery/0-look.toml", "simulations/truck-hauling/model.ts", "assets/library.toml", "assets/gone-since/spec/rig.toml", "jobs/vital-battery/1.toml"]))
    .toEqual(["lead-coolant-pump", "vital-battery", "tipper-truck", ...UNLIKE]);
  for (const id of UNLIKE) expect(existsSync(join(ROOT, "assets", id, "component.toml"))).toBe(true);
  expect(await Promise.all(UNLIKE.map(async (id) => !!(await SIMULATIONS[id]!.load()).simulation.controls))).toEqual([true, true, false]);
});
test("without a copy of the live release nothing is said to be unchanged", () => expect(changedSinceLive(join(ROOT, "nowhere"))).toBeNull());
