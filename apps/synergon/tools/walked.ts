// Which components the three checks that walk them (links, move, drive) take in the whole check, before a release (24 December 2026): every one this
// release changes against the live one, and three unlike ones for what all pages share. All of them are walked after the release (`bun run
// check --walks`; the deploy prints it). In doubt all of them are walked before it.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SIMULATIONS } from "../simulations/index.ts";
import { mainCheckout } from "./source.ts";
import { ROOT } from "./timeline.ts";

/** Two that are steered, one on wheels and one that flies, and one that is only opened and shut. */
export const UNLIKE = ["wheel-loader", "inspection-quadcopter", "motor-operated-gate-valve"];
/** The components with a file of their own among these: their model, their jobs, their simulation. Then the three. */
export function walked(changed: readonly string[], there = (id: string) => existsSync(join(ROOT, "assets", id, "component.toml"))): string[] {
  const of = (file: string) => { const [folder, name] = file.split("/"); return folder === "assets" || folder === "jobs" ? [name!] : folder === "simulations" ? Object.keys(SIMULATIONS).filter((id) => SIMULATIONS[id]!.name === name) : []; };
  return [...new Set([...changed.flatMap(of).filter(there), ...UNLIKE])];
}
/** The files of Synergon that differ from the kept copy of the live release (the main checkout's work/live-dist), or null when that cannot be told. */
export function changedSinceLive(dir = join(mainCheckout(), "work", "live-dist")): string[] | null {
  let revision: unknown; try { revision = JSON.parse(readFileSync(join(dir, "version.json"), "utf8")).revision; } catch { return null; }
  if (typeof revision !== "string" || !/^[0-9a-f]{7,40}$/.test(revision)) return null;
  const git = spawnSync("git", ["diff", "--name-only", "--relative", revision, "--", "."], { cwd: ROOT, encoding: "utf8" });
  return git.status === 0 ? git.stdout.split("\n").filter(Boolean) : null;
}
