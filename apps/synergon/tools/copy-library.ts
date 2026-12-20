// Copies what Synergon takes from Leitbild, the master: the component package (shared/components), the plant simulation's component
// types (shared/plant-types) and the street engine's code (shared/street, from packages/street: its src and README). Each copy records its
// commit and digest in copied-from.json; tools/check.ts holds it against them. Copies are never edited here.
//
//   bun tools/copy-library.ts <a clean Leitbild checkout> [library | street]   (both when left out)
//
// The street engine may come from another checkout than the library, at its own commit (until it has landed on Leitbild's main, nothing
// that uses it is released: coordinator, 18 December).
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { ROOT } from "./timeline.ts";

export const COPIES = ["shared/components", "shared/plant-types", "shared/street"] as const;
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");
/** The files of a copy (no copied-from.json, no dot-files) and their digest: sha256 of the lines "<sha256 of the file>  <path>", sorted by path. */
export function digested(dir: string): { files: string[]; digest: string } {
  const files = (readdirSync(dir, { recursive: true }) as string[]).filter((f) => f !== "copied-from.json" && !f.split("/").some((p) => p.startsWith(".")) && statSync(join(dir, f)).isFile()).sort();
  return { files, digest: sha(files.map((f) => sha(readFileSync(join(dir, f))) + "  " + f).join("\n")) };
}

if (import.meta.main) {
  const from = process.argv[2]; if (!from) throw new Error("which Leitbild checkout? bun tools/copy-library.ts <folder>");
  const git = (...a: string[]) => { const r = Bun.spawnSync(["git", "-C", from, ...a]); if (!r.success) throw new Error(r.stderr.toString()); return r.stdout.toString().trim(); };
  const which = process.argv[3] ?? "both"; if (!/^(both|library|street)$/.test(which)) throw new Error("library, street or nothing (both)");
  const commit = git("rev-parse", "HEAD"), [parts, plant, street] = COPIES.map((d) => join(ROOT, d)) as [string, string, string], record = (d: string) => { const { files, digest } = digested(d); writeFileSync(join(d, "copied-from.json"), JSON.stringify({ commit, sha256: digest }) + "\n"); console.log(`${basename(dirname(d))}/${basename(d)}: ${files.length} files`); };
  if (which !== "library") {
    if (git("status", "--porcelain", "--", "packages/street")) throw new Error("commit the street engine in " + from + " first");
    rmSync(street, { recursive: true, force: true }); mkdirSync(street, { recursive: true }); cpSync(join(from, "packages/street/src"), join(street, "src"), { recursive: true, filter: (f) => !/\.DS_Store/.test(f) }); cpSync(join(from, "packages/street/README.md"), join(street, "README.md")); record(street);
  }
  if (which === "street") process.exit(0);
  const LIBRARY = "apps/world/src/plugins/process-plant/library"; if (git("status", "--porcelain", "--", "packages/components", LIBRARY)) throw new Error("commit the library in " + from + " first");
  for (const d of [parts, plant]) { rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true }); }
  cpSync(join(from, "packages/components"), parts, { recursive: true, filter: (f) => !/node_modules|\.DS_Store|packages\/components\/(package|tsconfig)\.json$/.test(f) });
  // a type the solver knows by its kind; a whole plant is none
  for (const id of readdirSync(join(from, LIBRARY))) { const at = join(from, LIBRARY, id), file = join(at, "component.toml"); if (!existsSync(file) || !/process-plant = \{ kind = "/.test(readFileSync(file, "utf8"))) continue;
    for (const f of readdirSync(at).filter((x) => x.endsWith(".toml"))) { mkdirSync(join(plant, id), { recursive: true }); cpSync(join(at, f), join(plant, id, f)); } }
  for (const d of [parts, plant]) record(d);
}
