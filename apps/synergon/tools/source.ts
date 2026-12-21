// What this program is made from, as git has it. The program may be a repository of its own or a folder of a larger one, beside
// other programs: where it lies is asked of git, never assumed. Its revision, "nothing is uncommitted" and the tree a check's
// receipt names are all about the program's own files, so that a change to another program there says nothing about this one.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { ROOT } from "./timeline.ts";

const ask = (root: string, args: string[], o: { env?: Record<string, string>; input?: string } = {}) => {
  const r = spawnSync("git", ["-C", root, ...args], { encoding: "utf8", input: o.input, env: { ...process.env, ...o.env }, maxBuffer: 64 * 1024 * 1024 });
  return r.status === 0 ? r.stdout : null;
};
/** The files of a repository's top that decide what any program in it is built from. */
const SHARED = ["package.json", "bun.lock", "bunfig.toml", ".bun-version"];

export interface Place {
  /** the repository's top folder, and the program's folder in it ("" when the program is the whole repository) */
  top: string; folder: string;
  /** what the program is made from, from the top: everything; or its folder, the packages of the repository it uses, SHARED */
  files: string[];
}
/** The packages of the repository that a program uses, and those that they use: their folders under packages/. */
function packagesOf(root: string, top: string): string[] {
  const dir = join(top, "packages"), read = (d: string) => JSON.parse(readFileSync(join(d, "package.json"), "utf8")) as { name?: string; dependencies?: object; devDependencies?: object };
  const named = new Map(existsSync(dir) ? readdirSync(dir).filter((f) => existsSync(join(dir, f, "package.json"))).map((f) => [read(join(dir, f)).name, f]) : []), found = new Set<string>();
  const uses = (d: string) => { const p = read(d); for (const name of Object.keys({ ...p.dependencies, ...p.devDependencies })) { const f = named.get(name); if (f && !found.has(f)) { found.add(f); uses(join(dir, f)); } } };
  uses(root);
  return [...found].sort().map((f) => "packages/" + f);
}
/** Where the program lies, or null when its files are in no repository (an export, also one lying inside another repository). */
export function placeOf(root = ROOT): Place | null {
  const top = ask(root, ["rev-parse", "--show-toplevel"])?.trim(), folder = ask(root, ["rev-parse", "--show-prefix"])?.trim().replace(/\/$/, "");
  if (!top || folder === undefined) return null;
  if (!folder) return { top, folder, files: ["."] };
  if (ask(root, ["ls-files", "--error-unmatch", "--", "package.json"]) === null) return null;
  return { top, folder, files: [folder, ...packagesOf(root, top), ...SHARED.filter((f) => existsSync(join(top, f)))] };
}
/** The last commit that changed the program's own files (short form), or null without one: what a release is named by, so that a
 *  commit of another program after this one's whole check neither renames nor voids what that check built. */
export function sourceCommit(root = ROOT): string | null {
  const p = placeOf(root), full = p && ask(p.top, ["log", "-1", "--format=%H", "HEAD", "--", ...p.files])?.trim();
  return full ? ask(p!.top, ["rev-parse", "--short", full])?.trim() || null : null;
}
/** The lines of `git status --porcelain` about the program's own files; none without a repository. */
export function uncommitted(root = ROOT): string[] {
  const p = placeOf(root);
  return p ? (ask(p.top, ["status", "--porcelain", "--", ...p.files]) ?? "").split("\n").filter(Boolean) : [];
}
/** The git tree of the program's own files: as the commit has them, or as they are `now`, with changed and new files and
 *  without ignored ones. The two are the same when nothing is uncommitted; of a program that is the whole repository it is the
 *  commit's own tree. Made in a temporary index and object store: the repository is not touched. */
export function sourceTree(of: "commit" | "now", root = ROOT): string | null {
  const p = placeOf(root), objects = p && ask(root, ["rev-parse", "--path-format=absolute", "--git-path", "objects"])?.trim();
  if (!p || !objects) return null;
  const dir = mkdtempSync(join(tmpdir(), "synergon-tree-"));
  try {
    mkdirSync(join(dir, "objects"));
    const env = { GIT_INDEX_FILE: join(dir, "index"), GIT_OBJECT_DIRECTORY: join(dir, "objects"), GIT_ALTERNATE_OBJECT_DIRECTORIES: objects };
    const committed = ask(p.top, ["ls-tree", "-r", "-z", "HEAD", "--", ...p.files.map((f) => f === "." ? "./" : f)]);
    if (committed && ask(p.top, ["update-index", "-z", "--index-info"], { env, input: committed }) === null) return null;
    if (of === "now" && ask(p.top, ["add", "-A", "--", ...p.files], { env }) === null) return null;
    return ask(p.top, ["write-tree"], { env })?.trim() || null;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
/** The program's folder in the main checkout: what all worktrees share lies there and nowhere else (work/: the maps, the live
 *  dist/; private/: the photographs, the private word list). A program in no repository is its own main checkout. */
export function mainCheckout(root = ROOT): string {
  const p = placeOf(root), common = p && ask(root, ["rev-parse", "--path-format=absolute", "--git-common-dir"])?.trim();
  return p && common ? join(dirname(common), p.folder) : root;
}
