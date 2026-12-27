// What makes `bun run check` a gate a release can stand on (release review, 2026-12-02): one check at a time on this Mac, a
// time limit that really ends a tool, the facts about the machine, and a receipt that `bun run deploy` asks for.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { Database } from "bun:sqlite";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir, totalmem } from "node:os";
import { join, relative, sep } from "node:path";
import { KILL_TREE, whenGone } from "./lifeline.ts";
import { ROOT } from "./timeline.ts";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------------------------------------ one check at a time
/** In a fixed folder, not $TMPDIR: that differs between a terminal, an app and a sandbox, and the lock must be one for the Mac. */
export const LOCK_FILE = process.env.SYNERGON_CHECK_LOCK || (process.platform === "win32" ? join(tmpdir(), "synergon-check.lock") : "/tmp/synergon-check.lock");
/** A machine with room for several pages and suites at once, and for two short checks: from 24 threads and 48 GB of memory on. */
export const ROOMY = availableParallelism() >= 24 && totalmem() >= 48e9;
export interface Holder { pid: number; root: string; command: string; started: string; now?: string }
const whoFile = (file: string) => file + ".who.json";
export function lockHolder(file = LOCK_FILE): Holder | null { try { return JSON.parse(readFileSync(whoFile(file), "utf8")); } catch { return null; } }

/** Whether a run is a `--short` one, by its command line. */
const isShort = (command: string) => command.split(" ").includes("--short");
/** Takes the machine-wide lock, waiting (and saying for whom) up to `waitMs`. The lock is an exclusive SQLite transaction on a
 *  small file: the operating system lets go of it when this process ends, however it ends, so nothing has to be cleaned up.
 *  Full checks that overlapped another session's failed in 6 of 9 runs, alone in 7 of 18 (1 and 2 December 2026).
 *  A roomy machine (`places` 2) has a second lock file: a --short run takes it while another folder's --short run holds the first. Every other
 *  run takes both, the first one first, so that no short run begins beside it and it waits only for the one under way. */
export async function holdLock(o: { file?: string; command: string; waitMs?: number; places?: 1 | 2; root?: string; say?: (line: string) => void }): Promise<{ note(now: string): void; release(): void }> {
  const first = o.file ?? LOCK_FILE, second = first + ".2", two = (o.places ?? (ROOMY ? 2 : 1)) === 2, short = isShort(o.command), root = o.root ?? ROOT;
  const say = o.say ?? ((l) => console.log(l)), until = Date.now() + (o.waitMs ?? 2 * 3600_000), held = new Map<string, Database>();
  const me: Holder = { pid: process.pid, root, command: o.command, started: new Date().toISOString() };
  const note = (now?: string) => { for (const file of held.keys()) try { writeFileSync(whoFile(file), JSON.stringify({ ...me, now })); } catch { /* only the message of a waiting check */ } };
  const drop = (file: string) => { const db = held.get(file); if (!db) return; rmSync(whoFile(file), { force: true }); try { db.exec("ROLLBACK"); db.close(); } catch { /* ending anyway */ } held.delete(file); };
  const release = () => { drop(second); drop(first); };
  const take = (file: string): boolean => {
    const db = new Database(file, { create: true });
    try { db.exec("PRAGMA busy_timeout = 0"); db.exec("BEGIN EXCLUSIVE"); }
    catch (e: any) { db.close(); if (!/SQLITE_BUSY/.test(String(e.code)) && !/locked/.test(String(e.message))) throw e; return false; }
    held.set(file, db); note(); return true;
  };
  process.on("exit", release);
  /** Whether it may begin; else the file it waits for. Two runs in one folder never go together: both write there. */
  const waitsFor = (): string | null => {
    if (!held.has(first) && !take(first)) { const h = two && short ? lockHolder(first) : null; return h && isShort(h.command) && h.root !== root && take(second) ? null : first; }
    if (!two || take(second)) { if (short) drop(second); return null; }
    if (short && lockHolder(second)?.root !== root) return null;
    if (short) drop(first);
    return second;
  };
  for (let told = 0, file; (file = waitsFor()); await sleep(500)) {
    const h = lockHolder(file), min = h ? Math.round((Date.now() - Date.parse(h.started)) / 60000) : 0;
    const who = h ? `pid ${h.pid} in ${h.root} (${h.command}, for ${min} min${h.now ? `, now: ${h.now}` : ""})` : "a run that has not said who it is";
    if (Date.now() >= until) { release(); throw new Error(`another check is running: ${who}`); }
    if (Date.now() - told > 60_000) { told = Date.now(); say(`waiting: another check is running on this Mac: ${who}. Checks at the same time make each other fail on time limits.`); }
  }
  return { note, release };
}

// ------------------------------------------------------------------------------------------------ running a tool
const children = (): [number, number][] => (spawnSync("ps", ["-axo", "pid=,ppid="], { encoding: "utf8" }).stdout ?? "").trim().split("\n").map((l) => l.trim().split(/\s+/).map(Number) as [number, number]);
/** A process and everything it started that still hangs from it. */
export function processTree(root: number): number[] { const rows = children(), out = [root]; for (let i = 0; i < out.length; i++) for (const [p, parent] of rows) if (parent === out[i]) out.push(p); return out; }
const WINDOWS = process.platform === "win32";
/** Windows has neither signals nor ps: taskkill ends a program and everything it started, at once. */
const endTree = (pid: number) => { spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" }); };
const signal = (pids: number[], s: NodeJS.Signals) => { for (const p of pids) try { process.kill(p, s); } catch { /* gone */ } };
const running = new Set<ChildProcess>();
/** For a check that is itself stopped: its tools end with it. */
export function endTools() { for (const c of running) if (c.pid) WINDOWS ? endTree(c.pid) : signal(processTree(c.pid), "SIGKILL"); running.clear(); }

export interface Ran { ok: boolean; status: number | null; out: string; stdout: string; seconds: number; hung: string | null }
/** Runs a tool to its end, or to `limitMs`: then SIGTERM to it and everything it started, and SIGKILL to what is left after
 *  `graceMs` (spawnSync's timeout sends one SIGTERM and then waits without end: a script with Playwright browsers was still there
 *  30 s later). `hung` then says what the tool printed last. The limits are safety nets, several times the usual duration, not
 *  speed limits: a busy Mac must not fail a check (debt report T-04). */
export async function runTool(cmd: string[], o: { limitMs: number; graceMs?: number; cwd?: string; env?: Record<string, string | undefined> }): Promise<Ran> {
  const t = performance.now(), child = spawn(cmd[0], cmd.slice(1), { cwd: o.cwd ?? ROOT, env: { ...process.env, ...o.env }, stdio: ["ignore", "pipe", "pipe"] });
  running.add(child);
  // a check that is killed outright takes this tool with it: the next check gets the lock at that moment and must not share the
  // machine with the rest of this one
  const callOff = child.pid ? whenGone(KILL_TREE, String(child.pid)) : () => {};
  let out = "", stdout = "", hung: string | null = null, failed = "";
  child.stdout!.setEncoding("utf8").on("data", (s: string) => { out += s; stdout += s; });
  child.stderr!.setEncoding("utf8").on("data", (s: string) => { out += s; });
  const status = await new Promise<number | null>((resolve) => {
    let grace: ReturnType<typeof setTimeout> | undefined;
    const timer = setTimeout(() => {
      const last = out.trimEnd().split("\n").at(-1)?.trim().slice(0, 300);
      hung = `no end after ${Math.round(o.limitMs / 1000)} s, so it hangs; stopped. The last it said: ${last || "nothing"}`;
      if (WINDOWS) { if (child.pid) endTree(child.pid); grace = setTimeout(() => resolve(null), 2000); return; }
      const tree = child.pid ? processTree(child.pid) : [];
      signal(tree, "SIGTERM");
      grace = setTimeout(() => { signal([...new Set([...tree, ...(child.pid ? processTree(child.pid) : [])])], "SIGKILL"); setTimeout(() => resolve(null), 2000); }, o.graceMs ?? 5000);
    }, o.limitMs);
    const done = (code: number | null) => { clearTimeout(timer); clearTimeout(grace); resolve(code); };
    // the rest of the output comes before "close"; a grandchild that keeps the output open must not hold the check
    child.on("close", done); child.on("exit", (code) => setTimeout(() => done(code), 2000));
    child.on("error", (e) => { failed = e.message; clearTimeout(timer); resolve(null); });
  });
  running.delete(child); callOff();
  if (failed) out += `\n${cmd[0]}: ${failed}`;
  return { ok: status === 0 && !hung, status, out, stdout, seconds: (performance.now() - t) / 1000, hung };
}

// ------------------------------------------------------------------------------------------------ the machine
const say1 = (cmd: string, args: string[]) => { const r = spawnSync(cmd, args, { encoding: "utf8", timeout: 60_000, maxBuffer: 1 << 28 }); return r.status === 0 ? r.stdout.trim() : ""; };
/** "AC Power", "Battery Power" (macOS), or "unknown". */
export const powerSource = () => /'([^']+)'/.exec(process.platform === "darwin" ? say1("pmset", ["-g", "batt"]) : "")?.[1] ?? "unknown";
/** Keeps the Mac from idling to sleep while this process runs (a closed lid still sleeps). */
export function stayAwake() { if (process.platform === "darwin") { const c = spawn("caffeinate", ["-i", "-w", String(process.pid)], { stdio: "ignore", detached: true }); c.on("error", () => {}); c.unref(); } }

export interface Sleep { from: string; until: string; why: string }
/** The sleeps that overlap the time from `start` to `end` (ms), from the text of `pmset -g log`. */
export function sleepsIn(log: string, start: number, end: number): Sleep[] {
  const out: Sleep[] = []; let from: { at: number; why: string } | null = null;
  const add = (until: number) => { if (from && until > start && from.at < end) out.push({ from: new Date(from.at).toISOString(), until: new Date(until).toISOString(), why: from.why }); from = null; };
  for (const line of log.split("\n")) {
    const m = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d) ([+-]\d\d)(\d\d) (Sleep|Wake|DarkWake)\s+(.*)$/.exec(line);
    if (!m) continue;
    const at = Date.parse(`${m[1]}T${m[2]}${m[3]}:${m[4]}`);
    if (m[5] === "Sleep") from ??= { at, why: /'([^']+)'/.exec(m[6])?.[1] ?? "unknown reason" }; else add(at);
  }
  if (from) add(end);
  return out;
}
/** The Mac's sleeps since `start`. The log takes 5 s to read, so it is read only when the system says it has woken since. */
export function sleepsSince(start: number): Sleep[] {
  if (process.platform !== "darwin") return [];
  const woke = Number(/sec = (\d+)/.exec(say1("sysctl", ["-n", "kern.waketime"]))?.[1] ?? 0) * 1000;
  if (woke < start) return [];
  const found = sleepsIn(say1("pmset", ["-g", "log"]), start, Date.now());
  return found.length ? found : [{ from: "unknown", until: new Date(woke).toISOString(), why: "the system woke during the run; its log names no sleep" }];
}
export const versions = (chrome: string | null) => ({ bun: `${Bun.version}+${Bun.revision.slice(0, 9)}`, chrome: chrome ? say1(chrome, ["--version"]) : "none", system: `${process.platform} ${process.arch} ${say1("uname", ["-r"])}` });

// ------------------------------------------------------------------------------------------------ what was checked
/** One hash over every file of a distribution, its path and its bytes; the deploy's own receipt is not part of it. */
export function distDigest(dist: string): string | null {
  if (!existsSync(join(dist, "version.json"))) return null;
  const files: string[] = [], walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : files.push(relative(dist, p).split(sep).join("/")); } };
  walk(dist);
  const h = createHash("sha256");
  for (const f of files.filter((x) => x !== "deploy-receipt.json").sort()) h.update(f).update("\0").update(createHash("sha256").update(readFileSync(join(dist, f))).digest()).update("\0");
  return h.digest("hex");
}

// ------------------------------------------------------------------------------------------------ the receipt
export interface CheckReceipt {
  format: 1; result: "passed" | "failed" | "aborted";
  /** true for a whole `bun run check`: without --asset, --build and the options of a partial run (PARTIAL_RUNS) */
  complete: boolean;
  commit: string | null; tree: string | null; treeAtEnd: string | null;
  command: string; started: string; finished: string; seconds: number;
  versions: { bun: string; chrome: string; system: string };
  power: { start: string; end: string };
  /** a run with a sleep says nothing about times, and a limit may have failed for that alone */
  sleeps: Sleep[]; timingsVoid: boolean;
  checks: { name: string; result: "ok" | "warn" | "FAIL"; summary: string; seconds: number }[];
  /** the rows that did not run because the run stopped at its first failure (none with --run-on, which runs every row) */
  notRun?: string[]; runOn?: boolean;
  /** the rows a whole run left out before a release, and why: the model checks of the components the release does not change
   *  (tools/walked.ts modelChecked). They are owed after it (`bun run check --walks`), and the release says so. */
  leftOut?: { rows: string[]; why: string };
  /** the distribution the run built and checked */
  dist: { revision: string; built: string; digest: string } | null;
}
/** The options of `bun run check` that make it a partial run, whose receipt never counts for a push to main or a release: the run without
 *  the browser, the world's short check, the short check of a commit on a branch, the walks after a release, and an asset's part of a whole run. */
export const PARTIAL_RUNS = ["--fast", "--worlds", "--short", "--walks", "--nested"] as const;
export const partialRun = (args: readonly string[]) => PARTIAL_RUNS.some((o) => args.includes(o));
export const RECEIPTS = join(ROOT, "work", "check-receipts");
export function writeReceipt(r: CheckReceipt, dir = RECEIPTS): string {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${r.started.replace(/[-:]/g, "").replace(/\.\d+/, "")}-${r.complete ? "full" : "part"}-${r.result}.json`);
  writeFileSync(file, JSON.stringify(r, null, 1) + "\n");
  for (const old of readdirSync(dir).filter((f) => f.endsWith(".json")).sort().slice(0, -40)) rmSync(join(dir, old), { force: true });
  return file;
}
/** The receipts of whole runs on this tree, oldest first. */
export function receiptsFor(tree: string | null, dir = RECEIPTS): CheckReceipt[] {
  if (!tree || !existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith(".json")).sort().flatMap((f) => { try { const r = JSON.parse(readFileSync(join(dir, f), "utf8")); return r.format === 1 && r.complete && r.tree === tree ? [r as CheckReceipt] : []; } catch { return []; } });
}
export const failedChecks = (r: CheckReceipt) => [...new Set(r.checks.filter((c) => c.result === "FAIL").map((c) => c.name))];
/** What a release is about to ship, as the deploy finds it, to hold against the receipt. */
export interface ReleaseState {
  /** none of the program's own files is uncommitted (tools/source.ts) */
  clean: boolean;
  /** the commit's tree of the program's own files, and its short revision */
  commitTree: string | null; revision: string;
  /** what dist/version.json says it was built from, and the hash of dist/ as it is now */
  distBuiltFrom: { revision: string; dirty: boolean } | null; dist: string | null;
  /** Bun and Chrome as `versions()` gives them now */
  versions: { bun: string; chrome: string };
  /** the failed checks the releaser accepts by name (`--force-check`) */
  forced: string[];
}
const RUN_CHECK = "run `bun run check` on this clean commit (it leaves the receipt and the dist/ a release ships), then deploy";
/** Why the last whole check of this tree does not allow its release, or null. The deploy runs no check of its own: it ships a
 *  clean commit whose exact files a whole `bun run check` passed, with the very dist/ that check built and tested, on the Bun
 *  and Chrome of that check. `forced`: the failed checks the releaser accepts by name; they must be exactly the ones that
 *  failed, so nobody waves through a failure they have not read, and only in a run that ran every row (--run-on). */
export function receiptRefusal(receipts: CheckReceipt[], want: ReleaseState): string | null {
  if (!want.clean) return `the working tree has uncommitted changes; a release ships a commit. Commit them, then ${RUN_CHECK}`;
  const r = receipts.at(-1);
  if (!r) return `there is no receipt of a whole \`bun run check\` of exactly these files (work/check-receipts/): ${RUN_CHECK}`;
  if (!want.commitTree || r.tree !== want.commitTree) return `the check of ${r.started} ran on the files ${r.tree?.slice(0, 12) ?? "unknown"}, not on the tree of commit ${want.revision} (${want.commitTree?.slice(0, 12) ?? "unknown"}): ${RUN_CHECK}`;
  if (r.treeAtEnd !== r.tree) return `files changed while the check of ${r.started} ran, so it says nothing about either state; run it again`;
  if (r.result === "aborted") return `the check of ${r.started} did not reach its end${r.checks.length ? ` (last: ${r.checks.at(-1)!.name})` : ""}; run it again`;
  const failed = failedChecks(r), open = failed.filter((n) => !want.forced.includes(n)), odd = want.forced.filter((n) => !failed.includes(n));
  if (r.notRun?.length) return `the check of ${r.started} stopped at its first failure (${failed.join(", ") || "unknown"}), and ${r.notRun.length} row(s) did not run (${r.notRun.slice(0, 5).join(", ")}${r.notRun.length > 5 ? ", …" : ""}). Fix it and ${RUN_CHECK}; to release in spite of a failure, \`bun run check --run-on\` must first run every row`;
  if (open.length) return `the check of ${r.started} failed: ${open.join(", ")}. Fix it, or, having read why it failed, release in spite of it with --force-check ${JSON.stringify(failed.join(","))}; that is written into the deploy receipt`;
  if (odd.length) return `--force-check names ${odd.join(", ")}, which did not fail in the check of ${r.started}${failed.length ? ` (failed: ${failed.join(", ")})` : " (nothing failed)"}`;
  if (!r.dist) return `the check of ${r.started} built no dist/`;
  if (r.dist.digest !== want.dist) return `dist/ is not the one that was checked at ${r.started} (${r.dist.revision}, built ${r.dist.built}): it was built again or changed since; ${RUN_CHECK}`;
  if (!want.distBuiltFrom || want.distBuiltFrom.dirty || want.distBuiltFrom.revision !== want.revision) return `dist/ was built from ${want.distBuiltFrom ? want.distBuiltFrom.revision + (want.distBuiltFrom.dirty ? " with uncommitted changes" : "") : "nothing known"}, not from the clean commit ${want.revision}, and it carries that revision: ${RUN_CHECK}`;
  for (const k of ["bun", "chrome"] as const) if (r.versions[k] !== want.versions[k]) return `the check of ${r.started} ran with ${k === "bun" ? "Bun" : "Chrome"} ${r.versions[k]}, this machine now has ${want.versions[k]}: ${RUN_CHECK}`;
  return null;
}

// ------------------------------------------------------------------------------------------------ the rows, side by side
/** Where a row runs. "first": one at a time before all others, because it writes in the folder the others work in, or reads all of it;
 *  "browser": it opens a page that draws in 3-D; "alone": it judges by the clock, so nothing runs beside it, after all others; "tests": the rest. */
export type Lane = "first" | "tests" | "browser" | "alone";
/** A row of a check run: its name, the rows it needs to have run before it (what they leave behind), an estimate of its seconds
 *  for when no receipt knows it, the names its results are reported under (default: its name), and its lane (default "tests"). */
export interface Row { name: string; needs?: string[]; estimate: number; reports?: string[]; lane?: Lane }
/** The seconds each reported result took in the newest receipt of a whole run that has it (several results of one name in a run are added up);
 *  a partial run is left out, because a row of one name may run less there (one asset's editions and kit tests, the tools without the browser),
 *  and so are runs in which the Mac slept and a result without a finite time (a damaged receipt must not stop a run). */
export function lastSeconds(dir = RECEIPTS): Map<string, number> {
  const out = new Map<string, number>();
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
    let r: CheckReceipt; try { r = JSON.parse(readFileSync(join(dir, f), "utf8")); } catch { continue; }
    if (r.format !== 1 || !r.complete || r.timingsVoid || !Array.isArray(r.checks)) continue;
    const run = new Map<string, number>();
    for (const c of r.checks) if (typeof c?.name === "string" && Number.isFinite(c.seconds) && c.seconds >= 0) run.set(c.name, (run.get(c.name) ?? 0) + c.seconds);
    for (const [n, s] of run) out.set(n, s);
  }
  return out;
}
/** Under this many seconds a row is quick. */
const QUICK_S = 15;
/** The order in which the lanes take the rows: what other rows need; the quick ones, so that a cheap fault is known early; then the longest first, so that no long row is left to run by itself at the end. Ties keep the order given. */
export function inOrder<R extends Row>(rows: R[], seconds: (r: R) => number): R[] {
  const by = new Map<string, R>();
  for (const r of rows) { if (by.has(r.name)) throw new Error(`two rows named ${r.name}`); by.set(r.name, r); }
  const cycle = (r: R, path: string[]): void => {
    for (const n of r.needs ?? []) { if (path.includes(n)) throw new Error(`the rows need each other: ${[...path, n].join(" → ")}`); const d = by.get(n); if (d) cycle(d, [...path, n]); }
  };
  for (const r of rows) cycle(r, [r.name]);
  const needed = new Set(rows.flatMap((r) => r.needs ?? []));
  // a time that is not a finite number counts as the row's own estimate
  const own = (r: R) => { const s = seconds(r); return Number.isFinite(s) ? s : Number.isFinite(r.estimate) ? r.estimate : 0; };
  const rank = (r: R) => needed.has(r.name) ? 0 : own(r) < QUICK_S ? 1 : 2;
  return [...rows].sort((a, b) => rank(a) - rank(b) || (rank(a) === 2 ? own(b) - own(a) : 0));
}
/** Part `k` of `n` of the rows (`--part k/n`: GitHub runs the parts side by side, each on a machine of its own). What other rows need runs in
 *  every part that has a row needing it; every other row is in exactly one part. Shared out by the rows' estimates and never by the times of a
 *  receipt: every machine must come to the same parts. The longest first, each to the part with the least so far. */
export function partOf<R extends Row>(rows: R[], k: number, n: number): R[] {
  const by = new Map(rows.map((r) => [r.name, r])), needed = new Set(rows.flatMap((r) => r.needs ?? [])), load = Array.from({ length: n }, () => 0), mine = new Set<string>();
  for (const r of rows.filter((x) => !needed.has(x.name)).sort((a, b) => b.estimate - a.estimate)) {
    const to = load.indexOf(Math.min(...load)); load[to]! += r.estimate;
    if (to === k - 1) mine.add(r.name);
  }
  // a set that grows while it is read: what a needed row needs comes along, too
  for (const name of mine) for (const need of by.get(name)?.needs ?? []) if (by.has(need)) mine.add(need);
  return rows.filter((r) => mine.has(r.name));
}
/** Runs the rows, each once what it needs has run (a need that is not among the rows is no wait): those of "first" one after another, then
 *  as many of "tests" and of "browser" at a time as `lanes` says, then those of "alone" one after another. Once a row has failed no other
 *  starts, `stop` is told which are under way, to end them, and all that did not run to their end are returned for the receipt; with `runOn`
 *  every row runs and every failure is reported in one run. No row is tried a second time. */
export async function runRows<R extends Row & { run: () => Promise<void> }>(order: R[], o: { runOn: boolean; failed: () => boolean; lanes: { tests: number; browser: number }; stop: (underWay: string[]) => void }): Promise<string[]> {
  const left = new Set(order), ended = new Set<string>(), under = new Map<R, Promise<void>>(), names = new Set(order.map((r) => r.name));
  const halted = () => o.failed() && !o.runOn, lane = (r: R) => r.lane ?? "tests", busy = (l: Lane) => [...under.keys()].filter((r) => lane(r) === l).length;
  for (const part of [{ first: 1 }, o.lanes, { alone: 1 }] as Partial<Record<Lane, number>>[]) for (;;) {
    for (const r of order) if (!halted() && left.has(r) && busy(lane(r)) < (part[lane(r)] ?? 0) && (r.needs ?? []).every((n) => !names.has(n) || ended.has(n))) {
      left.delete(r); under.set(r, r.run().then(() => { under.delete(r); ended.add(r.name); }));
    }
    if (under.size) await Promise.race(under.values());
    if (halted()) { const cut = [...under.keys()].map((r) => r.name); if (cut.length) o.stop(cut); return [...cut, ...[...left].map((r) => r.name)]; }
    if (!under.size && ![...left].some((r) => part[lane(r)] && (r.needs ?? []).every((n) => !names.has(n) || ended.has(n)))) break;
  }
  if (left.size) throw new Error(`rows that could never run, because they need one of a later lane: ${[...left].map((r) => r.name).join(", ")}`);
  return [];
}
