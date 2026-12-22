// An earlier version of this program, to run beside the working copy: a detached worktree of a git ref in a folder of its own, with the installed
// packages of every workspace of this checkout linked in (no install), gone again by remove(). Used by ./pair.ts (pictures) and ./time.ts --against
// (timings). Heavy, a whole checkout of the repository: their callers go through the Mac's gate.
import { spawnSync } from "node:child_process"; import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
import { placeOf } from "../../../tools/source.ts"; import { ROOT } from "./paths.ts";

export const git = (...a: string[]) => spawnSync("git", ["-C", ROOT, ...a], { encoding: "utf8" });
export const sure = (r: ReturnType<typeof git>, what: string) => { if (r.status !== 0) throw new Error(`${what}: ${r.stderr.trim() || r.stdout.trim()}`); return r.stdout.trim(); };
/** The commit a ref names, or an error that says there is none. */
export const commitOf = (ref: string) => sure(git("rev-parse", "--verify", ref + "^{commit}"), `no such version "${ref}"`);
/** A file of this program (its path from the program's folder) as it was in a commit; "" where it was not there. */
export const fileAt = (commit: string, path: string) => git("show", `${commit}:./${path}`).stdout;

/** The repository's top folder and every workspace its package.json names: where installed packages may lie. */
const workspaces = (top: string) => { let globs: string[] = []; try { globs = JSON.parse(readFileSync(join(top, "package.json"), "utf8")).workspaces ?? []; } catch { /* none */ } return [".", ...globs.flatMap((g) => [...new Bun.Glob(g).scanSync({ cwd: top, onlyFiles: false })])]; };

export interface Version { commit: string; /** This program's folder in the worktree. */ root: string; /** The worktree, git's note of it and its folder, gone. Safe to call twice. */ remove: () => void }

export function checkOut(commit: string): Version {
  const place = placeOf(ROOT); if (!place) throw new Error(`${ROOT} is not in a git repository`);
  const temp = mkdtempSync(join(tmpdir(), "synergon-version-")), tree = join(temp, "tree"), links: string[] = []; let added = false;
  // the links go first, each by itself, so that nothing that empties the worktree can follow one into this checkout's packages
  const remove = () => { while (links.length) unlinkSync(links.pop()!); if (added) { git("worktree", "remove", "--force", tree); git("worktree", "prune"); added = false; } rmSync(temp, { recursive: true, force: true }); };
  try {
    sure(git("worktree", "add", "--detach", tree, commit), `the worktree of ${commit.slice(0, 9)}`); added = true;
    for (const w of workspaces(place.top)) if (existsSync(join(place.top, w, "node_modules")) && existsSync(join(tree, w)) && !existsSync(join(tree, w, "node_modules"))) { const link = join(tree, w, "node_modules"); symlinkSync(join(place.top, w, "node_modules"), link, "junction"); links.push(link); }   // "junction": the folder link Windows makes without special rights; no other system reads it
  } catch (e) { remove(); throw e; }
  return { commit, root: join(tree, place.folder), remove };
}
