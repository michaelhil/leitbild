// bun run check [--fast [--part <k>/<n>]] [--worlds] [--short [--asset <id>]] [--walks] [--build <name>] [--asset <id>]
// --asset <id> checks a further asset (assets/<id>/): the asset's own checks only (types, kit, parameters, build, determinism,
// independent reader, names, coverage, left/right, geometry, validator, motion, poses, budget, banned words, literals, and the
// two browser checks). The platform's checks (server, people, deploy, scene pages) belong to the default run.
// Runs every check of the build brief (section 10) and exits non-zero if one fails.
// --fast skips the checks that need the headless browser (projection self-test, frame rate) and dist/.
// --part <k>/<n>, only with --fast: one part of its rows (tools/gate.ts partOf). GitHub runs all n at once, each on a machine of its own, because
// one machine no longer ends within the run's 40 minutes (25 December 2026). The first asset's own model checks and the editions run in every part.
// --worlds: the short check for a commit ON A BRANCH that touches only worlds/norway, packages/ground, the street engine (the house's packages/street) and shared/pose.ts (the owner's
// rule of 19 December 2026). Seven rows that exist anyway, a fixed selection, nothing worked out from the changed files: the type check, the tests of
// shared (pose.ts), every asset's component.toml against the component package, the scan for banned names, the unit tests of the ground, of
// Norway, and the Norway page (built alone, not from dist/). A partial run: its receipt never counts for a release or a push to
// main, as with --fast and --asset; both keep the whole check. What other commits on a branch need is in CLAUDE.md.
// --short: the check of every other commit ON A BRANCH (the owner's decision of 19 December 2026): a fixed list of rows that exist anyway (SHORT below),
// nothing worked out from the changed files. The first asset's own model checks and its browser check, the editions, every unit suite, the
// type check, the cheap rows, the Norway page (built alone, as with --worlds), the regenerated files, and in each of the three browser checks
// that walk every component only the first component that check would take (its own --first). Left out: the 32 further assets, the setup
// script, what reads dist/, and the scene page's browser checks. Each --asset <id> adds the row of that asset (its whole part of the gate,
// as in a whole run); --asset may be given more than once. A partial run like --worlds: its receipt never counts for a release or a push to main.
// The three browser checks that walk every component take in a whole run only those this release changes and three unlike ones (tools/walked.ts).
// The further assets' own model checks (the rows `asset <id>`) likewise, since 27 December 2026: the receipt names those left out.
// --walks: all of them, every component, and every asset's model checks: the run after a release. Its receipt never counts for one.
// `bun tools/walked.ts` says what a whole run of this folder would take and leave out, and runs nothing.
// --no-wait: say who runs a check on this Mac and exit (75) instead of waiting for it.
// --run-on: run every row even after a failure, and report every failure in one run (a release train's check: if two changes
// broke something, one run shows both). Without it the run stops at its first failure and its receipt names the rows not run.
//
// Side by side: the asset's own model checks run first (parameters to light version and numbers in source, about 2 s: the build they make is
// read by the suites and the browser checks). Then the rows, each as soon as what it needs has run (the editions, dist/), in lanes (tools/gate.ts
// runRows): first, alone, the two that write in this folder or read all of it; then one browser check beside one of the rest, each unit
// suite of a partial run spread over three processes by Bun (a roomy machine, tools/gate.ts ROOMY: two suites beside three pages, each suite over six
// processes); at the end, with nothing beside them, the rows that judge by the clock. Within a lane: what others
// need, the quick ones, then the longest first (inOrder), by the times of the newest whole run. At the first failure no row
// starts, those under way are ended and count as not run, unless --run-on. --short and --worlds run beside other work.
//
// Around the checks (tools/gate.ts): one check at a time on this Mac (--worlds beside any; on a roomy machine two --short of two folders); a
// temporary folder of the run's own, removed at its end with whatever its tests left there; `caffeinate -i` while it runs; every tool has a time limit
// that is a safety net and says what hung; a whole run builds dist/ and checks that one; and it leaves a receipt in
// work/check-receipts/ (files, versions, every result and its time, power, sleeps, the rows not run), which `bun run deploy`
// ships against: a release runs no check of its own.
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, realpathSync, statSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { AsyncLocalStorage } from "node:async_hooks";
import { availableParallelism, tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { inflateRawSync } from "node:zlib";
import { createRequire } from "node:module";
import { ROOT, timeline } from "./timeline.ts";
import { build } from "../generator/build.ts";
import { leftOut } from "../generator/light.ts";
import { loadSpec, NAME_PATTERN } from "../generator/assemble.ts";
import { nodesFromGlb, worldFrames } from "../shared/kinematics.ts";
import { leaders, poseFromRest, withFollowers, type JointValue, type Trs } from "../shared/pose.ts";
import { matFromQuat } from "../shared/math.ts";
import type { Manifest } from "../shared/manifest.ts";
import { python3, WINDOWS } from "./unix.ts";
import { distDigest, endTools, holdLock, inOrder, lastSeconds, partialRun, partOf, powerSource, ROOMY, runRows, runTool, sleepsSince, stayAwake, versions, writeReceipt, type CheckReceipt, type Ran, type Row } from "./gate.ts";
import { placeOf, sourceTree, uncommitted } from "./source.ts";
import { findChrome } from "./render.ts";
import { changedSinceLive, keepWalks, liveRevision, modelChecked, readByAllModels, walked } from "./walked.ts";

const args = process.argv.slice(2), opt = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
// --short keeps the first asset as the run's own: each of its --asset options names a further asset whose row is added (`added`)
// (--walks is run as --short is, with its own list of rows)
const walks = args.includes("--walks"), fast = args.includes("--fast"), short = args.includes("--short") || walks, buildFolder = opt("--build") ?? process.env.SYNERGON_BUILD_DIR, asset = (short ? undefined : opt("--asset")) ?? "rig-b", own = asset !== "rig-b", added = short ? [...new Set(args.flatMap((a, i) => a === "--asset" ? [args[i + 1] ?? ""] : []))] : [];
// --nested: this run is one asset's part of the default gate (the caller has done the type check, kit tests and word scan)
const nested = args.includes("--nested"), runOn = args.includes("--run-on"), worlds = args.includes("--worlds");
if (worlds && (own || buildFolder || nested)) { console.error("--worlds is a run of its own: not with --asset, --build or --nested"); process.exit(2); }
if (short && (fast || buildFolder || nested || worlds)) { console.error("--short and --walks are runs of their own: not with --fast, --build, --nested or --worlds"); process.exit(2); }
const partText = args.includes("--part") ? opt("--part") ?? "" : null, partMatch = /^([1-9]\d*)\/([1-9]\d*)$/.exec(partText ?? ""), share = partMatch ? { k: Number(partMatch[1]), n: Number(partMatch[2]) } : null;
if (partText !== null && (!share || share.k > share.n || !fast || own || buildFolder || nested || worlds)) { console.error("--part <k>/<n> (1/4 to 4/4, say) goes with --fast, and not with --asset, --build, --nested or --worlds"); process.exit(2); }
for (const a of added) if (!a || a.startsWith("--") || a === asset || !existsSync(join(ROOT, "assets", a, "spec", "rig.toml"))) { console.error(`--short --asset <id> adds the row of a further asset (assets/<id>/spec/rig.toml); ${a && !a.startsWith("--") ? a : "a missing value"} is not one${a === asset ? " (the first asset is in every run)" : ""}`); process.exit(2); }
/** The rows of --worlds, by name. */
const WORLDS = ["types", "shared", "components", "banned words", "ground", "norway", "norway page (built alone)"];
/** The browser checks that walk every component of the library: in --short each takes only the first component it would check (`--first`),
 *  under a name of its own, so that its receipt says what ran and its time is never taken for the whole row's (the same for the Norway page built alone),
 *  and with an estimate of its own, in seconds (the passing --short receipt of 20 December 2026): a partial run's receipt is never read for
 *  times, so without these the sample would be ordered by the whole row's time and run near the end. */
const FIRST: Record<string, number> = { "component links": 28, "component move": 10, "component drive": 71 }, SAMPLED = " (first component)";
/** Browser checks that judge by the clock: a second viewer must follow within 2 s; a returning visitor must never see the first look, which is
 *  a matter of 0.1 s; a machine must have moved so far half a second after a key. On a busy Mac they fail (20 December 2026). The one
 *  machine of a short run is driven in its lane. */
const CLOCK = ["live screen content", "shader programs", "component drive"];
/** The rows of --short, by name (and `asset <id>` for --asset <id>). Every unit suite, every row under about 25 s that needs neither dist/
 *  nor the scene page, and dist/ itself: a bundle that cannot be built was found only by a whole run (25 December 2026); of the browser checks the first asset's own and the three above, on one component each. */
const SHORT = walks ? ["editions", "component cards", ...Object.keys(FIRST)] : ["editions", "component cards", "dist", "types", "kit tests", "server options", "shared", "tools", "drive sound", "jobs", "simulations", "server", "public server", "ground", "norway", "viewer", "norway page (built alone)", "components", "banned words",
  "releases", "wiki lint", "run-time parameters", "manikin packages", "generated files", "projection self-test", ...Object.keys(FIRST).map((n) => n + SAMPLED)];
// read by server/room-library.ts when it is first imported: set before anything can import it (only that asset's editions)
// (an asset's part of the default gate, --nested, keeps what its caller set)
if (!nested) { if (own) process.env.SYNERGON_ASSET = asset; else delete process.env.SYNERGON_ASSET; }
/** The row at the end that measures frame rates again (16). */
const AGAIN = "frame rates again";
const BUDGET = { triangles: 150000, bytes: 4_000_000, primitives: 80, fps: 55 };   // the toolkit's defaults; a spec's [budget] replaces them for its asset
const t0 = performance.now();
/** Who reports: a row, several of which run side by side, or the run itself; `at`: its last result, from which the next one's seconds count. */
const here = new AsyncLocalStorage<{ row: string; at: number }>(), run = { row: "", at: performance.now() };
/** The rows ended before their end because another failed: what they still say is about the ending, not about the files. */
const cut = new Set<string>();
let failures = 0, warnings = 0, lock: Awaited<ReturnType<typeof holdLock>> | null = null, runDir = "";
const results: CheckReceipt["checks"] = [], found: string[] = [];
const report = (ok: boolean | "warn", name: string, summary: string, details: string[] = []) => {
  const by = here.getStore() ?? run; if (cut.has(by.row)) return;
  if (ok === false) failures++; if (ok === "warn") warnings++;
  results.push({ name, result: ok === true ? "ok" : ok === "warn" ? "warn" : "FAIL", summary, seconds: Math.round((performance.now() - by.at) / 10) / 100 }); by.at = performance.now();
  lock?.note(`after '${name}'`);
  console.log(`${ok === true ? "ok  " : ok === "warn" ? "warn" : "FAIL"} ${name}: ${summary}`);
  if (ok === false) found.push(`${name}: ${summary}`, ...details.slice(0, 15).map((d) => "  " + d.trim()));
  for (const d of details.slice(0, 15)) console.log("       " + d);
  if (details.length > 15) console.log(`       … and ${details.length - 15} more`);
};
/** Time limits: safety nets at several times the usual duration, never speed limits (the Mac may be busy). A single test: its own
 *  limit where the code gives one, else a minute instead of Bun's 5 s. */
const TEST_MS = 60_000, TOOL_MS = 600_000, BROWSER_MS = process.env.CI ? 1_080_000 : 600_000;
/** A machine with fewer than eight cores (a CI runner) runs one row at a time, as every machine did until 20 December 2026. */
const wide = availableParallelism() >= 8;
// In a partial run three processes a suite, each keeping what it has loaded from file to file, as one process does. Every one of them loads the
// whole library: the server suite holds 5.6 GB then, the kit tests 6.7 GB. A whole run would gain nothing by it: with one process a suite all
// suites end before the browser rows do (20 December 2026).
// A roomy machine has the memory for six, and a whole run gains by them there, as three pages run at once.
const bunTest = (...paths: string[]) => runTool(["bun", "test", `--timeout=${TEST_MS}`, ...(ROOMY || wide && !complete ? [`--parallel=${ROOMY ? 6 : 3}`, "--no-isolate"] : []), ...paths], { limitMs: TOOL_MS });
const lines = (r: Ran) => r.out.split("\n").filter((l) => l.trim());
/** What to print for a tool that failed: what hung first, if anything did. */
const why = (r: Ran, rest: string[]) => [...(r.hung ? [r.hung] : []), ...rest];
/** The rows after the asset's own model checks, run at the end of this file (tools/gate.ts inOrder, runRows). `needs`: the rows whose
 *  results this one reads (the editions: SYNERGON_EDITIONS; dist: the dist/ of these files); `estimate`: seconds, used only while no
 *  receipt has the row's time; `reports`: the result names its time is found under (default its name); `lane`: where it runs. */
const rows: (Row & { run: () => Promise<void> })[] = [], notRun: string[] = [];
const row = (name: string, o: Omit<Row, "name">, work: () => Promise<void> | void) => { if ((worlds && !WORLDS.includes(name)) || (short && !SHORT.includes(name) && !(walks && (name.startsWith("asset ") || name === AGAIN)) && !added.some((a) => name === `asset ${a}` || name === AGAIN))) return; rows.push({ name, ...o, run: () => here.run({ row: name, at: performance.now() }, async () => { await work(); }) }); };

/** The end of every run: the rows, side by side; at the first failure the rest do not run, unless --run-on. Then the last line. */
async function runAll(): Promise<never> {
  const known = lastSeconds();
  const seconds = (r: Row) => { const s = (r.reports ?? [r.name]).map((n) => known.get(n)).filter((x): x is number => Number.isFinite(x)); return s.length ? s.reduce((a, b) => a + b, 0) : r.estimate; };
  // One suite beside one page. With two browser lanes, or two of tests, four whole runs failed: most rows took two to four times as long and some
  // ran into their limits (20 December 2026). Why was not measured; the Mac has 16 GB and had put 2 to 3 GB of memory on its disk.
  const lanes = ROOMY ? { tests: 2, browser: 3 } : { tests: 1, browser: 1 };
  if (!wide) for (const r of rows) if (r.lane === "browser") r.lane = "tests";
  const mine = share ? partOf(rows, share.k, share.n) : rows;
  if (share) console.log(`part ${share.k} of ${share.n}: ${mine.length} of ${rows.length} rows run here (${mine.map((r) => r.name).join(", ")}); the others run in the other parts`);
  notRun.push(...await runRows(inOrder(mine, seconds), { runOn, failed: () => failures > 0, lanes: wide ? lanes : { tests: 1, browser: 0 }, stop: (names) => { for (const n of names) cut.add(n); endTools(); } }));
  return finish();
}

// ---- 0. the run itself (an asset's part of the gate, --nested, belongs to the run that started it) ------------------------------
const complete = !own && !buildFolder && !partialRun(args);
let receipt: CheckReceipt | null = null;
if (!nested) {
  // --worlds writes nothing that another check reads (the page is built into a folder of its own): it waits for nobody.
  try { if (!worlds) lock = await holdLock({ command: `bun run check ${args.filter((a) => a !== "--no-wait").join(" ")}`.trim(), waitMs: args.includes("--no-wait") ? 0 : undefined }); }
  catch (e: any) { console.error(e.message); process.exit(75); }
  stayAwake();
  // (macOS gives a folder of its own whose path is so long that a browser's socket in a folder below it would not open)
  runDir = realpathSync(mkdtempSync(join(process.platform === "darwin" ? "/tmp" : tmpdir(), "synergon-check-")));
  for (const name of ["TMPDIR", "TEMP", "TMP"]) process.env[name] = runDir;
  const power = powerSource(), started = Date.now();
  let chrome: string | null = null; try { chrome = findChrome(); } catch { /* the browser checks will say so */ }
  receipt = { format: 1, result: "aborted", complete, commit: spawnSync("git", ["-C", ROOT, "rev-parse", "--short", "HEAD"], { encoding: "utf8" }).stdout?.trim() || null, tree: sourceTree("now"), treeAtEnd: null,
    command: ["check", ...args].join(" "), started: new Date(started).toISOString(), finished: "", seconds: 0, versions: versions(chrome), power: { start: power, end: "" }, sleeps: [], timingsVoid: false, checks: results, notRun, runOn, dist: null };
  console.log(`check of ${receipt.commit ?? "no commit"}, tree ${receipt.tree?.slice(0, 12) ?? "none"}; ${power}; ${receipt.versions.chrome}`);
  run.at = performance.now();
}
/** Ends the run: the sleeps, the receipt, the last line. */
function finish(result?: "aborted"): never {
  const seconds = (performance.now() - t0) / 1000;
  if (receipt) {
    const r = receipt, end = Date.now(); receipt = null;
    r.sleeps = sleepsSince(Date.parse(r.started)); r.timingsVoid = r.sleeps.length > 0; r.power.end = powerSource();
    if (r.sleeps.length) report("warn", "sleep", `the Mac slept ${r.sleeps.length} time(s) during this run: every time in it is void, and a time limit may have failed for that alone`, r.sleeps.map((s) => `${s.from} to ${s.until}: ${s.why}`));
    if (r.power.start !== r.power.end) console.log(`power: ${r.power.start} at the start, ${r.power.end} at the end`);
    r.treeAtEnd = sourceTree("now"); r.result = result ?? (failures ? "failed" : "passed"); r.finished = new Date(end).toISOString(); r.seconds = Math.round((end - Date.parse(r.started)) / 100) / 10;
    if (r.treeAtEnd !== r.tree) console.log("files changed while the check ran: its receipt is not good for a release");
    console.log(`receipt: ${relative(ROOT, writeReceipt(r))}`);
    if (walks) keepWalks({ commit: r.commit, finished: r.finished, result: r.result, failed: found, models: rows.filter((x) => x.name.startsWith("asset ")).length });
  }
  // Windows removes no file that a program a test left behind still holds open: then the folder stays
  if (runDir) try { rmSync(runDir, { recursive: true, force: true }); } catch (e) { if (!WINDOWS) throw e; }
  if (notRun.length) console.log(`stopped at the first failure: ${notRun.length} row(s) did not run (${notRun.join(", ")}). Fix it and run again, or run every row with --run-on`);
  console.log(`${result ? "CHECK STOPPED" : failures ? "CHECK FAILED" : "all checks passed"}: ${failures} failure(s), ${warnings} warning(s), ${seconds.toFixed(1)} s`);
  timeline(failures || result ? "check failed" : "check", seconds, `${failures} failures, ${warnings} warnings${fast ? ", fast" : ""}${share ? `, part ${share.k} of ${share.n}` : ""}${worlds ? ", worlds" : ""}${walks ? ", walks" : short ? `, short${added.length ? ` with asset ${added.join(", ")}` : ""}` : ""}${buildFolder ? `, build folder ${buildFolder}` : ""}${own ? `, asset ${asset}` : ""}${result ? ", stopped" : ""}`);
  process.exit(failures || result ? 1 : 0);
}
for (const [s, n] of [["SIGHUP", 1], ["SIGINT", 2], ["SIGTERM", 15]] as const) process.on(s, () => { endTools(); console.log(`stopped by ${s}`); process.exitCode = 128 + n; finish("aborted"); });
process.on("uncaughtException", (e) => { endTools(); console.error(e); report(false, "check", String(e?.message ?? e)); finish("aborted"); });
process.on("unhandledRejection", (e: any) => { endTools(); console.error(e); report(false, "check", String(e?.message ?? e)); finish("aborted"); });

const glob = (pattern: string) => new RegExp("^" + pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$");

// ---- 0b. every edition of the room library, built once from source into a fresh folder of this run. loadRoomLibrary copies from there
// (server/room-library.ts), in the tests, the browser checks and dist alike, instead of building all of them some fifty times. What
// must be built afresh does not read it: the asset's own build, its second build (determinism) and generator/lift.test.ts.
// With --asset only that asset's editions, here and in the kit tests (SYNERGON_ASSET, read by server/room-library.ts); never without.
if (!nested) row("editions", { estimate: 100 }, async () => {
  const { toBuild } = await import("../server/room-library.ts"), left = toBuild.map((e) => e.asset + "@" + e.version), wrong: string[] = [], here: string[] = [];
  const dir = mkdtempSync(join(runDir, "editions-"));
  await Promise.all(Array.from({ length: ROOMY ? 10 : wide ? 4 : 1 }, async () => {
    for (let e; !wrong.length && (e = left.shift());) { const r = await runTool(["bun", join(ROOT, "tools", "edition.ts"), e, join(dir, e)], { limitMs: TOOL_MS }); if (!r.ok) wrong.push(...why(r, lines(r))); here.push(...lines(r).filter((l) => l.startsWith("built here: ")).map((l) => l.slice(12))); }
  }));
  if (wrong.length) { report(false, "editions", wrong[0]!, wrong.slice(1)); finish("aborted"); }
  process.env.SYNERGON_EDITIONS = dir;
  report(true, "editions", `${toBuild.length} for this run, each built from source; ${toBuild.length - here.length} of them unchanged since the live release, whose own model takes the place of the one built`, here);
});
// every component's card, made once from those editions: each of some thirty test files and twenty pages made all of them again, half a minute
// each (26 December 2026). generator/component-cards.test.ts, in the kit tests, does not wait for them and makes its own.
if (!nested && !own) row("component cards", { needs: ["editions"], estimate: 30 }, async () => {
  const file = join(runDir, "cards.json"), r = await runTool(["bun", join(ROOT, "tools", "cards.ts"), file], { limitMs: TOOL_MS });
  if (r.ok) process.env.SYNERGON_CARDS = file;
  report(r.ok, "component cards", r.ok ? `${lines(r).at(-1)} for this run, made from its editions` : "the cards cannot be made", r.ok ? [] : why(r, lines(r)));
});

// ---- 1. type check ---------------------------------------------------------------------------------
if (!nested) row("types", { estimate: 12 }, async () => {
  const r = await runTool([join(ROOT, "node_modules", ".bin", "tsc"), "--noEmit", "-p", ROOT], { limitMs: TOOL_MS });
  report(r.ok, "types", r.ok ? "tsc --noEmit clean (generator, shared, server, viewer, tools, asset sources)" : `${lines(r).filter((l) => l.includes("error TS")).length} type error(s)`, r.ok ? [] : why(r, lines(r)));
});

// the kit tests read the run's editions where they do not build afresh (server/room-library.ts buildEdition); they ran after them before
if (!nested) row("kit tests", { needs: ["editions"], estimate: 325 }, async () => {
  const r = await bunTest(join(ROOT, "generator")), out = lines(r);
  report(r.ok, "kit tests", r.ok ? (out.find((l) => /^\s*\d+ pass\b/.test(l)) ?? "").trim() + " (known-answer tests of the geometry kit, expressions and pose function; every edition's lifted view against its build" + (own ? `; of the library only ${asset})` : ")") : "bun test generator failed", r.ok ? [] : why(r, out.filter((l) => /fail|error|expect/i.test(l))));
});

// the server must never show error pages with code to visitors (R3b F4; security review S10)
if (!own) row("server options", { estimate: 0.1 }, () => {
  // the public entry (server/room-public.ts), bundled by dist as server/server.js
  const src = readFileSync(join(ROOT, "server", "room-public.ts"), "utf8"), at = src.indexOf("Bun.serve({"), serve = at < 0 ? "" : src.slice(at, at + 600);
  const ok = serve.includes("development: false") && !/development:\s*true/.test(src);
  report(ok, "server options", ok ? "server/room-public.ts passes development: false to Bun.serve" : "server/room-public.ts must pass development: false to Bun.serve (no error pages with code)");
});
// the setup script's harness (deploy/setup-server.sh against a stand-in host; about 9 s, no root, no network)
if (!own) row("setup script", { estimate: 24 }, async () => {
  if (WINDOWS) { report("warn", "setup script", "left out on Windows, which lacks zip: the script is for the Linux server, and GitHub runs this test at every push"); return; }
  const r = await runTool(["bash", join(ROOT, "tools", "deploy-tests", "setup-server.test.sh")], { limitMs: TOOL_MS }), out = lines(r);
  report(r.ok, "setup script", (out.find((l) => /^setup-server.sh test: \d+ passed/.test(l)) ?? "no summary").replace(/ \(logs in .*\)$/, "") + " (check, apply, undo, probe, restore after a hang-up or a closed output)", r.ok ? [] : why(r, out.filter((l) => l.includes("FAIL") || l.includes("log> "))));
});

// ---- 2b. shared code, server, tools and viewer: unit tests and, for the server, tests over real HTTP.
// Rows run after the asset's own model checks wherever they are defined: these tests read the built asset (assets/<asset>/build/),
// which a fresh checkout does not have (the first automatic deploy with them failed for that reason, 2026-11-24). Each with its
// estimate in seconds (the receipt of 19 December 2026; jobs, simulations, server and the kit tests above: GitHub's run of 25 December 2026,
// because --part shares the rows out by them) and whether it reads the run's editions: true where its test files reach
// server/room-library.ts or serve the room (jobs, simulations, server, tools) or read one edition (shared); the others do not.
if (!own) for (const [name, dir, what, estimate, editions] of [
  ["shared", "shared", "a person's look, body and postures, argument schemas, posed frames against an independent computation, the cabling layer's routes, lengths and fill; the component library's corpus; the scene form's rules and its view", 3, true],
  ["tools", `tools/gate.test.ts tools/source.test.ts tools/serve-port.test.ts tools/live-apps.test.ts tools/banned.test.ts tools/drive-input.test.ts tools/clearance.test.ts${fast ? "" : " tools/browser-lifeline.test.ts tools/component-run.test.ts tools/scene-form.test.ts"}`, `the gate itself: lock, time limits, sleeps, receipt, the rule for going back a release; what the program is made of and where its main checkout is; one server per port; the contract probe against stand-in answers; a maker's name only inside a link; what hands ask of a driven machine, one device at a time; where parts of a model touch${fast ? "" : "; no Chrome outlives its tool; every editing command gives the scene it is known to give, and its undo takes it back"}`, 19, true],
  ["jobs", "./jobs", "the mistakes a maintenance planner planted in a job are refused; those the check cannot see are listed", 10, true],
  ["simulations", "./simulations", "a pump against two measured trips of a plant, its energy account, its step size, values that cannot be", 160, true],
  ["server", "server", "scenes and sessions over HTTP and MCP (the contract with Leitbild, one test per request and refusal), edit tokens, undo, people and their reports, live content, cabling, the viewing check, housekeeping, a scene read with the library of today and the floor datum of every shipped release; the public server's limits and guards, streams, release switch", 250, true],
  ["ground", "packages/ground", "the ground of Norway: our reader of height tiles against the files' own contents, places to the last bit, heights across the edges of tiles; the module reads nothing but itself", 3, false],
  ["norway", "worlds/norway", "squares of Norway: what the maps know of one comes back as it was packed, an area cut into squares loses nothing, a place has one municipality whichever square asks; the kind of place by the frozen rules", 0.5, false],
  ["viewer", "viewer/src packages/bar", "reconnect rules: backoff, one resync, wakes, no reconnect after disconnect (Leitbild's cases); the scene address, the edit link and the recent list; the person's crease weights and pore pattern equal their reference implementations", 4.7, false],
] as const) row(name, { needs: name === "jobs" ? ["editions", "component cards"] : editions ? ["editions"] : [], estimate, lane: name === "tools" && !fast ? "browser" : "tests" }, async () => {
  const r = await bunTest(...dir.split(" ").map((d) => join(ROOT, d)), ...(name === "server" ? [`--path-ignore-patterns=**/${PUBLIC_SERVER_TEST}`] : [])), out = lines(r);
  report(r.ok, name, r.ok ? `${(out.find((l) => /^\s*\d+ pass\b/.test(l)) ?? "").trim()} (${what})` : `bun test ${dir} failed`, r.ok ? [] : why(r, out.filter((l) => /\(fail\)|error|expect/i.test(l))));
});
// The public server as a process (server/room-public.test.ts): its limits count per minute and per hour, and each test gives its own
// servers 60 s. Beside the other rows (a load of 12 to 15) it failed three whole runs of three on 22 December 2026, a different test
// each time; alone it passed. It runs alone, in the whole check and in --short, as the clock's browser checks do.
const PUBLIC_SERVER_TEST = "room-public.test.ts";
if (!own) row("public server", { needs: ["editions", "component cards"], estimate: 150, lane: "alone" }, async () => {
  const r = await bunTest(join(ROOT, "server", PUBLIC_SERVER_TEST)), out = lines(r);
  report(r.ok, "public server", r.ok ? `${(out.find((l) => /^\s*\d+ pass\b/.test(l)) ?? "").trim()} (the public server as it is released, on a real library: creation through every door, reads charged as reads, the stream budget, the library's files, damaged files, one server per data folder)` : `bun test server/${PUBLIC_SERVER_TEST} failed`, r.ok ? [] : why(r, out.filter((l) => /\(fail\)|error|expect/i.test(l))));
});

// The machines' sound, rendered offline in a browser and measured: where a voice begins or ends no step between two samples may be larger
// than in the sound itself. Beside the other tool tests it once heard a click that is not there, and the whole run stopped (21 December
// 2026; alone it passed six runs of six, in both places): it runs alone, in the whole check and in --short.
if (!own && !fast) row("drive sound", { estimate: 6, lane: "alone" }, async () => {
  const r = await bunTest(join(ROOT, "tools", "drive-sound.test.ts")), out = lines(r);
  report(r.ok, "drive sound", r.ok ? `${(out.find((l) => /^\s*\d+ pass\b/.test(l)) ?? "").trim()} (the machines' voices: as loud as they are hard, no click where a voice begins or ends)` : "bun test tools/drive-sound.test.ts failed", r.ok ? [] : why(r, out.filter((l) => /\(fail\)|error|expect/i.test(l))));
});

// A browser check of the platform: its script (tools/ or, with ../, another folder), its last line on success, its last lines on failure.
const browser = (name: string, script: string, more: string[] = []) => async () => {
  // each takes 10 to 90 s alone on an M2; on a CI runner the live content check spends minutes waiting out shader builds in
  // software WebGL (F-33): 8 to 15 min in a local reproduction of the runner
  const r = await runTool(["bun", join(ROOT, "tools", script), ...more], { limitMs: BROWSER_MS }), log = r.out.trim().split("\n");
  report(r.ok, name, r.ok ? log.at(-1) ?? name : "Browser acceptance failed", r.ok ? [] : why(r, log.slice(-15)));
};
// the Norway page opens dist/ in a whole run; --worlds and --short build it alone (check-page.ts --fresh), as no dist/ is built (it is in this place for --worlds, which runs here)
const alone = worlds || short, page = alone ? "norway page (built alone)" : "norway page";
if (!fast && !own) row(page, { needs: alone ? [] : ["editions", "dist"], estimate: 21, lane: "browser" }, browser(page, "../worlds/norway/check-page.ts", alone ? ["--fresh"] : []));
// ---- 2c. the component library: every asset's component.toml, with no error from the component package (packages/components in the
// house, which Leitbild uses too), and the role rules Synergon reads (server/room-installed.ts).
if (!own) row("components", { estimate: 0.2 }, async () => {
  const { read, check } = await import("@shared/components"), { editions } = await import("../server/room-library.ts"), { KINDS } = await import("../shared/room.ts");
  const assets = join(ROOT, "assets"), lib = read([assets]), ids = readdirSync(assets).filter((id) => existsSync(join(assets, id, "component.toml")));
  const problems = [...lib.findings.filter((f) => f.where.endsWith("/library.toml")), ...ids.flatMap((id) => check(lib, id))].filter((f) => f.level === "error").map((f) => `${f.where}  ${f.text}`);
  for (const asset of new Set(editions.map((e) => e.asset))) {
    const roles = lib.comps.get(asset)?.roles ?? [], at = `assets/${asset}/component.toml`;
    if (!ids.includes(asset)) problems.push(`${at} is missing: the editions table builds ${asset}, so it needs its roles`);
    else if (!KINDS.some((k) => k === roles[0])) problems.push(`${at}: the first role, "${roles[0] ?? ""}", is not a kind (${KINDS.join(", ")})`);
    if (roles.includes("wall-mounted") && roles.includes("freestanding")) problems.push(`${at}: wall-mounted or freestanding, not both`);
    if (roles.includes("station") && roles.includes("seat")) problems.push(`${at}: station or seat, not both (a station is a seat with its own binding)`);
  }
  for (const id of ids) if (lib.comps.get(id)?.is) problems.push(`assets/${id}/component.toml: no "is" yet; Synergon reads only an asset's own roles, while the package would show inherited ones`);
  report(!problems.length, "components", problems.length ? `${problems.length} problem(s)` : `${ids.length} assets' component.toml without an error, every edition's asset with a kind`, problems);
});
let distBuilt = false;
// ---- 13. banned words ------------------------------------------------------------------------------
// Two rows: the files of the repository at once (dist/ left out), and dist/ once the run has built it (a run without dist scans the
// dist/ it finds, as before). The same scan, file for file.
const bannedWords = async (inDist: boolean) => {
  // The words are stored encoded so that this file does not contain them. More can be added, one per line, in private/banned-words.txt
  // of the main checkout. What is scanned is what the program is made of (tools/source.ts): here the whole repository; in one shared
  // with other programs, this program's folder, the packages it uses and the files that decide the install.
  const { NEVER: anywhere, VENDORS: vendors, ALLOWED, extraWords, outsideLink, privateWordsFile } = await import("./banned.ts");   // rig maker, customer: never; device makers: only in parameter evidence
  const extra = extraWords(ROOT), listed = privateWordsFile(ROOT), place = placeOf(), top = place?.top ?? ROOT;
  const ofIt = place?.folder ? place.files.map((f) => join(top, f)) : [ROOT];
  const skip = new Set(["private", "work", "node_modules", ".git", ".venv", ".claude"]);
  // .claude/ holds committed agents and Skills, and also a person's own settings and worktrees: only what git would commit is scanned
  const committed = spawnSync("git", ["-C", ROOT, "ls-files", "-co", "--exclude-standard", "--", ".claude"], { encoding: "utf8" }), agentFiles = (committed.status === 0 ? committed.stdout : "").split("\n").filter(Boolean);
  const hits: string[] = []; let files = 0;
  const allowed = ALLOWED;
  /** The squares of a region file, unpacked, as text; undefined: it is not made as one. */
  const squaresOf = (b: Buffer): string[] | undefined => {
    const HEAD = 10_000, out: string[] = []; if (b.length < HEAD) return undefined; let at = HEAD;
    for (let k = 0; k < HEAD / 4; k++) { const n = b.readUInt32LE(k * 4); if (at + n > b.length) return undefined; if (n) try { out.push(inflateRawSync(b.subarray(at, at + n)).toString("latin1")); } catch { return undefined; } at += n; }
    return at === b.length ? out : undefined;
  };
  const walk = (dir: string, names = readdirSync(dir).filter((f) => !skip.has(f) && !(dir === ROOT && f === "dist" && !inDist))) => {
    for (const name of names) {
      const p = join(dir, name), rel = relative(p.startsWith(ROOT + "/") ? ROOT : top, p), f = rel.split("/").at(-1)!;
      if (!existsSync(p)) continue;   // deleted and not committed yet
      const st = statSync(p);
      // Binary files (images, the model, fonts) are scanned for the never-allowed words only: short
      // device-maker words such as a three-letter one turn up by chance in compressed bytes (a false
      // positive found on two wiki images on 2026-11-23). Text files get the full scan.
      // A region of an edition of the map (.facts, .forest; made by worlds/norway/packs.ts `bind`: a head of 2500 lengths, then as many squares,
      // each squeezed by itself) is such a file as it lies, and holds text: its squares are unpacked and get the full scan. A file with one of
      // these endings that is not made so is a finding.
      const region = /\.(facts|forest)$/i.test(f), binary = region || /\.(jpe?g|png|webp|avif|gif|glb|bin|ktx2|woff2?|ico|pdf)$/i.test(f);
      const scan = (text: string, where: string, isBinary = false) => {
        const low = text.toLowerCase().split(allowed).join("");
        for (const w of [...anywhere, ...extra]) if (low.includes(w)) hits.push(`${where}: contains banned word #${[...anywhere, ...extra].indexOf(w) + 1}`);
        for (const w of outsideLink(low, isBinary)) hits.push(`${where}: a modelled machine's real ${/\d/.test(w) ? "model number" : "maker"} outside a source's link`);
        if (isBinary) return;
        const evidenceOk = /^assets\/[^/]+\/params\/.*\.toml$/.test(rel) || rel.endsWith(".manifest.json");
        if (!evidenceOk) for (const w of vendors) if (new RegExp(`\\b${w}\\b`).test(low)) hits.push(`${where}: device maker name #${vendors.indexOf(w) + 1} outside a parameter evidence field`);
      };
      scan(names === agentFiles ? rel : f, `${rel} (file name)`);
      if (st.isDirectory()) walk(p);
      else if (st.size < 30_000_000) {
        const bytes = readFileSync(p); files++; scan(bytes.toString("latin1"), rel, binary);
        if (region) { const squares = squaresOf(bytes); if (!squares) hits.push(`${rel}: has the ending of a region of an edition of the map and is not made as one (a head of lengths, then squares squeezed one by one)`); else squares.forEach((text, n) => scan(text, `${rel} (its square ${n + 1}, unpacked)`)); }
      }
    }
  };
  if (!inDist) {
    for (const p of ofIt) existsSync(p) && statSync(p).isDirectory() ? walk(p) : walk(dirname(p), [basename(p)]);
    walk(ROOT, agentFiles);
    // In a repository shared with other programs no such name may stand anywhere in it either (CLAUDE.md): its other files are scanned
    // as git lists them (21 December 2026: 4,578 of Leitbild's, none found), and nothing under a folder called private/ may be tracked.
    let others = 0;
    if (place?.folder) {
      const listed = (args: string[]) => (spawnSync("git", ["-C", top, ...args, "-z"], { encoding: "utf8" }).stdout ?? "").split("\0").filter(Boolean);
      const mine = place.files.map((f) => f === "." ? "" : f), rest = listed(["ls-files", "-co", "--exclude-standard"]).filter((f) => !mine.some((m) => m === "" || f === m || f.startsWith(m + "/")));
      const before = files; walk(top, rest); others = files - before;
      for (const f of listed(["ls-files"]).filter((f) => /(^|\/)private\//.test(f))) hits.push(`${f}: a file under a private/ folder is tracked`);
    }
    const words = extra.length ? `with the ${extra.length} word(s) of ${relative(top, listed)}` : `without a private word list (none at ${listed})`;
    report(!hits.length, "banned words", hits.length ? `${hits.length} hit(s)` : `${files} files outside private/, work/ and dist/ scanned (${agentFiles.length} of .claude/${others ? `, ${others} of the rest of the repository` : ""}) ${words}, none found`, hits);
  }
  else if (!existsSync(join(ROOT, "dist"))) report(true, "banned words in dist/", "no dist/");
  else { walk(join(ROOT, "dist")); report(!hits.length, "banned words in dist/", hits.length ? `${hits.length} hit(s)` : `${files} files of ${distBuilt ? "the new" : "the existing"} dist/ scanned, none found`, hits); }
};
if (!nested) { row("banned words", { estimate: 12, lane: "first" }, () => bannedWords(false)); row("banned words in dist/", { needs: ["dist"], estimate: 3 }, () => bannedWords(true)); }

// --worlds: the rows above are all of it (types, shared, components, banned words, ground, norway, the Norway page); nothing of the asset below runs
if (worlds) await runAll();

// ---- 2. parameters, spec, build (a failure here stops the run) -------------------------------------
let manifest: Manifest, glbPath: string, sha: string, fresh: string;      // `sha` and `fresh` (the manifest): of the build made here
const spec = loadSpec(join(ROOT, "assets", asset, "spec"));
Object.assign(BUDGET, spec.budget ?? {});
try {
  const res = await build({ asset, buildFolder, quiet: true });
  if (!res.ok) { report(false, "build", "component errors", res.messages); finish("aborted"); }
  manifest = res.manifest; glbPath = res.glbPath; sha = res.sha256; fresh = readFileSync(res.manifestPath, "utf8");
  // what follows looks at the model that ships: the live one while its sources have not changed (tools/live-models.ts)
  const { editions: all, editionSources } = await import("../server/room-library.ts"), { keepLive } = await import("./live-models.ts"), mine = all.find((e) => e.asset === asset && editionSources(e).paramsDir === join(ROOT, "assets", asset, "params"));
  if (mine && (await keepLive({ ...mine, ...editionSources(mine) }, dirname(res.glbPath))).kept) manifest = JSON.parse(readFileSync(res.manifestPath, "utf8"));
  const cc = manifest.parameter_class_counts;
  report(true, "parameters", `${Object.keys(manifest.parameters).length} complete records (${Object.entries(cc).map(([k, n]) => `${k} ${n}`).join(", ")})`);
  const warn = res.messages.filter((m) => m.startsWith("warning: ") && !m.includes(" missing: "));
  if (warn.length) report("warn", "parameters", `${warn.length} warning(s)`, warn.map((w) => w.slice(9)));
  if (manifest.parameters_unused.length) report("warn", "parameters", `${manifest.parameters_unused.length} record(s) read by nothing`, [manifest.parameters_unused.join(", ")]);
  report(true, "build", `${res.seconds.toFixed(2)} s`);
} catch (e: any) { report(false, "parameters / build", String(e.message).split("\n")[0], String(e.message).split("\n").slice(1)); finish("aborted"); }

// ---- 2a. the lifted view (generator/lift.ts, written by the build beside the GLB): the component library reads it with the
// asset's roles and finds no error, and every node of the manifest is a frame of it. An asset that no row of the editions table
// builds from its own params and spec is refused: nothing would show it. Field by field against the build: generator/lift.test.ts.
{
  const { read, check, body } = await import("@shared/components"), { editions: all, editionSources } = await import("../server/room-library.ts");
  const own = (what: string) => join(ROOT, "assets", asset, what);
  const mine = all.some((e) => { const s = editionSources(e); return e.asset === asset && s.paramsDir === own("params") && s.specDir === own("spec"); });
  const lib = read([join(ROOT, "assets"), join(glbPath, "..", "lifted")]), b = body(lib, asset);
  const problems = check(lib, asset).filter((f) => f.level === "error").map((f) => `${f.where}  ${f.text}`);
  for (const n of [...manifest.components, ...manifest.surfaces, ...manifest.joints, ...manifest.datums]) if (!b.frames[n.id]) problems.push(`${n.id}: in the manifest, not a lifted frame`);
  if (!mine) problems.push(`${asset} is not an edition built from its own params and spec in server/room-library.ts, so nothing shows it`);
  report(!problems.length, "lifted view", problems.length ? `${problems.length} problem(s)` : "no error, every node a frame", problems);
}

if (!own) row("releases", { needs: ["editions"], estimate: 3 }, async () => {
  // the releases as the server reads them: the shipped library with Synergon's plugin (server/scene-answers.ts), which refuses a
  // library the package finds an error in (a release it does not read, a word two say), so that no scene loses a thing to it
  const { loadEditions } = await import("../server/room-library.ts"), { answers } = await import("../server/scene-answers.ts");
  const shipped = mkdtempSync(join(tmpdir(), "synergon-releases-"));
  let builds = 0, wrong = "";
  try { const { catalog } = await loadEditions(join(shipped, "build")); answers(catalog); builds = catalog.releases.length; }
  catch (e) { wrong = e instanceof Error ? e.message : String(e); }
  finally { rmSync(shipped, { recursive: true, force: true }); }
  report(!wrong, "releases", wrong ? wrong.split("; ")[0]! : `${builds} installed builds read as one library, with Synergon's plugin`, wrong ? wrong.split("; ").slice(1) : []);
});

// ---- 3. determinism: a second build in a separate process must give the same bytes -------------------
{
  const dir = mkdtempSync(join(tmpdir(), "synergon-check-"));
  const r = spawnSync("bun", [join(ROOT, "generator", "build.ts"), "--asset", asset, "--out", dir, "--quiet", "--no-timeline"], { encoding: "utf8" });
  const sha2 = r.status === 0 ? createHash("sha256").update(readFileSync(join(dir, `${asset}.glb`))).digest("hex") : "";
  const m2 = r.status === 0 ? readFileSync(join(dir, `${asset}.manifest.json`), "utf8") : "", m1 = fresh;
  rmSync(dir, { recursive: true, force: true });
  report(sha2 === sha && m1 === m2, "determinism", sha2 === sha && m1 === m2 ? `two builds, same SHA-256 ${sha.slice(0, 16)}… and identical manifest` : r.status !== 0 ? "second build failed" : sha2 !== sha ? `GLB differs: ${sha.slice(0, 16)}… vs ${sha2.slice(0, 16)}…` : "manifest differs between builds", r.status !== 0 ? [r.stderr] : []);
}

// ---- 4. independent reader -------------------------------------------------------------------------
const testPoses: Record<string, JointValue[]> = {};
for (const j of manifest.joints) {
  const mid = (a: number, b: number, t: number) => a + (b - a) * t;
  testPoses[j.id] = j.type === "ball"
    ? [j.neutral, (j.neutral as number[]).map((n, i) => n + [j.upper, j.lower, j.upper * 0.5][i]), (j.neutral as number[]).map((n, i) => n + [j.lower * 0.3, j.upper * 0.7, j.lower][i])]
    : [j.lower, j.upper, j.neutral, mid(j.lower, j.upper, 0.37), mid(j.lower, j.upper, 0.81)];
}
const posesFile = join(tmpdir(), `synergon-poses-${process.pid}.json`), wholeFile = join(tmpdir(), `synergon-whole-${process.pid}.json`);
writeFileSync(posesFile, JSON.stringify(testPoses));
// whole poses, for what follows other joints: those that others follow, each alone and all together, some way between their limits
const led = manifest.joints.filter((j) => !j.follows && manifest.joints.some((k) => k.follows && leaders(k.follows).includes(j.id))), part = (j: (typeof led)[number], s: number) => ({ [j.id]: j.lower + (j.upper - j.lower) * s });
const wholePoses: Record<string, number>[] = [...led.flatMap((j) => [0, 0.37, 1].map((s) => part(j, s))), ...(led.length ? [0, 0.29, 0.81, 1].map((s) => Object.assign({}, ...led.map((j) => part(j, s)))) : [])];
writeFileSync(wholeFile, JSON.stringify(wholePoses));
const py = spawnSync(python3(), ["-I", join(ROOT, "tools", "glb_inspect.py"), glbPath, "--poses", posesFile, "--whole", wholeFile], { encoding: "utf8", maxBuffer: 1 << 28 });
rmSync(posesFile, { force: true }); rmSync(wholeFile, { force: true });
if (py.status !== 0) { report(false, "independent reader", "tools/glb_inspect.py could not read the GLB", [py.stderr.trim()]); finish("aborted"); }
const glb = JSON.parse(py.stdout) as { bytes: number; root: string; root_rotation: number[]; totals: Record<string, number>; counts: Record<string, number>; nodes: { name: string; parent: string | null; extras: any; origin: number[]; mesh?: any }[]; joints: { name: string; joint: any; moved: string[]; rest: number[][]; posed?: { value: JointValue; matrix: number[][] }[] }[] };
const node = new Map(glb.nodes.map((n) => [n.name, n]));
report(true, "independent reader", `${glb.counts.nodes} nodes, ${glb.counts.meshes} meshes, ${glb.totals.triangles} triangles re-read by tools/glb_inspect.py (Python, no shared code)`);

// ---- 5. names --------------------------------------------------------------------------------------
{
  const bad = glb.nodes.filter((n) => !NAME_PATTERN.test(n.name ?? "")).map((n) => `${n.name}: does not match ${NAME_PATTERN.source}`);
  const seen = new Set<string>(), dup = glb.nodes.filter((n) => (seen.has(n.name) ? true : (seen.add(n.name), false))).map((n) => `${n.name}: used twice`);
  const noId = glb.nodes.filter((n) => n.extras?.id !== n.name).map((n) => `${n.name}: extras.id is '${n.extras?.id}'`);
  report(!bad.length && !dup.length && !noId.length, "names", bad.length + dup.length + noId.length ? "invalid node names" : `${glb.nodes.length} node names valid, unique, equal to extras.id`, [...bad, ...dup, ...noId]);
}

// ---- 6. coverage -----------------------------------------------------------------------------------
{
  const omitted = new Map(manifest.omitted.map((o) => [o.id, o.reason])), problems: string[] = [];
  let withMesh = 0, total = 0;
  for (const [id, n] of Object.entries(spec.nodes)) {
    total++;
    const g = node.get(id);
    if (!g) { problems.push(`${id} missing: in tree, not in GLB`); continue; }
    const expectedParent = n.joints?.length ? n.joints[n.joints.length - 1] : n.parent ?? null;
    if (g.parent !== expectedParent) problems.push(`${id}: parent in GLB is ${g.parent}, spec says ${expectedParent}`);
    if (id.startsWith("D_") || n.assembly) continue;
    if (g.mesh?.triangles > 0) { withMesh++; if (omitted.has(id)) problems.push(`${id}: has a mesh but is also listed as omitted`); }
    else if (omitted.has(id)) { if (!omitted.get(id)!.trim()) problems.push(`${id}: omitted without a reason`); }
    else problems.push(`${id} missing: in tree, not in GLB, not in omitted`);
  }
  for (const j of Object.keys(spec.joints)) if (!node.get(j)?.extras?.joint) problems.push(`${j} missing: joint in spec, no joint node in GLB`);
  for (const n of glb.nodes) if (!spec.nodes[n.name] && !spec.joints[n.name]) problems.push(`${n.name}: in GLB, not in the spec`);
  report(!problems.length, "coverage", problems.length ? `${problems.length} problem(s)` : `${total} tree nodes and ${Object.keys(spec.joints).length} joints present; ${withMesh} components with geometry; ${omitted.size} omitted with a reason`, problems);
}

// ---- 7. left / right -------------------------------------------------------------------------------
{
  const single = new Set(spec.symmetry?.single ?? []), free = new Set(spec.symmetry?.free ?? []), problems: string[] = [];
  const ids = [...Object.keys(spec.nodes), ...Object.keys(spec.joints)];
  let pairs = 0;
  for (const id of ids) {
    const m = /_(L|R)(?=_|$)/.exec(id);
    if (!m) continue;
    const other = id.slice(0, m.index) + (m[1] === "L" ? "_R" : "_L") + id.slice(m.index + 2);
    if (!ids.includes(other)) { if (!single.has(id)) problems.push(`${id}: no counterpart ${other} in the spec (list it under [symmetry] single if intended)`); continue; }
    if (m[1] !== "L") continue;
    pairs++;
    const a = node.get(id), b = node.get(other);
    if (!a || !b) { problems.push(`${!a ? id : other} missing from the GLB while its counterpart exists`); continue; }
    if (!!a.mesh?.triangles !== !!b.mesh?.triangles) problems.push(`${id} / ${other}: only one of the pair has geometry`);
    if (!free.has(id) && Math.hypot(a.origin[0] - b.origin[0], a.origin[1] + b.origin[1], a.origin[2] - b.origin[2]) > 1e-5) problems.push(`${id} at (${a.origin}) and ${other} at (${b.origin}) are not mirror images`);
    if (!free.has(id) && a.mesh && b.mesh) {
      const d = Math.max(...[0, 1, 2].map((k) => (k === 1 ? Math.max(Math.abs(a.mesh.model_min[1] + b.mesh.model_max[1]), Math.abs(a.mesh.model_max[1] + b.mesh.model_min[1])) : 0)));
      if (d > 0.002 && Math.abs(a.mesh.model_max[1] - a.mesh.model_min[1] - (b.mesh.model_max[1] - b.mesh.model_min[1])) > 0.002) problems.push(`${id} / ${other}: widths differ (${(a.mesh.model_max[1] - a.mesh.model_min[1]).toFixed(4)} vs ${(b.mesh.model_max[1] - b.mesh.model_min[1]).toFixed(4)} m)`);
      else if (d > 0.002) problems.push(`${id} / ${other}: geometry is not mirrored across Y = 0 (bounds differ by ${d.toFixed(4)} m; mirror the left mesh with kit.mirrorY)`);
    }
  }
  report(!problems.length, "left/right", problems.length ? `${problems.length} problem(s)` : `${pairs} pairs present and mirrored; ${single.size} declared single-sided`, problems);
}

// ---- 8. geometry -----------------------------------------------------------------------------------
{
  const problems: string[] = [];
  for (const n of glb.nodes) if (n.mesh) {
    const m = n.mesh;
    if (m.non_finite) problems.push(`${n.name}: ${m.non_finite} non-finite value(s)`);
    if (m.degenerate) problems.push(`${n.name}: ${m.degenerate} zero-area triangle(s)`);
    if (m.bad_normals) problems.push(`${n.name}: ${m.bad_normals} normal(s) not unit length`);
    if (m.index_out_of_range) problems.push(`${n.name}: ${m.index_out_of_range} triangle(s) index past the vertex count`);
    if (!m.triangles) problems.push(`${n.name}: mesh with no triangles`);
    if (n.extras?.kind === "surface" && m.has_uv.some((u: boolean) => !u)) problems.push(`${n.name}: surface without UVs`);
  }
  const c = (a: number, b: number) => (a === b ? null : `${a} vs ${b}`);
  for (const [what, d] of [["triangles", c(glb.totals.triangles, manifest.totals.triangles)], ["bytes", c(glb.bytes, manifest.glb.bytes)], ["primitives", c(glb.totals.primitives, manifest.totals.primitives)]] as const) if (d) problems.push(`manifest and GLB disagree on ${what}: ${d}`);
  const q = glb.root_rotation ?? [0, 0, 0, 1];
  if (Math.abs(q[0] + Math.SQRT1_2) > 1e-5 || Math.abs(q[3] - Math.SQRT1_2) > 1e-5) problems.push(`root rotation is ${q}; expected the Z-up to Y-up conversion (-0.7071, 0, 0, 0.7071)`);
  report(!problems.length, "geometry", problems.length ? `${problems.length} problem(s)` : `all ${glb.counts.meshes} meshes finite, no zero-area triangles, unit normals; manifest matches the GLB`, problems);
}

// ---- 9. glTF validator -----------------------------------------------------------------------------
{
  const validator = createRequire(import.meta.url)("gltf-validator");
  const rep = await validator.validateBytes(new Uint8Array(readFileSync(glbPath)), { maxIssues: 200 });
  const msgs = rep.issues.messages.filter((m: any) => m.severity <= 1).map((m: any) => `${m.code} ${m.pointer ?? ""}: ${m.message}`);
  report(rep.issues.numErrors === 0 && rep.issues.numWarnings === 0, "glTF validator", `${rep.issues.numErrors} errors, ${rep.issues.numWarnings} warnings, ${rep.issues.numInfos} infos, ${rep.issues.numHints} hints`, msgs);
}

// ---- 10. expected motion ---------------------------------------------------------------------------
{
  const problems: string[] = [], movable = glb.nodes.filter((n) => /^[CDS]_/.test(n.name)).map((n) => n.name);
  for (const j of glb.joints) {
    const pats = (spec.motion[j.name] ?? []).map(glob), want = new Set(movable.filter((n) => pats.some((p) => p.test(n)))), got = new Set(j.moved.filter((n) => /^[CDS]_/.test(n)));
    const extra = [...got].filter((n) => !want.has(n)), lacking = [...want].filter((n) => !got.has(n));
    if (extra.length) problems.push(`${j.name}: moves ${extra.join(", ")} which the motion table does not list`);
    if (lacking.length) problems.push(`${j.name}: should move ${lacking.join(", ")} but does not`);
    for (const p of spec.motion[j.name] ?? []) if (!movable.some((n) => glob(p).test(n))) problems.push(`${j.name}: motion entry '${p}' matches no node`);
  }
  report(!problems.length, "expected motion", problems.length ? `${problems.length} problem(s)` : `${glb.joints.length} joints posed by the independent reader; each moves exactly the nodes in the motion table`, problems);
}

// ---- 11. pose conformance: shared TypeScript definition vs the independent Python one ----------------
{
  const problems: string[] = []; let n = 0, worst = 0;
  for (const j of glb.joints) {
    const mj = manifest.joints.find((x) => x.id === j.name)!;
    const rest: Trs = { t: mj.rest.t as Trs["t"], q: mj.rest.q as Trs["q"] };
    for (const p of j.posed ?? []) {
      const { t, q } = poseFromRest(rest, mj, p.value), R = matFromQuat(q);
      const mine = [[R[0], R[1], R[2], t[0]], [R[4], R[5], R[6], t[1]], [R[8], R[9], R[10], t[2]]];
      let d = 0;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) d = Math.max(d, Math.abs(mine[r][c] - p.matrix[r][c]));
      worst = Math.max(worst, d); n++;
      if (d > 2e-6) problems.push(`${j.name} at ${JSON.stringify(p.value)}: transforms differ by ${d.toExponential(2)}`);
    }
  }
  const nodes = nodesFromGlb(readFileSync(glbPath)), away = (a: number[], b: ArrayLike<number>) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  wholePoses.forEach((pose, i) => { const mine = worldFrames(nodes, pose), off = Object.entries((glb as unknown as { whole: Record<string, number[]>[] }).whole[i]).filter(([id, p]) => mine[id] && away(p, mine[id].t) > 1e-5); n++; if (off.length) problems.push(`with ${JSON.stringify(pose)} and all that follows: ${off.length} node(s) stand elsewhere, ${off[0][0]} by ${(away(off[0][1], mine[off[0][0]].t) * 1000).toFixed(2)} mm`); });
  report(!problems.length && (n > 0 || !glb.joints.length), "pose conformance", problems.length ? `${problems.length} of ${n} test poses disagree` : `${n} test poses: shared/pose.ts (generator + viewer) and tools/glb_inspect.py agree (max difference ${worst.toExponential(1)})`, problems);
}

// ---- 11b. clearance at the joint limits (only for an asset whose spec asks for it with a [clearance] table) ---------------
if (spec.clearance) {
  const { clearance, CANNOT_SEE } = await import("./clearance.ts");
  const r = clearance(join(glbPath, ".."), asset, { min: spec.clearance.min, watch: spec.clearance.watch }), mm = (x: number) => `${Math.round(x * 1000)} mm`;
  const how = (depth: number, gap: number) => (depth > 1e-3 ? `overlap by ${mm(depth)}` : `are ${mm(gap)} apart`), was = (depth: number, gap: number) => (depth > 1e-3 ? `overlap ${mm(depth)}` : `${mm(gap)} or more`);
  // `min` is the room wanted where a joint stops; on its way between the limits it must not touch, and what comes nearer than that is told
  const one = r.findings.map((f) => ({ locked: f.locked || (f.end === "between" && f.depth <= 1e-3 && f.gap > 1e-3), text: `${f.joint} ${f.end === "between" ? "between its limits" : `at its ${f.end} limit`}: ${f.a} and ${f.b} ${how(f.depth, f.gap)} (at rest: ${was(f.rest_depth, f.rest_gap)})` }));
  const many = r.corners.map((f) => ({ locked: f.locked, text: `${Object.keys(f.pose).join(" + ")} at limits: ${f.a} and ${f.b} ${how(f.depth, f.gap)} (at rest: ${was(f.rest_depth, f.rest_gap)})` }));
  const hard = [...one, ...many].filter((f) => !f.locked), soft = [...one, ...many].filter((f) => f.locked);
  report(!hard.length, "clearance", hard.length ? `${hard.length} pair(s) brought together by unlocked joints at their limits` : `unlocked joints at both limits, alone and in all ${r.cornerPoses} corner poses: no part nearer than ${mm(r.min)} to another unless it was so at rest. Sampled (tools/clearance.ts); cannot see: ${CANNOT_SEE}. Limits set from the solver cannot fail here`, hard.map((f) => f.text));
  if (soft.length) report("warn", "clearance", `${soft.length} pair(s) at limits that involve a locked joint, or nearer than ${mm(r.min)} between the limits without touching (reported, not failed)`, soft.map((f) => f.text));
  for (const w of r.watch) if (w.gap < r.min) report("warn", "clearance", `watched gap ${w.sets[0]} against ${w.sets[1]}: ${w.gap < 0 ? `OVERLAP ${mm(-w.gap)}` : mm(w.gap)} at ${w.pose}`);
}

// ---- 11c. a product that comes apart ([ways] in its spec): its solids are closed and separate, which the cut relies on (tools/solids.ts);
// taken apart in that order, no part meets another (tools/ways.ts) ----------------------------------------------------------------
if (manifest.ways?.length) {
  const wrong = (await import("./solids.ts")).solids(join(glbPath, ".."), asset);
  report(!wrong.length, "solids", wrong.length ? `${wrong.length} thing(s) wrong` : "every solid is closed, and no part runs into another", wrong);
  const { ways, told } = await import("./ways.ts"), r = ways(join(glbPath, ".."), asset);
  const { assetJobs } = await import("./jobs.ts");
  for (const { job, wrong, parts } of await assetJobs(asset, join(glbPath, ".."))) report(!wrong.length, "job", `"${job.label}": ${job.steps.length} steps, ${parts} times a part moves${wrong.length ? "" : "; its component's facts allow it, and nothing is in the way"}`, wrong);
  report(!r.meetings.length, "ways out", `${r.steps.length} parts come out in ${r.steps.reduce((n, s) => n + s.moves.length, 0)} moves${r.meetings.length ? `; ${r.meetings.length} time(s) something is in the way` : ", and nothing is in the way"}`, r.meetings.map(told));
}

// ---- 11d. work people see and reach: openings, places to stand and points are where the spec has them (generator/sight.ts) --------
if (manifest.work?.length) {
  const { misplaced } = await import("../generator/sight.ts"), wrong = misplaced(manifest.work, join(glbPath, ".."), asset);
  report(!wrong.length, "see and reach", `${manifest.work.length} piece(s) of work; openings, places to stand and points ${wrong.length ? "are not" : "are"} where the model has them`, wrong);
}

// ---- 12. performance budget ------------------------------------------------------------------------
{
  const t = manifest.totals, problems: string[] = [];
  if (t.triangles > BUDGET.triangles) problems.push(`${t.triangles} triangles > ${BUDGET.triangles}`);
  if (manifest.glb.bytes > BUDGET.bytes) problems.push(`${manifest.glb.bytes} bytes > ${BUDGET.bytes}`);
  if (t.primitives > BUDGET.primitives) problems.push(`${t.primitives} draw primitives > ${BUDGET.primitives} (merge parts per component and material)`);
  const top = [...manifest.components, ...manifest.surfaces].sort((a, b) => b.triangles - a.triangles).slice(0, 3).map((c) => `${c.id} ${c.triangles}`).join(", ");
  report(!problems.length, "budget", `${t.triangles} / ${BUDGET.triangles} triangles, ${t.primitives} / ${BUDGET.primitives} draw primitives, ${(manifest.glb.bytes / 1e6).toFixed(2)} / ${BUDGET.bytes / 1e6} MB; heaviest: ${top}`, problems);
}

// ---- 12a. the light version (generator/light.ts): the same thing, drawn less finely. light.toml may change nothing else (the build stops by name at a size or
// a place); here every part that stays is held against the full model, where it is and how far it reaches.
if (manifest.light && spec.light) {
  const near = 0.02, py = spawnSync(python3(), ["-I", join(ROOT, "tools", "glb_inspect.py"), join(glbPath, "..", manifest.light.file)], { encoding: "utf8", maxBuffer: 1 << 28 }), problems: string[] = [];
  const small = new Map((py.status === 0 ? (JSON.parse(py.stdout) as typeof glb).nodes : []).map((n) => [n.name, n])), out = leftOut(spec); let parts = 0;
  if (py.status !== 0) problems.push(py.stderr.trim());
  else for (const n of glb.nodes) {
    const s = small.get(n.name), gone = out.has(n.name); if (!n.mesh) continue;
    if (!s?.mesh) { if (!gone) problems.push(`${n.name}: in the full model, not in the light one, and [light] does not leave it out`); continue; }
    parts++; if (gone) problems.push(`${n.name}: left out, yet in the light model`);
    const moved = Math.max(...n.origin.map((v, k) => Math.abs(v - s.origin[k]!))), off = Math.max(...[0, 1, 2].flatMap((k) => [Math.abs(n.mesh.model_min[k] - s.mesh.model_min[k]), Math.abs(n.mesh.model_max[k] - s.mesh.model_max[k])]));
    if (moved > 1e-5 || off > near) problems.push(`${n.name}: its size or its place differs from the full model's by ${(Math.max(moved, off) * 1000).toFixed(0)} mm (at most ${near * 1000})`);
  }
  if (manifest.light.triangles > spec.light.triangles) problems.push(`${manifest.light.triangles} triangles > ${spec.light.triangles}`);
  report(!problems.length, "light version", `${manifest.light.triangles} / ${spec.light.triangles} triangles, ${manifest.light.primitives} draw primitives, ${(manifest.light.bytes / 1e3).toFixed(0)} kB; ${parts} parts ${problems.length ? "held against" : `within ${near * 1000} mm of`} the full model's, ${manifest.light.fine.length} records of fineness replaced`, problems);
}

// ---- 12b. wiki lint: broken links, missing images, pages outside the index (GitHub's workflow says the check runs it) ----------------
if (!own) row("wiki lint", { estimate: 0.1 }, async () => {
  const lint = (await import("./wiki.ts")).lintWiki(), { formatFinding } = await import("./wiki.ts");
  report(!lint.errors, "wiki lint", lint.summary, lint.findings.filter((f) => f.level === "error").map(formatFinding));
});
// ---- 12b2. the committed files made from others (the documentation images, the wiki index) are what they make now. The deploy runs the same
// three commands after the check and stops a release if a committed file changes (tools/deploy.ts (b), which keeps that comparison); here it
// is found within the first minute, not after the whole run. In a whole run and --short only. A file it changed stays changed: commit it.
if (complete || short) row("generated files", { estimate: 8, lane: "first" }, async () => {
  const before = uncommitted(), tree = sourceTree("now");
  for (const cmd of [["bun", "run", "build"], ...(WINDOWS ? [] : [["bun", "run", "render", "--set", "wiki"]]), ["bun", "run", "wiki", "index"]]) {
    const r = await runTool(cmd, { limitMs: TOOL_MS });
    if (!r.ok) return report(false, "generated files", `'${cmd.join(" ")}' failed`, why(r, lines(r).slice(-10)));
  }
  const same = sourceTree("now") === tree, changed = uncommitted().filter((l) => !before.includes(l));
  report(same, "generated files", same ? `the model built, ${WINDOWS ? "" : "the documentation images and "}the wiki index made again: no file changed${WINDOWS ? " (the documentation images are not drawn again on Windows, whose graphics differ from the committed ones')" : ""}` : `making them again changed ${changed.length || "a"} file(s): commit what changed`, same ? [] : changed.length ? changed : ["a file that had uncommitted changes already"]);
});

// ---- 12c. the distribution of these very files, built and opened in Chromium (tools/dist.ts), from the run's editions. Before the
// rows that read it (the name scan of dist/, the deploy checks, the Norway page), which used to run on whatever dist/ the last
// release had left (release review, 2026-12-02). The release ships exactly this dist/: its hash is in the receipt. --------
if (complete || short && !walks) row("dist", { needs: ["editions", "component cards"], estimate: 25, lane: "browser" }, async () => {
  const r = await runTool(["bun", join(ROOT, "tools", "dist.ts")], { limitMs: TOOL_MS }), out = lines(r);
  const version = r.ok ? JSON.parse(readFileSync(join(ROOT, "dist", "version.json"), "utf8")) : null;
  distBuilt = r.ok;
  if (receipt && version) receipt.dist = { revision: version.revision, built: version.built, digest: distDigest(join(ROOT, "dist"))! };
  report(r.ok, "dist", r.ok ? `${out.find((l) => l.startsWith("dist: "))?.slice(6) ?? "built"}; ${out.find((l) => l.startsWith("verify from"))?.slice(0, 60) ?? "not verified"}…` : "bun run dist failed", r.ok ? [] : why(r, out.filter((l) => /FAILED|error/i.test(l))));
});

// ---- 13b. the person's run-time numbers: every record of assets/manikin/params/runtime*.toml complete -----------------------
if (!own) row("run-time parameters", { estimate: 0.1 }, async () => {
  const { validateRuntime, countRuntime } = await import("../shared/runtime-params.ts");
  const dir = join(ROOT, "assets", "manikin", "params"), files = existsSync(dir) ? readdirSync(dir).filter((f) => /^runtime.*\.toml$/.test(f)).sort() : [];
  const problems: string[] = [], counts: string[] = [];
  for (const f of files) {
    let doc: any; try { doc = Bun.TOML.parse(readFileSync(join(dir, f), "utf8")); } catch (e: any) { problems.push(`${f}: TOML syntax error: ${e.message}`); continue; }
    problems.push(...validateRuntime(doc, f)); counts.push(`${f} ${countRuntime(doc)}`);
  }
  report(files.length ? !problems.length : "warn", "run-time parameters", files.length ? (problems.length ? `${problems.length} incomplete record(s)` : `${counts.join(", ")} records, each with value, unit, range, class, tier and evidence`) : "no assets/manikin/params/runtime*.toml", problems);
});

// ---- 13c. the manikin packages (tools/manikin-check.ts): committed binaries, so checksums instead of a second build;
// packaging records, files against PROVENANCE.json, budgets, glTF validator, licences and credits, banned names in
// every file (binaries included), no symbolic links
if (!own) row("manikin packages", { estimate: 0.5 }, async () => { for (const r of await (await import("./manikin-check.ts")).manikinChecks(ROOT)) report(r.ok, r.name, r.summary, r.details); });

// ---- 14. numbers in source (advisory) ----------------------------------------------------------------
{
  const notes: string[] = [];
  const srcDir = join(ROOT, "assets", asset, "src");
  for (const f of readdirSync(srcDir).filter((x) => x.endsWith(".ts"))) {
    readFileSync(join(srcDir, f), "utf8").split("\n").forEach((line, i) => {
      const code = line.replace(/\/\/.*$/, "").replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '""');
      for (const m of code.matchAll(/(?<![\w.$])(\d+\.\d+|\d{3,})(?![\w.])/g)) if (m[1] !== "0.5") notes.push(`${f}:${i + 1}: literal ${m[1]}`);
    });
  }
  report(notes.length ? "warn" : true, "numbers in source", notes.length ? `${notes.length} numeric literal(s) in component code; dimensions belong in params/*.toml` : "no dimension-like literals in assets/*/src", notes);
}

// ---- 15. browser checks: projection self-test and frame rate ------------------------------------------
if (!fast) row("projection self-test", { estimate: 2, reports: ["projection self-test", "renderer takes followers along", "frame rate", "draw calls", "viewer console", "browser checks"], lane: "alone" }, async () => {
  try {
    const { openViewer } = await import("./render.ts");
    const v = await openViewer({ buildFolder, asset });
    const st = await v.page.evaluate("viewer.selfTest()");
    report(st.pass, "projection self-test", `${st.checked} known points over ${st.cameras.length} camera(s): worst ${Number(st.worst_px).toFixed(3)} px (tolerance ${st.tolerance_px} px)`, st.pass ? [] : st.results.filter((r: any) => r.error || r.error_px > 1).map((r: any) => JSON.stringify(r)));
    if (wholePoses.length) {   // the pictures too: what follows a joint goes along in the renderer
      const wrong: string[] = [];
      for (const pose of wholePoses) {
        const told = Object.entries(pose).map(([id, x]) => `${id}:${manifest.joints.find((j) => j.id === id)!.type === "revolute" ? (x * 180) / Math.PI : x}`).join(","), shown = (await v.page.evaluate(`viewer.apply({ ui: '0', pose: ${JSON.stringify(told)} })`)).joints as Record<string, number>;
        for (const [id, x] of Object.entries(withFollowers(manifest.joints, pose))) if (Math.abs((x as number) - shown[id]) > 1e-6) wrong.push(`${told}: ${id} is drawn at ${shown[id]}, not at ${x}`);
      }
      report(!wrong.length, "renderer takes followers along", wrong.length ? `${wrong.length} joint(s) drawn elsewhere` : `${wholePoses.length} whole poses drawn as shared/pose.ts has them`, wrong.slice(0, 8));
    }
    await v.page.viewport(1600, 1000);
    await v.page.evaluate("viewer.apply({ ui: '0', view: 'three_quarter' })");
    // On a CI runner WebGL runs in software (no GPU): 90 frames took two minutes at 1 fps and say nothing
    // about real viewing performance, so only the draw calls are counted there (one frame).
    const ci = Boolean(process.env.CI);
    const b = await v.page.evaluate(`viewer.benchmark(${ci ? 1 : 90})`);
    if (ci) report(true, "frame rate", `not measured on the CI runner (software rendering, no GPU); ${b.triangles} triangles, ${b.calls} draw calls in the default view`);
    else report(b.fps >= BUDGET.fps ? true : "warn", "frame rate", `${b.fps.toFixed(0)} fps at 1600 × 1000 in headless Chromium (${b.triangles} triangles, ${b.calls} draw calls in the default view)`);
    if (b.calls > BUDGET.primitives + 2) report(false, "draw calls", `${b.calls} draw calls in the default view > ${BUDGET.primitives}`);
    const errs = [...new Set(v.page.errors)];
    if (errs.length) report(false, "viewer console", `${errs.length} error(s) or warning(s)`, errs);
    await v.close();
  } catch (e: any) { report(false, "browser checks", String(e.message)); }
});
// the deploy's live-site checks and its switch back, against local stand-ins of the site (about 60 s), on the dist/ built by this run
if (!fast && !own) for (const [name, cmd, summary, estimate] of [
  ["deploy checks", ["bun", join(ROOT, "tools", "deploy-tests", "deploy-checks.ts")], /deploy checks test: .*/, 35],
  ["deploy switch back", ["bash", join(ROOT, "tools", "deploy-tests", "switch-back.test.sh")], /switch back test: .*/, 11],
] as [string, string[], RegExp, number][]) row(name, { needs: ["dist"], estimate, lane: "browser" }, async () => {
  if (WINDOWS && name === "deploy switch back") report("warn", name, "left out on Windows: it switches by symbolic links and counts on one shared login; bun tools/deploy-tests/page-release.ts tests the switch back there");
  else if (complete && !distBuilt) report("warn", name, "skipped: the distribution could not be built (see dist above)");
  else if (!existsSync(join(ROOT, "dist", "version.json"))) report("warn", name, "skipped: no dist/ (a run with --build builds none)");
  // (a run with --build uses the dist/ it finds; one from before the frame-policy settings changed carries the old meta tag, which
  // the stand-ins refuse for a reason that says nothing about the deploy script)
  else if (!distBuilt && !readFileSync(join(ROOT, "dist", "index.html"), "utf8").includes((await import("../server/live-apps.ts")).frameSrcMeta())) report("warn", name, "skipped: dist/ is older than server/live-apps.json (run bun run dist first)");
  else {
    const r = await runTool(cmd, { limitMs: TOOL_MS });
    report(r.ok, name, (summary.exec(r.out)?.[0] ?? "no summary") + " (tools/deploy-tests/, local stand-ins, no SSH)", r.ok ? [] : why(r, r.out.split("\n").filter((l) => l.includes("FAIL"))));
  }
});
// what a whole run's three walks take: null, and so every component, when what all share has changed or it cannot be told what is live
const since = complete ? changedSinceLive() : null, some = since && walked(since);
if (some) console.log(`the component walks take ${some.join(", ")}; every component after the release: bun run check --walks --run-on`);
// and what its further assets' own model checks take, by the same rule (the first asset's are in every run)
const models = since && modelChecked(since), unchanged: string[] = [];
if (since && !models) { const read = readByAllModels(since); console.log(`every asset's model checks run: every one may read ${read.slice(0, 3).join(", ")}${read.length > 3 ? ` and ${read.length - 3} more` : ""}`); }
// the browser checks of the platform, each with its seconds in the receipt of 19 December 2026; each serves the room from the run's
// editions (the Norway page, which opens dist/, is further up)
if (!fast && !own) for (const [name, script, estimate, also] of [
  ["room component controls", "room-component-controls-check.ts", 11],
  ["room workspace tools", "room-workspace-tools-check.ts", 13],
  ["game controller", "room-gamepad-check.ts", 17],
  ["live screen content", "room-live-content-check.ts", 36],
  ["live screens that overlap", "room-screen-order-check.ts", 19],
  ["several people", "room-people-check.ts", 43],
  ["people's packages", "room-people-families-check.ts", 67],
  ["people in other browsers", "room-browsers-check.ts", 36],
  ["control-room demo", "room-control-room-check.ts", 12],
  ["people move", "room-people-motion-check.ts", 38],
  ["shader programs", "room-programs-check.ts", 55],
  ["room memory", "room-memory-check.ts", 20],
  ["edit and drag path", "room-edit-path-check.ts", 43],
  ["reconnect", "room-reconnect-check.ts", 28],
  ["release of the page", "room-release-check.ts", 38],
  ["homepage", "room-home-check.ts", 30],
  ["component links", "component-links-check.ts", 172],
  ["component move", "component-move-check.ts", 102],
  ["component drive", "component-drive-check.ts", 147],
  ["headset", "headset-check.ts", 19],
] as [string, string, number, string?][]) { const one = short && !walks && name in FIRST, few = some && name in FIRST ? some : null, shown = one ? name + SAMPLED : few ? name + " (changed and three unlike)" : name; row(shown, { needs: ["editions", "component cards", ...(also ? [also] : [])], estimate: one ? FIRST[name]! : estimate, lane: !one && CLOCK.includes(name) ? "alone" : "browser" }, browser(shown, script, one ? ["--first"] : few ? [few.join(",")] : [])); }

// ---- 16. every further asset (assets/<id>/spec/rig.toml): its own checks, as part of the default gate ---------------------
// (its estimate, for an asset no receipt has yet, is about the mean of the 32 rows on 19 December 2026; it reads the run's editions)
const slow: string[] = [], assetCheck = async (id: string) => {
  // the longest, the task chair's clearance, takes a minute on a busy Mac
  const r = await runTool(["bun", join(ROOT, "tools", "check.ts"), "--asset", id, "--nested", ...(fast ? ["--fast"] : []), ...(runOn ? ["--run-on"] : [])], { limitMs: TOOL_MS }), out = lines(r);
  return { ok: r.ok, summary: (out.at(-1) ?? "no output").replace(/^(all checks passed|CHECK FAILED): /, "") + ` (bun run check --asset ${id})`, warnings: out.filter((l) => l.startsWith("warn")), failed: why(r, out.filter((l) => l.startsWith("FAIL") || l.startsWith("       "))) };
};
if (!own && !buildFolder) for (const id of readdirSync(join(ROOT, "assets")).sort()) {
  if (id === asset || !existsSync(join(ROOT, "assets", id, "spec", "rig.toml"))) continue;
  if (models && !models.includes(id)) { unchanged.push(`asset ${id}`); continue; }
  row(`asset ${id}`, { needs: ["editions"], estimate: 16, lane: "browser" }, async () => {
    const r = await assetCheck(id), low = (l: string) => l.startsWith("warn frame rate:"); if (r.ok && r.warnings.some(low)) slow.push(id);
    report(r.ok, `asset ${id}`, r.summary, r.ok ? r.warnings.filter((l) => !low(l)) : r.failed);
  });
}
// A frame rate that met its limit beside other work meets it alone as well; one that did not is measured again with nothing beside it.
if (!fast && rows.some((r) => r.name.startsWith("asset "))) row(AGAIN, { estimate: 1, lane: "alone" }, async () => {
  for (const id of slow) { const r = await assetCheck(id), w = r.warnings.filter((l) => l.startsWith("warn frame rate:")); report(r.ok ? w.length ? "warn" : true : false, AGAIN, `${id}: ${r.ok ? w[0]?.slice(5) ?? "as fast as it should be, measured alone" : r.summary}`, r.ok ? [] : r.failed); }
  if (!slow.length) report(true, AGAIN, "every asset was fast enough beside the other rows");
});
if (unchanged.length) {
  const why = `this release changes no file of these components, nor anything all model checks read, against the live ${liveRevision()}; the changed ones and three unlike ran (${models!.filter((id) => id !== asset).join(", ")}). Every component's after the release: bun run check --walks --run-on`;
  if (receipt) receipt.leftOut = { rows: unchanged, why };
  console.log(`left out, the model checks of ${unchanged.length} components: ${why}`);
}

// ---- 17. the rows, side by side; at the first failure the rest do not run, unless --run-on -----------------------------------
await runAll();
