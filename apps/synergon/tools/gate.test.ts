// The gate around `bun run check` (tools/gate.ts): one check at a time, a time limit that ends what it started, the sleeps of the
// Mac, and the receipt that a release asks for.
import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serveFolder } from "./dist.ts";
import { distDigest, failedChecks, holdLock, inOrder, lastSeconds, lockHolder, partialRun, partOf, receiptRefusal, receiptsFor, runRows, runTool, sleepsIn, writeReceipt, type CheckReceipt, type ReleaseState, type Row } from "./gate.ts";

const dir = mkdtempSync(join(tmpdir(), "gate-test-"));
const base0 = (): CheckReceipt => ({ format: 1, result: "passed", complete: true, commit: "abc1234", tree: "t1", treeAtEnd: "t1", command: "check", started: "2026-12-02T18:00:00.000Z", finished: "2026-12-02T18:09:00.000Z", seconds: 540, versions: { bun: "1", chrome: "1", system: "1" },
  power: { start: "AC Power", end: "AC Power" }, sleeps: [], timingsVoid: false, checks: [], dist: { revision: "abc1234", built: "2026-12-02T18:05:00Z", digest: "d1" } });
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const until = async (what: () => boolean, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms; await Bun.sleep(20)) if (what()) return true; return what(); };

const WINDOWS = process.platform === "win32";
describe("one check at a time", () => {
  const GATE = JSON.stringify(join(import.meta.dir, "gate.ts"));
  const holder = async (file: string, extra = "") => {
    const p = Bun.spawn([process.execPath, "-e", `import { holdLock, runTool } from ${GATE}; const l = await holdLock({ file: ${JSON.stringify(file)}, command: "bun run check --stand-in" }); l.note("after 'types'"); console.log("held"); ${extra} await Bun.sleep(60000);`], { stdout: "pipe", stderr: "inherit" });
    const r = p.stdout.getReader(), d = new TextDecoder(); let text = ""; while (!text.includes("held")) { const { value, done } = await r.read(); if (done) throw new Error("no lock"); text += d.decode(value); }
    return p;
  };
  test("a second one is told who runs, and gets the lock the moment the first is killed outright", async () => {
    const file = join(dir, "a.lock"), first = await holder(file), said: string[] = [];
    expect(lockHolder(file)).toMatchObject({ pid: first.pid, command: "bun run check --stand-in", now: "after 'types'" });
    await expect(holdLock({ file, command: "second", waitMs: 0 })).rejects.toThrow(`another check is running: pid ${first.pid} in `);
    const waiting = holdLock({ file, command: "third", say: (l) => said.push(l) });
    expect(await until(() => said.length > 0)).toBe(true);
    expect(said[0]).toContain("waiting: another check is running on this Mac: pid"); expect(said[0]).toContain("now: after 'types'");
    first.kill("SIGKILL"); await first.exited;
    const t = performance.now(), l = await waiting;
    expect(performance.now() - t).toBeLessThan(2000);
    expect(lockHolder(file)?.pid).toBe(process.pid);
    l.release(); expect(lockHolder(file)).toBeNull();
    const again = await holdLock({ file, command: "fourth", waitMs: 0 }); again.release();
  }, 30_000);
  test("a roomy machine runs two short checks from two folders; every other check has it to itself, and no short one begins beside it", async () => {
    const file = join(dir, "c.lock"), run = (root: string, command = "bun run check --short", places: 1 | 2 = 2) => holdLock({ file, root, command, places, waitMs: 0 });
    const refused = (p: Promise<unknown>) => p.then(() => "began", (e: Error) => /in (\w+) \(/.exec(e.message)?.[1]);
    const a = await run("a");
    expect([await refused(run("a")), await refused(run("w", "bun run check")), await refused(run("w", "bun run check --walks"))]).toEqual(["a", "a", "a"]);
    const b = await run("b");
    expect(await refused(run("c"))).toBe("a");
    a.release();   // the first place is free: not for the folder that holds the second, nor for a whole check
    expect([await refused(run("b")), await refused(run("w", "bun run check"))]).toEqual(["b", "b"]);
    (await run("c")).release(); b.release();
    const whole = await run("w", "bun run check"); expect(await refused(run("a"))).toBe("w"); whole.release();
    const small = await run("a", undefined, 1); expect(await refused(run("b", undefined, 1))).toBe("a"); small.release();
  });
  // Not on Windows, which has no signals: there nothing ends a tool or a browser when its check is killed outright (tools/lifeline.ts).
  test.skipIf(WINDOWS)("a killed check takes the tool it was running with it", async () => {
    const pidFile = join(dir, "tool.pid"), first = await holder(join(dir, "b.lock"), `void runTool(["bash", "-c", "sleep 47 & echo $! > ${pidFile}; wait"], { limitMs: 60000 });`);
    let pid = 0; expect(await until(() => { try { pid = Number(readFileSync(pidFile, "utf8")); return pid > 0; } catch { return false; } })).toBe(true);
    expect(alive(pid)).toBe(true);
    first.kill("SIGKILL"); await first.exited;
    expect(await until(() => !alive(pid))).toBe(true);
  }, 30_000);
});

describe("a time limit that ends a tool", () => {
  test("a tool in time", async () => { const r = await runTool(["bash", "-c", "echo out; echo err >&2; exit 3"], { limitMs: 10_000 }); expect([r.ok, r.status, r.hung, r.stdout]).toEqual([false, 3, null, "out\n"]); expect(r.out).toContain("err"); });
  test.skipIf(!WINDOWS)("on Windows: the tool and its child are both gone, and the message says what it did last", async () => {
    const f = join(dir, "child.pid"), code = `const c = require("node:child_process").spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"]); require("node:fs").writeFileSync(${JSON.stringify(f)}, String(c.pid)); console.log("step 4: waiting for the tags"); setInterval(() => {}, 1000);`;
    const r = await runTool([process.execPath, "-e", code], { limitMs: 1500 });
    expect(r.ok).toBe(false); expect(r.hung).toContain("The last it said: step 4: waiting for the tags");
    const pid = Number(readFileSync(f, "utf8")); expect(await until(() => !alive(pid))).toBe(true);
  }, 30_000);
  test.skipIf(WINDOWS)("one that ignores SIGTERM, with a child of its own: both gone after the grace, and the message says what it did last", async () => {
    const f = join(dir, "stubborn.pids");
    const r = await runTool(["bash", "-c", `trap '' TERM; (trap '' TERM; echo $BASHPID >> ${f}; while :; do sleep 0.2; done) & echo $! > ${f}; echo "step 4: waiting for the tags"; wait; while :; do sleep 0.2; done`], { limitMs: 700, graceMs: 500 });
    expect(r.ok).toBe(false); expect(r.hung).toBe("no end after 1 s, so it hangs; stopped. The last it said: step 4: waiting for the tags");
    expect(r.seconds).toBeLessThan(5);
    const pids = readFileSync(f, "utf8").split("\n").map(Number).filter(Boolean);
    expect(pids.length).toBeGreaterThan(0); expect(await until(() => pids.every((p) => !alive(p)))).toBe(true);
  }, 20_000);
  test("a program that does not exist", async () => { const r = await runTool(["/no/such/program"], { limitMs: 5000 }); expect(r.ok).toBe(false); expect(r.out).toContain("/no/such/program"); });
});

test("the Mac's sleeps from pmset's log", () => {
  const log = ["2026-12-02 16:15:33 +0100 Sleep               \tEntering Sleep state due to 'Sleep Service Back to Sleep':TCPKeepAlive=active", "2026-12-02 16:16:17 +0100 DarkWake            \tDarkWake from Deep Idle", "2026-12-02 16:17:00 +0100 Assertions          \tPID 1 'x'",
    "2026-12-02 16:17:50 +0100 Sleep               \tEntering Sleep state due to 'Clamshell Sleep':TCPKeepAlive=active", "2026-12-02 16:18:29 +0100 Wake                \tWake from Deep Idle"].join("\n"), at = (t: string) => Date.parse(`2026-12-02T${t}+01:00`);
  expect(sleepsIn(log, at("16:00:00"), at("16:30:00")).map((s) => s.why)).toEqual(["Sleep Service Back to Sleep", "Clamshell Sleep"]);
  expect(sleepsIn(log, at("16:17:00"), at("16:30:00"))).toEqual([{ from: "2026-12-02T15:17:50.000Z", until: "2026-12-02T15:18:29.000Z", why: "Clamshell Sleep" }]);
  expect(sleepsIn(log, at("16:18:00"), at("16:18:10"))).toHaveLength(1);   // started in a sleep
  expect(sleepsIn(log, at("16:19:00"), at("16:30:00"))).toEqual([]);
});

describe("the receipt", () => {
  const base: CheckReceipt = { format: 1, result: "passed", complete: true, commit: "abc1234", tree: "t1", treeAtEnd: "t1", command: "check", started: "2026-12-02T18:00:00.000Z", finished: "2026-12-02T18:09:00.000Z", seconds: 540, versions: { bun: "1", chrome: "1", system: "1" },
    power: { start: "AC Power", end: "AC Power" }, sleeps: [], timingsVoid: false, checks: [{ name: "types", result: "ok", summary: "", seconds: 4 }, { name: "live screen content", result: "ok", summary: "", seconds: 40 }], dist: { revision: "abc1234", built: "2026-12-02T18:05:00Z", digest: "d1" } };
  const failed: CheckReceipt = { ...base, result: "failed", checks: [...base.checks.slice(0, 1), { name: "live screen content", result: "FAIL", summary: "", seconds: 40 }, { name: "several people", result: "FAIL", summary: "", seconds: 40 }] };
  // what the deploy finds: a clean checkout of commit abc1234 (tree t1), the dist/ the check built, the same Bun and Chrome
  const here: ReleaseState = { clean: true, commitTree: "t1", revision: "abc1234", distBuiltFrom: { revision: "abc1234", dirty: false }, dist: "d1", versions: { bun: "1", chrome: "1" }, forced: [] };
  const ask = (r: CheckReceipt[], forced: string[] = [], dist: string | null = "d1", more: Partial<ReleaseState> = {}) => receiptRefusal(r, { ...here, dist, forced, ...more });
  test("only a whole, passed run on these files and this dist/ allows a release", () => {
    expect(ask([base])).toBeNull();
    // a run that left out the model checks of unchanged components allows it as well; the release says what was left out
    expect(ask([{ ...base, leftOut: { rows: ["asset a-pump", "asset a-valve"], why: "this release changes no file of these components" } }])).toBeNull();
    expect(ask([])).toContain("there is no receipt of a whole `bun run check`");
    expect(ask([])).toContain("run `bun run check` on this clean commit");
    expect(ask([{ ...base, treeAtEnd: "t2" }])).toContain("files changed while the check");
    expect(ask([{ ...base, result: "aborted" }])).toContain("did not reach its end (last: live screen content)");
    expect(ask([{ ...base, dist: null }])).toContain("built no dist/");
    expect(ask([base], [], "d2")).toContain("dist/ is not the one that was checked");
    expect(ask([base], [], null)).toContain("dist/ is not the one that was checked");
  });
  test("a deploy ships against the receipt only from a clean tree, the commit's own tree, the dist/ that was tested, the same Bun and Chrome", () => {
    // (a) uncommitted changes: refused, whatever the receipt
    expect(ask([base], [], "d1", { clean: false })).toContain("the working tree has uncommitted changes");
    // (b) the receipt is of other files than the commit's tree (a check run before the last change, or on another commit)
    expect(ask([{ ...base, tree: "t0", treeAtEnd: "t0" }])).toContain("not on the tree of commit abc1234");
    expect(ask([base], [], "d1", { commitTree: null })).toContain("not on the tree of commit");
    // (c) dist/ is not byte for byte the one the check built and tested: built again, changed, missing, or carrying another revision
    expect(ask([base], [], "d2")).toContain("dist/ is not the one that was checked");
    expect(ask([base], [], "d1", { distBuiltFrom: { revision: "abc1234", dirty: true } })).toContain("not from the clean commit abc1234");
    expect(ask([base], [], "d1", { distBuiltFrom: { revision: "fff0000", dirty: false } })).toContain("dist/ was built from fff0000");
    expect(ask([base], [], "d1", { distBuiltFrom: null })).toContain("dist/ was built from nothing known");
    // Bun or Chrome differ from the ones the check ran with
    expect(ask([base], [], "d1", { versions: { bun: "2", chrome: "1" } })).toContain("ran with Bun 1, this machine now has 2");
    expect(ask([base], [], "d1", { versions: { bun: "1", chrome: "Chrome 2" } })).toContain("ran with Chrome 1, this machine now has Chrome 2");
  });
  test("a run that stopped at its first failure names the rows it did not run, and allows no release, not even a forced one", () => {
    const stopped: CheckReceipt = { ...base, result: "failed", checks: [...base.checks.slice(0, 1), { name: "wiki lint", result: "FAIL", summary: "", seconds: 0.1 }], notRun: ["editions", "server", "dist"] };
    expect(ask([stopped])).toContain("stopped at its first failure (wiki lint), and 3 row(s) did not run (editions, server, dist)");
    expect(ask([stopped], ["wiki lint"])).toContain("`bun run check --run-on` must first run every row");
    // the same failure in a run that ran every row (--run-on) may be forced by name, as before
    expect(ask([{ ...stopped, notRun: [], runOn: true }], ["wiki lint"])).toBeNull();
    const d = join(dir, "stopped"); writeReceipt(stopped, d);
    expect(receiptsFor("t1", d)[0]!.notRun).toEqual(["editions", "server", "dist"]);
  });
  test("the last run counts; an earlier pass does not", () => { expect(ask([base, failed])).toContain("failed: live screen content, several people"); expect(ask([failed, base])).toBeNull(); });
  test("--force-check must name exactly the failed checks", () => {
    expect(ask([failed], ["live screen content", "several people"])).toBeNull();
    expect(ask([failed], ["live screen content"])).toContain("failed: several people. Fix it, or");
    expect(ask([failed], ["live screen content", "several people", "types"])).toContain("--force-check names types, which did not fail");
    expect(ask([base], ["types"])).toContain("(nothing failed)");
    expect(ask([{ ...failed, treeAtEnd: "t2" }], ["live screen content", "several people"])).toContain("files changed");
    expect(failedChecks(failed)).toEqual(["live screen content", "several people"]);
  });
  test("kept in a folder, found by the tree; runs with --fast or of one asset do not count", () => {
    const d = join(dir, "receipts");
    writeReceipt(base, d); writeReceipt({ ...failed, started: "2026-12-02T19:00:00.000Z" }, d); writeReceipt({ ...base, started: "2026-12-02T20:00:00.000Z", complete: false }, d); writeReceipt({ ...base, started: "2026-12-02T21:00:00.000Z", tree: "t2" }, d);
    writeFileSync(join(d, "20270101T000000Z-broken.json"), "{");
    expect(readdirSync(d)).toContain("20261202T180000Z-full-passed.json");
    expect(receiptsFor("t1", d).map((r) => r.result)).toEqual(["passed", "failed"]); expect(receiptsFor(null, d)).toEqual([]); expect(receiptsFor("t1", join(dir, "none"))).toEqual([]);
  });
  test("--fast, --worlds, --short, --walks and an asset's part (--nested) make a partial run, whose receipt never counts; --run-on and --no-wait do not", () => {
    for (const o of ["--fast", "--worlds", "--short", "--walks", "--nested"]) expect(partialRun(["--run-on", o])).toBe(true);
    expect(partialRun(["--short", "--asset", "an-asset"])).toBe(true);
    expect(partialRun([])).toBe(false); expect(partialRun(["--run-on", "--no-wait"])).toBe(false);
  });
});

describe("the rows side by side: their order, their lanes and the stop at the first failure", () => {
  // the shape of tools/check.ts: the editions are needed by most rows, dist/ by a few, and both cost more than the cheap rows
  const rows: Row[] = [
    { name: "editions", estimate: 100 }, { name: "server", needs: ["editions"], estimate: 228 }, { name: "types", estimate: 12 },
    { name: "dist", needs: ["editions"], estimate: 25 }, { name: "deploy checks", needs: ["dist"], estimate: 35 }, { name: "wiki lint", estimate: 0.1 },
    { name: "releases", needs: ["editions"], estimate: 3 }, { name: "jobs", needs: ["editions"], estimate: 40 }, { name: "setup script", estimate: 24 },
  ];
  const names = (r: Row[]) => r.map((x) => x.name);
  test("what others need, then the quick ones as given, then the longest first; two of a name and a circle are refused", () => {
    expect(names(inOrder(rows, (r) => r.estimate))).toEqual(["editions", "dist", "types", "wiki lint", "releases", "server", "jobs", "deploy checks", "setup script"]);
    expect(() => inOrder([{ name: "a", needs: ["b"], estimate: 1 }, { name: "b", needs: ["a"], estimate: 1 }], () => 1)).toThrow("need each other");
    expect(() => inOrder([{ name: "a", estimate: 1 }, { name: "a", estimate: 2 }], () => 1)).toThrow("two rows named a");
  });
  test("in parts: every row in exactly one, what others need in each part that has a row needing it, no part much longer than another", () => {
    const many: Row[] = [...rows, ...Array.from({ length: 135 }, (_, i) => ({ name: `asset ${i}`, needs: ["editions"], estimate: 16 }))];
    for (const n of [1, 2, 4, 7]) {
      const parts = Array.from({ length: n }, (_, i) => partOf(many, i + 1, n)), all = parts.flatMap(names), shared = ["editions", "dist"];
      expect(all.filter((x) => !shared.includes(x)).sort()).toEqual(names(many).filter((x) => !shared.includes(x)).sort());
      expect([...new Set(all)].sort()).toEqual(names(many).sort());
      for (const p of parts) { for (const r of p) for (const need of r.needs ?? []) expect(names(p)).toContain(need); expect(new Set(names(p)).size).toBe(p.length); }
      const long = parts.map((p) => p.filter((r) => !shared.includes(r.name)).reduce((s, r) => s + r.estimate, 0));
      expect(Math.max(...long) - Math.min(...long)).toBeLessThanOrEqual(16);
    }
    expect(names(partOf(many, 1, 1))).toEqual(names(many));
    // a need of a need comes along
    expect(names(partOf([{ name: "a", estimate: 1 }, { name: "b", needs: ["a"], estimate: 1 }, { name: "c", needs: ["b"], estimate: 1 }], 1, 1))).toEqual(["a", "b", "c"]);
  });
  test("GitHub's workflow runs every part once, and its last job answers for all of them", () => {
    const flow = Bun.YAML.parse(readFileSync(join(import.meta.dir, "../../../.github/workflows/synergon.yml"), "utf8")) as any, parts: string[] = flow.jobs.part.strategy.matrix.part;
    expect(parts).toEqual(parts.map((_, i) => `${i + 1}/${parts.length}`));
    expect(flow.jobs.part.strategy["fail-fast"]).toBe(false);
    expect(flow.jobs.part.steps.at(-1).run).toBe("bun run check --fast --run-on --part ${{ matrix.part }}");
    expect([flow.jobs.check.needs, flow.jobs.check.if]).toEqual(["part", "always()"]);
  });
  test("the times come from the newest receipt of a whole run that has the row; a partial run, or one in which the Mac slept, does not count", () => {
    const d = join(dir, "times");
    writeReceipt({ ...base0(), started: "2026-12-01T10:00:00.000Z", checks: [{ name: "types", result: "ok", summary: "", seconds: 30 }, { name: "jobs", result: "ok", summary: "", seconds: 40 }] }, d);
    writeReceipt({ ...base0(), started: "2026-12-02T10:00:00.000Z", checks: [{ name: "types", result: "ok", summary: "", seconds: 12 }, { name: "library copy", result: "ok", summary: "", seconds: 0.1 }, { name: "library copy", result: "ok", summary: "", seconds: 0.2 }] }, d);
    writeReceipt({ ...base0(), started: "2026-12-03T10:00:00.000Z", timingsVoid: true, checks: [{ name: "types", result: "ok", summary: "", seconds: 900 }] }, d);
    // a partial run (--short, --worlds, --asset, --fast) may run a row of the same name on less: its times are not the whole row's
    writeReceipt({ ...base0(), started: "2026-12-04T10:00:00.000Z", complete: false, checks: [{ name: "jobs", result: "ok", summary: "", seconds: 4 }] }, d);
    const t = lastSeconds(d);
    expect([t.get("types"), t.get("jobs")]).toEqual([12, 40]); expect(t.get("library copy")).toBeCloseTo(0.3);
    expect(lastSeconds(join(dir, "no-receipts")).size).toBe(0);
  });
  test("a damaged receipt (a time that is missing or not a number) leaves the row at its estimate and stops nothing", () => {
    const d = join(dir, "damaged");
    writeReceipt({ ...base0(), checks: [{ name: "types", result: "ok", summary: "", seconds: 12 }, { name: "server", result: "ok", summary: "" } as any, { name: "jobs", result: "ok", summary: "", seconds: "x" } as any, { name: "dist", result: "ok", summary: "", seconds: null } as any] }, d);
    const t = lastSeconds(d);
    expect([t.get("types"), t.has("server"), t.has("jobs"), t.has("dist")]).toEqual([12, false, false, false]);
    // and a time function that gives no number falls back to the estimate in the order, too
    expect(names(inOrder(rows, (r) => (r.name === "server" ? NaN : r.name === "jobs" ? (undefined as any) : r.estimate)))).toEqual(names(inOrder(rows, (r) => r.estimate)));
  });
  /** Rows that note when they begin and end; each takes as long as it is told (ms). */
  const stands = (list: (Row & { ms?: number; fails?: boolean })[]) => {
    const log: string[] = [], state = { failed: 0 }, at = new Map<string, number>(); let now: string[] = [], most: Record<string, number> = {};
    const order = list.map((r) => ({ ...r, run: async () => {
      log.push(r.name); now.push(r.name); at.set(r.name, log.length);
      const lanes = now.map((n) => list.find((x) => x.name === n)!.lane ?? "tests"); for (const l of lanes) most[l] = Math.max(most[l] ?? 0, lanes.filter((x) => x === l).length);
      if (now.length > 1 && lanes.some((l) => l === "first" || l === "alone")) throw new Error(`beside others: ${now.join(", ")}`);
      await new Promise((ok) => setTimeout(ok, r.ms ?? 5)); now = now.filter((n) => n !== r.name); if (r.fails) state.failed++;
    } }));
    return { log, state, most, go: (runOn = false, stop = (_: string[]) => {}) => runRows(order, { runOn, failed: () => state.failed > 0, lanes: { tests: 2, browser: 2 }, stop }) };
  };
  test("every row once, after what it needs; two of a lane at a time; the first ones and the last ones with nothing beside them", async () => {
    const s = stands([{ name: "clock", lane: "alone", estimate: 1 }, { name: "page", needs: ["dist"], lane: "browser", estimate: 1 }, { name: "dist", needs: ["editions"], lane: "browser", estimate: 1 }, { name: "editions", estimate: 1, ms: 30 },
      ...["a", "b", "c", "d"].map((name) => ({ name, estimate: 1, ms: 15 })), ...["x", "y", "z"].map((name) => ({ name, lane: "browser" as const, estimate: 1, ms: 15 })), { name: "clock 2", lane: "alone", estimate: 1 }, { name: "scan", lane: "first", estimate: 1 }, { name: "files", lane: "first", estimate: 1 }, { name: "no such need", needs: ["not in this run"], estimate: 1 }]);
    expect(await s.go()).toEqual([]);
    expect([...s.log].sort()).toEqual(["a", "b", "c", "clock", "clock 2", "d", "dist", "editions", "files", "no such need", "page", "scan", "x", "y", "z"]);
    expect([s.log.slice(0, 2), s.log.slice(-2)]).toEqual([["scan", "files"], ["clock", "clock 2"]]);
    expect(s.log.indexOf("editions")).toBeLessThan(s.log.indexOf("dist")); expect(s.log.indexOf("dist")).toBeLessThan(s.log.indexOf("page"));
    expect(s.most).toEqual({ first: 1, tests: 2, browser: 2, alone: 1 });
  });
  test("at the first failure no row starts, those under way are named to be ended, and all that did not end are returned; --run-on runs every row", async () => {
    const list = [{ name: "types", estimate: 1, ms: 20, fails: true }, { name: "long", lane: "browser" as const, estimate: 1, ms: 500 }, { name: "server", estimate: 1, ms: 5 }, { name: "jobs", needs: ["long"], estimate: 1 }, { name: "clock", lane: "alone" as const, estimate: 1 }];
    let told: string[] = []; const s = stands(list);
    expect(await s.go(false, (n) => { told = n; })).toEqual(["long", "jobs", "clock"]);
    expect([told, s.log]).toEqual([["long"], ["types", "long", "server"]]);
    const all = stands(list.map((r) => ({ ...r, ms: 5 })));
    expect(await all.go(true)).toEqual([]); expect([all.log.length, all.state.failed]).toEqual([5, 1]);
  });
  test("a row that needs one of a later lane could never run: the run says so instead of leaving it out", async () => {
    expect(stands([{ name: "early", needs: ["late"], estimate: 1 }, { name: "late", lane: "alone", estimate: 1 }]).go()).rejects.toThrow("could never run");
  });
});

test("the deploy starts no check: it ships against the receipt, and every path that accepts one checks the wiki site", () => {
  const src = readFileSync(join(import.meta.dir, "deploy.ts"), "utf8").replace(/^\s*\/\/.*$/gm, "");
  expect(src).not.toMatch(/\[\s*"bun",\s*"run",\s*"check"/);
  expect(src).not.toMatch(/"check"\s*\]/);
  expect(src).not.toMatch(/check\.ts"/);
  // requireReceipt holds both the receipt and the site check; --prepared and prepare() reach the receipt only through it
  const body = (name: string) => { const at = src.indexOf(`function ${name}(`); return src.slice(at, src.indexOf("\n}\n", at)); };
  const require = body("requireReceipt");
  expect(require).toContain("receiptRefusal(receipts, { clean:");
  expect(require).toContain("checkSite(site)");
  // a release never looks more checked than it was: what its check left out, and what is owed after it
  expect(require).toContain("if (r.leftOut) say(`  left out of that check, ${r.leftOut.rows.length} rows (named in its receipt): ${r.leftOut.why}`);");
  expect(require).toContain("walksSaid(liveRevision())");
  expect(src.match(/checkSite\(/g)).toHaveLength(1);
  expect(src.match(/receiptRefusal\(/g)).toHaveLength(1);
  expect(body("doDeploy")).toMatch(/if \(prepared\) \{[^}]*checked = requireReceipt\(\);/);
  expect(body("prepare")).toContain("return requireReceipt();");
});

test("the hash of a distribution: every file and name counts, the deploy's own receipt does not", () => {
  const d = join(dir, "dist"); mkdirSync(join(d, "wiki"), { recursive: true }); expect(distDigest(d)).toBeNull();
  writeFileSync(join(d, "version.json"), "{}"); writeFileSync(join(d, "wiki", "a.html"), "a"); const one = distDigest(d);
  writeFileSync(join(d, "deploy-receipt.json"), "{}"); expect(distDigest(d)).toBe(one);
  writeFileSync(join(d, "wiki", "a.html"), "b"); expect(distDigest(d)).not.toBe(one);
});

test("the stand-in site: a request the browser left is not a failure of the server's, a server that does not answer is", async () => {
  const dir = mkdtempSync(join(tmpdir(), "synergon-stand-in-")), up = Bun.serve({ port: 0, hostname: "127.0.0.1", async fetch() { await Bun.sleep(1000); return new Response("texture"); } });
  const site = serveFolder(dir, "/", { api: "http://127.0.0.1:" + up.port });
  try {
    const leave = new AbortController(), left = fetch(site.origin + "/api/library/x/a.top.bin", { signal: leave.signal }).catch((e) => e.name);
    await Bun.sleep(200); leave.abort(); expect(await left).toBe("AbortError"); await Bun.sleep(300);
    expect(site.log).toEqual([]);
    expect((await fetch(site.origin + "/api/library/x/b.top.bin")).status).toBe(200);
    await up.stop(true);
    expect((await fetch(site.origin + "/api/library/x/c.top.bin")).status).toBe(502);
    expect(site.log.map((l) => l.status)).toEqual([200, 502]);
  } finally { await site.server.stop(true); await up.stop(true); rmSync(dir, { recursive: true, force: true }); }
}, 20_000);
