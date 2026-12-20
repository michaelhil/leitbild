import { expect, test } from "bun:test"; import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
import { PAGE } from "../release.ts"; import { README, written } from "./table.ts";

test("the README's settings table is the settings' own", async () => { const t = await Bun.file(README).text(); expect(written(t)).toBe(t); });

test("the released page holds nothing of the lab", async () => {
  const out = mkdtempSync(join(tmpdir(), "norway-lab-release-")); try {
    // built by its own process, as tools/dist.ts builds it: Bun.build inside the test runner does not find ../../shared/pose.ts (Bun 1.4.0)
    const made = Bun.spawnSync(["bun", join(import.meta.dir, "../release.ts"), out]); expect(made.exitCode, made.stderr.toString()).toBe(0); const dir = join(out, PAGE), files = readdirSync(dir); expect(files.length).toBeGreaterThanOrEqual(3);
    for (const f of files) { const s = readFileSync(join(dir, f), "utf8"); for (const w of ["norway-lab", "window.lab", "drive lab"]) expect([f, s.includes(w)]).toEqual([f, false]); }
  } finally { rmSync(out, { recursive: true, force: true }); }
}, 60_000);
