// The lab's pairs: one batch of lab commands (./run.ts) against two versions of the page, and the pictures side by side by name.
//   bun worlds/norway/lab/pair.ts <batch> --before <git ref> --out <folder> [--map national|nine] [--heights public|kept] [--size 1280x800]
// <batch> is as for ./run.ts; "after" is this working copy, "before" is the ref, served from a detached worktree of it in a folder of its own with this
// checkout's dependencies linked. The two runs follow each other (one browser at a time), each by its own version of ./run.ts. Writes <n>-<name>-before.jpg,
// <n>-<name>-after.jpg (a picture only one run made is written alone) and pairs.json with both runs' results. The worktree and its folder are gone again
// when it ends, however it ends. A ref older than `lab.eye`, or one where this program did not yet lie in the folder it lies in now, is refused: a pair
// needs the same eye on both sides. The worktree is of the whole repository; the program is run from its own folder in it, with the installed packages
// of every workspace of this checkout linked in. Heavy: start it through the Mac's gate.
import { spawn } from "node:child_process"; import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { join, resolve } from "node:path";
import { flags } from "./flags.ts"; import { ROOT } from "./paths.ts"; import { checkOut, commitOf, fileAt, git, sure, type Version } from "./version.ts";

const USAGE = "bun worlds/norway/lab/pair.ts <batch as for run.ts> --before <git ref> --out <folder> [--map national|nine] [--heights public|kept] [--size 1280x800]";
const { opt, rest } = flags(USAGE, { values: ["--before", "--out", "--map", "--heights", "--size"] }), batch = rest[0], ref = opt("--before"), out = opt("--out") && resolve(opt("--out")!);
if (!batch || rest.length > 1 || !ref || !out) { console.error(USAGE); process.exit(2); }
const commit = commitOf(ref), has = /^ {2}eye: \{/m.test(fileAt(commit, "worlds/norway/lab/lab.ts"));
if (!has) { console.error(`${ref} (${commit.slice(0, 8)}) has no lab.eye here: it is older than the command a pair needs, or older than this program's move to the folder it lies in, so nothing was run. Use a later version.`); process.exit(1); }

const temp = mkdtempSync(join(tmpdir(), "synergon-pair-")); let children: ReturnType<typeof spawn>[] = [], version: Version | undefined;
/** Everything this run made, gone: its browsers, the worktree and the folder. Safe to call twice. */
function clean() { for (const c of children) c.kill("SIGTERM"); version?.remove(); rmSync(temp, { recursive: true, force: true }); }
for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.once(s, () => { clean(); process.exit(130); }); process.on("exit", clean);

/** One run of the batch by the run.ts of `root`, its pictures and run.json in `dir`; the exit code. */
const run = (root: string, dir: string) => new Promise<number>((done) => { const c = spawn(process.execPath, [join(root, "worlds/norway/lab/run.ts"), /\.(json|ts|js|mjs)$/.test(batch) && existsSync(resolve(batch)) ? resolve(batch) : batch, "--out", dir, ...["--map", "--heights", "--size"].flatMap((o) => opt(o) ? [o, opt(o)!] : [])], { cwd: root, stdio: ["ignore", "ignore", "inherit"] }); children.push(c); c.on("close", (code) => done(code ?? 1)); });
const report = (dir: string) => { try { return JSON.parse(readFileSync(join(dir, "run.json"), "utf8")); } catch { return undefined; } };
try {
  version = checkOut(commit);
  const dirs = { before: join(temp, "before-out"), after: join(temp, "after-out") }, code = { before: await run(version.root, dirs.before), after: await run(ROOT, dirs.after) };
  mkdirSync(out, { recursive: true }); const pictures: { picture: string; before?: string; after?: string }[] = [], names = (d: string) => existsSync(d) ? readdirSync(d).filter((f) => /^\d+-.*\.(jpg|png)$/.test(f)) : [];
  for (const file of [...new Set([...names(dirs.before), ...names(dirs.after)])].sort()) { const entry: { picture: string; before?: string; after?: string } = { picture: file }; for (const side of ["before", "after"] as const) if (existsSync(join(dirs[side], file))) { const to = file.replace(/\.(\w+)$/, `-${side}.$1`); copyFileSync(join(dirs[side], file), join(out, to)); entry[side] = to; } pictures.push(entry); }
  const failed = (r: { commands?: { failed?: string }[] } | undefined) => r?.commands?.filter((c) => c.failed).length ?? "no report";
  writeFileSync(join(out, "pairs.json"), JSON.stringify({ batch, before: { ref, commit }, after: { ref: "working copy", commit: sure(git("rev-parse", "HEAD"), "HEAD"), changes: sure(git("status", "--short"), "status").split("\n").filter(Boolean).length }, pictures, runs: { before: report(dirs.before) ?? { exit: code.before, note: "no run.json: the run did not finish" }, after: report(dirs.after) ?? { exit: code.after, note: "no run.json: the run did not finish" } } }, null, 2) + "\n");
  console.log(`${pictures.length} pictures to ${out}; commands failed: before ${failed(report(dirs.before))}, after ${failed(report(dirs.after))}`); if (code.before || code.after) process.exitCode = 1;
} finally { clean(); }
