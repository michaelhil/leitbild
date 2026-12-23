// A model does not change for visitors because another computer built it. The mathematics of Windows and of a Mac differ in the last digit, so the
// same sources give a few triangles more or fewer (22 of 37 models on 2026-12-22): the same shape, another digest, a new edition. So a model whose
// sources are those of the live release is taken from the kept copy of that release (the main checkout's work/live-dist, tools/deploy.ts), byte for
// byte; every other one is built here. The lifted view beside it is always made here. In doubt a model counts as changed.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { releaseInventory } from "../server/room-installed.ts";
import { ROOT } from "./timeline.ts";
import { mainCheckout } from "./source.ts";

interface Live { dir: string; revision: string; releases: Map<string, string> }
/** The live release's version.json: its commit, and the digest of each edition ("desk@1"). */
function live(dir = join(mainCheckout(), "work", "live-dist")): Live | undefined {
  const file = join(dir, "version.json"); if (!existsSync(file)) return;
  const v = JSON.parse(readFileSync(file, "utf8")) as { revision: string; server: { releases: { id: string; digest: string }[] } };
  return { dir, revision: v.revision, releases: new Map(v.server.releases.map((r) => [r.id.split("#")[0]!, r.digest])) };
}
const git = (...args: string[]) => spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });

/** Everything a model is made from: its parameters, spec, sources and textures, every code file they and the generator use (as the bundler
 *  follows them), and the version of Bun; with a package from node_modules among them, the lock file too. Not generator/lift.ts: it writes only
 *  the lifted view, after the model. */
async function sources(asset: string, paramsDir: string, specDir: string) {
  const src = join(ROOT, "assets", asset, "src"), entries = [join(ROOT, "generator", "build.ts"), ...readdirSync(src).filter((f) => f.endsWith(".ts")).map((f) => join(src, f))];
  const made = await Bun.build({ entrypoints: entries, target: "bun", root: ROOT, metafile: true } as Bun.BuildConfig) as Bun.BuildOutput & { metafile: { inputs: Record<string, unknown> } };
  if (!made.success) throw new Error(`${asset}: its sources cannot be followed: ${made.logs.join("\n")}`);
  const files = Object.keys(made.metafile.inputs).map((f) => resolve(f)), lost = files.find((f) => !existsSync(f)); if (lost) throw new Error(`${asset}: ${lost} is among its sources and not there`);
  const packages = files.some((f) => f.includes("node_modules"));
  return [paramsDir, specDir, src, join(ROOT, "assets", asset, "textures"), ...files.filter((f) => !f.includes("node_modules") && basename(f) !== "lift.ts"), join(ROOT, "..", "..", ".bun-version"), ...(packages ? [join(ROOT, "..", "..", "bun.lock")] : [])].filter((f) => existsSync(f));
}

/** `dir` holds a build of the edition `name` ("desk@1"). Puts the live model and its manifest in place of it when its sources have not changed
 *  since the live release; otherwise says why the one built here stays. */
export async function keepLive(o: { asset: string; version: string; paramsDir: string; specDir: string }, dir: string, copy?: string): Promise<{ kept: true } | { kept: false; why: string }> {
  const built = (why: string) => ({ kept: false as const, why }), name = o.asset + "@" + o.version, l = live(copy); if (!l) return built("no copy of the live release is kept here");
  const digest = l.releases.get(name); if (!digest) return built("new");
  if (git("cat-file", "-e", l.revision + "^{commit}").status !== 0) return built(`the live release's commit ${l.revision} is not in this repository`);
  const from = await sources(o.asset, o.paramsDir, o.specDir), diff = git("diff", "--name-only", l.revision, "--", ...from), more = git("ls-files", "--others", "--exclude-standard", "--", ...from);
  if (diff.status !== 0 || more.status !== 0) throw new Error(`${name}: git cannot compare its sources with ${l.revision}: ${diff.stderr || more.stderr}`);
  const changed = [...diff.stdout.split("\n"), ...more.stdout.split("\n")].filter(Boolean); if (changed.length) return built(`changed: ${changed.slice(0, 3).join(", ")}${changed.length > 3 ? ` and ${changed.length - 3} more` : ""}`);

  const at = join(l.dir, "server", "library", digest), files = new Map((readdirSync(at, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).map((f) => { const p = join(f.parentPath, f.name); return [p.slice(at.length + 1).replaceAll("\\", "/"), readFileSync(p)] as const; }));
  if (releaseInventory(files).digest !== digest) throw new Error(`${name}: the kept copy of the live release is damaged: ${at} does not have the digest of its name`);
  const model = files.get("model.glb")!, manifest = files.get("manifest.json")!, told = JSON.parse(manifest.toString()) as { glb: { sha256: string }; light?: { file: string } }, light = files.get("light.glb");
  if (told.light && !light) return built("its lighter version is not in the live release");
  const here = join(dir, o.asset + ".manifest.json"), was = (JSON.parse(readFileSync(here, "utf8")) as typeof told).glb.sha256;
  writeFileSync(join(dir, o.asset + ".glb"), model); writeFileSync(here, manifest); if (told.light) writeFileSync(join(dir, told.light.file), light!);
  const lifted = join(dir, "lifted", o.asset, "build.toml"); writeFileSync(lifted, readFileSync(lifted, "utf8").replaceAll(was, told.glb.sha256));
  return { kept: true };
}

/** One line for a release: how many of its models are those of the live release, and which are not. */
export function modelsLine(version: { server?: { releases: { id: string; digest: string }[] } }, copy?: string): string {
  const l = live(copy), all = version.server?.releases ?? []; if (!l) return `models: ${all.length} built here; no copy of the live release is kept here to take any from`;
  const other = all.filter((r) => l.releases.get(r.id.split("#")[0]!) !== r.digest).map((r) => r.id.split("#")[0]!);
  return `models: ${all.length - other.length} are the live ones, byte for byte (${l.revision}); ${other.length ? `${other.length} built here: ${other.join(", ")}` : "none built here"}`;
}
