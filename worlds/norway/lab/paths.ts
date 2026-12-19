// The drive lab's one file of paths: where things lie on this Mac. Every script of worlds/norway/lab reads them from here.
// The worktree is found from this file's own place and the main checkout from git (the maps lie in its work/, which no worktree has),
// so no path of a worktree is written anywhere. SYNERGON_NORWAY_WORK says where the Norway work folder lies when it is elsewhere.
import { spawnSync } from "node:child_process"; import { dirname, isAbsolute, join, resolve } from "node:path";
/** This worktree. */
export const ROOT = join(import.meta.dir, "../../..");
/** The folder of the page's own files (worlds/norway). */
export const WORLD = join(ROOT, "worlds/norway");
/** The main checkout: the folder that holds the common `.git` of this worktree. */
const main = () => { const r = spawnSync("git", ["-C", ROOT, "rev-parse", "--git-common-dir"], { encoding: "utf8" }); if (r.status !== 0) throw new Error("paths.ts: git does not say where the main checkout is: " + r.stderr.trim()); const g = r.stdout.trim(); return dirname(isAbsolute(g) ? g : resolve(ROOT, g)); };
/** The Norway work folder: the maps and the height tiles lie in it, and are read where they lie (never copied). */
export const NORWAY_WORK = process.env.SYNERGON_NORWAY_WORK ?? join(main(), "work/anywhere-norway");
/** The maps the lab serves by name: the national map and the nine-place map (the same form, 146 MB), each a folder of `<region>.facts`, `.forest`, `edition.json`, `names.json`, `roads.bin`. */
export const MAPS: Record<string, string> = { national: join(NORWAY_WORK, "bake/norway"), nine: join(NORWAY_WORK, "bake/facts") };
/** The coarse height tiles (z0 to z12 of Norway, `z/x/y.webp`), for the page that wants no network. Near ground is then 9 m cells. */
export const COARSE_HEIGHTS = join(NORWAY_WORK, "downloads/22-coarse-norway"), COARSE_LEVEL = 12;
/** The public height service the released page uses (worlds/norway/public.json): the only address outside this Mac the page may reach. */
export const PUBLIC_HEIGHTS = "https://tiles.mapterhorn.com";
/** What the lab serves first: a map by name, and the heights from the public service. */
export const DEFAULT_MAP = "national", DEFAULT_PORT = 4180;
/** The folders whose files make the page's two scripts (everything the entries import, bar the tests); a change in any of them is a new build. */
export const SOURCES = [WORLD, join(ROOT, "packages/ground"), join(ROOT, "shared/street"), join(ROOT, "shared/pose.ts")];
/** What of the world's own folder is no source of the scripts: this folder, the bake, the tests. */
export const NOT_SOURCES = [join(WORLD, "lab"), join(WORLD, "bake")];
/** The library of this worktree, where the vehicle's asset is found by its role. */
export const ASSETS = join(ROOT, "assets");
