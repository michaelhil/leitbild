// Records what the engine of an earlier commit does in every cell of the README's table "A unit and the hands", for the cells marked as
// they were: test/hands-table.origin.json, which test/hands-table.test.ts holds this engine to. Nothing is typed by hand.
//   bun tools/hands-table.ts <commit>      e.g. bun tools/hands-table.ts d0bcf2192
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { INPUTS, play, STATES } from "../test/table.ts";

const ref = process.argv[2]; if (!ref) throw new Error("which commit? bun tools/hands-table.ts <commit>");
const here = join(import.meta.dir, ".."), git = (...a: string[]) => { const r = Bun.spawnSync(["git", "-C", here, ...a]); if (!r.success) throw new Error(r.stderr.toString()); return r.stdout.toString(); };
const commit = git("rev-parse", ref).trim(), dir = mkdtempSync(join(tmpdir(), "street-")), src = join(dir, "src"); mkdirSync(src);
try {
  for (const f of git("ls-tree", "--name-only", commit, "src/").trim().split("\n")) writeFileSync(join(dir, f), git("show", `${commit}:packages/street/${f}`));
  const E = await import(join(src, "index.ts")), cells: Record<string, ReturnType<typeof play>> = {};
  for (const s of STATES) for (const i of INPUTS) cells[`${s} | ${i}`] = play(E, s, i);
  writeFileSync(join(here, "test/hands-table.origin.json"), JSON.stringify({ commit, cells }, null, 1) + "\n");
  console.log(`${Object.keys(cells).length} cells of ${commit.slice(0, 9)} recorded`);
} finally { rmSync(dir, { recursive: true, force: true }); }
