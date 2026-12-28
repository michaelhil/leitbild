// Which components the three checks that walk them (links, move, drive) take in the whole check, before a release (24 December 2026): every one this
// release adds or changes against the live one, and three unlike ones. When it changes the page they share, or it cannot be told what is
// live, all of them are walked before it. All of them are walked after the release (`bun run check --walks`; the deploy prints it).
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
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
/** What no component's model check reads: the worlds, the wiki, what a release is made with, the instructions for agents and any other text
 *  for readers; and a test file, which its suite runs. */
const NOT_MODELS = /^(worlds|wiki|deploy|\.claude)\/|\.test\.ts$|\.md$/;
/** What runs a model check: the check itself, and the two programs it starts for one, by name (tools/walked.test.ts holds the list against check.ts). */
export const MODEL_PROGRAMS = ["tools/check.ts", "tools/edition.ts", "generator/build.ts"];
/** The program files a model check can load: all that those reach by their imports. The server's and the tools' folders hold many files of
 *  other checks and of the platform; one of those that no model check can load is not read by one. */
let reached: Set<string> | null = null;
export function loadedByModels(file: string): boolean {
  if (!reached) {
    const scan = new Bun.Transpiler({ loader: "ts" }), seen = new Set<string>(), queue = MODEL_PROGRAMS.map((f) => join(ROOT, f));
    for (let f; (f = queue.pop());) {
      if (seen.has(f) || f.includes("node_modules") || !/\.tsx?$/.test(f)) continue;
      seen.add(f);
      for (const { path } of scan.scanImports(readFileSync(f, "utf8"))) try { queue.push(Bun.resolveSync(path, dirname(f))); } catch { /* not a file of ours */ }
    }
    reached = new Set([...seen].map((f) => relative(ROOT, f).split(sep).join("/")));
  }
  return reached.has(file);
}
/** The components whose own model checks (the rows `asset <id>` of tools/check.ts) a whole check runs before a release, by the rule the walks
 *  have (the owner's yes of 27 December 2026): every one with a changed file of its own, and the three unlike ones. All of them after the
 *  release (`bun run check --walks`). Null, and so every component, when a changed file is anything else: what is neither one
 *  component's own nor named above may be read by every model check (the generator, shared/, the viewer, the tools and the server's files
 *  it loads, the component package, the install). The first asset's own model checks are in every run. */
export function modelChecked(changed: readonly string[], has = (id: string) => existsSync(join(ROOT, "assets", id, "spec", "rig.toml")), other = (id: string) => existsSync(join(ROOT, "assets", id)), loaded = loadedByModels): string[] | null {
  const own = (file: string) => { const [, folder, name] = /^(?:packages\/components\/src\/common|(assets|jobs|simulations))\/([^/]+)\/./.exec(file) ?? []; if (!name) return null; const ids = folder === "simulations" ? Object.keys(SIMULATIONS).filter((id) => SIMULATIONS[id]!.name === name) : [name]; return ids.length ? ids : null; };
  const ids: string[] = [];
  // (a folder of assets/ that holds no model, the people's bodies, is nobody's own)
  for (const file of changed) { const its = own(file); if (its && !(file.startsWith("assets/") && !has(its[0]!) && other(its[0]!))) ids.push(...its); else if (!NOT_MODELS.test(file) && !(/^(server|tools)\/.+\.ts$/.test(file) && !loaded(file))) return null; }
  return [...new Set([...ids.filter(has), ...UNLIKE])];
}
/** The changed files that every model check may read: why a run takes every component's. */
export const readByAllModels = (changed: readonly string[]) => changed.filter((file) => modelChecked([file]) === null);
/** The last `--walks`, for every worktree: what it was run on and all it found. The next release says it (tools/deploy.ts).
 *  `models`: how many components' model checks that run held; none before 27 December 2026. */
export interface Walks { commit: string | null; finished: string; result: string; failed: string[]; models?: number }
const walksFile = () => join(mainCheckout(), "work", "walks.json");
export function keepWalks(w: Walks, file = walksFile()) { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify(w, null, 1) + "\n"); }
export function walksSaid(live: string | undefined, file = walksFile()): string {
  let w: Walks; try { w = JSON.parse(readFileSync(file, "utf8")); } catch { return "every component's links, moves, driving and model checks: never walked on this computer (bun run check --walks --run-on)"; }
  const on = `${w.commit} (${w.finished})`, old = live && w.commit && !live.startsWith(w.commit) && !w.commit.startsWith(live) ? `; NOT walked since ${live.slice(0, 9)} went live (bun run check --walks --run-on)` : "";
  const models = w.models ? ` and ${w.models} components' model checks` : old ? "" : " (the model checks of every component were NOT in that run: bun run check --walks --run-on)";
  return `every component's links, moves and driving${models}, walked on ${on}: ${w.result}${w.failed.map((f) => "\n      " + f).join("")}${old}`;
}
/** The commit that is live, by the kept copy of its release. */
export function liveRevision(dir = join(mainCheckout(), "work", "live-dist")): string | undefined { try { return String(JSON.parse(readFileSync(join(dir, "version.json"), "utf8")).revision); } catch { return undefined; } }
/** The files of Synergon, and by their path in the repository those of the component library, that differ from the kept copy of the live release (the main checkout's work/live-dist), or null when that cannot be told. */
export function changedSinceLive(dir = join(mainCheckout(), "work", "live-dist")): string[] | null {
  const revision = liveRevision(dir);
  if (!revision || !/^[0-9a-f]{7,40}$/.test(revision)) return null;
  const git = (...args: string[]) => spawnSync("git", args, { cwd: ROOT, encoding: "utf8" }), own = git("rev-parse", "--show-prefix").stdout.trim();
  // (the three files of the install lie at the repository's root: they come back by that name, as Synergon's own package.json does)
  const diff = git("diff", "--name-only", "--no-relative", revision, "--", ".", "../../packages/components", "../../bun.lock", "../../package.json", "../../.bun-version");
  return diff.status === 0 ? diff.stdout.split("\n").filter(Boolean).map((f) => f.startsWith(own) ? f.slice(own.length) : f) : null;
}

// `bun tools/walked.ts`: what a whole check of this folder would take and leave out before a release, against the live one. Runs nothing.
if (import.meta.main) {
  const live = liveRevision(), changed = changedSinceLive(), few = (l: readonly string[]) => `${l.slice(0, 5).join(", ")}${l.length > 5 ? ` and ${l.length - 5} more` : ""}`;
  if (!changed) { console.log(`it cannot be told what is live (${live ?? "no kept copy of the live release"}): a whole check takes every component, in the walks and in the model checks`); process.exit(0); }
  const all = readdirSync(join(ROOT, "assets")).filter((id) => id !== "rig-b" && existsSync(join(ROOT, "assets", id, "spec", "rig.toml"))).sort(), walks = walked(changed), models = modelChecked(changed);
  console.log(`against the live ${live}: ${changed.length} changed file(s)`);
  console.log(walks ? `the walks take ${walks.length}: ${walks.join(", ")}` : `the walks take every component: what their pages share has changed`);
  console.log(models ? `the model checks take ${all.filter((id) => models.includes(id)).length} of ${all.length} components: ${all.filter((id) => models.includes(id)).join(", ")}\nleft out, ${all.filter((id) => !models.includes(id)).length}: this release changes no file of theirs, nor anything all model checks read`
    : `the model checks take all ${all.length} components: every model check may read ${few(readByAllModels(changed))}`);
  console.log("after the release, every component: bun run check --walks --run-on");
}
