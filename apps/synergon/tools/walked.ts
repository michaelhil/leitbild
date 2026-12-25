// Which components the three checks that walk them (links, move, drive) take in the whole check, before a release (24 December 2026): every one this
// release adds or changes against the live one, and three unlike ones. When it changes the page they share, or it cannot be told what is
// live, all of them are walked before it. All of them are walked after the release (`bun run check --walks`; the deploy prints it).
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { SIMULATIONS } from "../simulations/index.ts";
import { mainCheckout } from "./source.ts";
import { ROOT } from "./timeline.ts";

/** Two that are steered, one on wheels and one that flies, and one that is only opened and shut. Not the wheel loader: it has 33 joints to
 *  walk, and the short check drives it at every commit. */
export const UNLIKE = ["scout-ground-vehicle", "inspection-quadcopter", "motor-operated-gate-valve"];
const LIBRARY = "packages/components/src/";
/** What every component's page is made of, and the three checks themselves; in the library, all that is in no component's folder. */
const SHARED = /^(viewer\/(components?\.(css|html)|src\/(component-|drive[-.]))|shared\/|generator\/component-cards|tools\/component-(links|move|drive)-check|packages\/components\/src\/(?!common\/[^/]+\/))/;
/** The components with a file of their own among these: their model, their description in the library, their jobs, their simulation. Then the
 *  three. Null, and so every component, when one of the files is what all of them share. */
export function walked(changed: readonly string[], there = (id: string) => existsSync(join(ROOT, "assets", id, "component.toml")) || existsSync(join(ROOT, "../..", LIBRARY, "common", id, "component.toml"))): string[] | null {
  if (changed.some((f) => SHARED.test(f) && !f.endsWith(".test.ts"))) return null;
  const of = (file: string) => { if (file.startsWith(LIBRARY)) return [file.slice(LIBRARY.length).split("/")[1]!]; const [folder, name] = file.split("/"); return folder === "assets" || folder === "jobs" ? [name!] : folder === "simulations" ? Object.keys(SIMULATIONS).filter((id) => SIMULATIONS[id]!.name === name) : []; };
  return [...new Set([...changed.flatMap(of).filter(there), ...UNLIKE])];
}
/** The last `--walks`, for every worktree: what it was run on and all it found. The next release says it (tools/deploy.ts). */
export interface Walks { commit: string | null; finished: string; result: string; failed: string[] }
const walksFile = () => join(mainCheckout(), "work", "walks.json");
export function keepWalks(w: Walks, file = walksFile()) { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify(w, null, 1) + "\n"); }
export function walksSaid(live: string | undefined, file = walksFile()): string {
  let w: Walks; try { w = JSON.parse(readFileSync(file, "utf8")); } catch { return "every component's links, moves and driving: never walked on this computer (bun run check --walks --run-on)"; }
  const on = `${w.commit} (${w.finished})`, old = live && w.commit && !live.startsWith(w.commit) && !w.commit.startsWith(live) ? `; NOT walked since ${live.slice(0, 9)} went live (bun run check --walks --run-on)` : "";
  return `every component's links, moves and driving, walked on ${on}: ${w.result}${w.failed.map((f) => "\n      " + f).join("")}${old}`;
}
/** The commit that is live, by the kept copy of its release. */
export function liveRevision(dir = join(mainCheckout(), "work", "live-dist")): string | undefined { try { return String(JSON.parse(readFileSync(join(dir, "version.json"), "utf8")).revision); } catch { return undefined; } }
/** The files of Synergon, and by their path in the repository those of the component library, that differ from the kept copy of the live release (the main checkout's work/live-dist), or null when that cannot be told. */
export function changedSinceLive(dir = join(mainCheckout(), "work", "live-dist")): string[] | null {
  const revision = liveRevision(dir);
  if (!revision || !/^[0-9a-f]{7,40}$/.test(revision)) return null;
  const git = (...args: string[]) => spawnSync("git", args, { cwd: ROOT, encoding: "utf8" }), own = git("rev-parse", "--show-prefix").stdout.trim();
  const diff = git("diff", "--name-only", "--no-relative", revision, "--", ".", "../../packages/components");
  return diff.status === 0 ? diff.stdout.split("\n").filter(Boolean).map((f) => f.startsWith(own) ? f.slice(own.length) : f) : null;
}
