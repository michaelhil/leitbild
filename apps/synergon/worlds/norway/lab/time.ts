// One command for a start-up or frame-rate experiment: opens one place a few times, each in a new headless, muted browser (./run.ts), against one
// lab server of its own with the heights kept on this Mac (nothing from the internet once they are there), and prints a small table: seconds to the
// first picture and to settled, the three biggest parts of the first picture, and the frame times after it. The full figures go to a JSON file.
//   bun worlds/norway/lab/time.ts [--place Oslo|Lillehammer|Lom|Hjerkinn|<east,north>] [--mode drive|walk|fly] [--runs 3] [--seconds 10] [--kept <folder>] [--out <file.json>] [--set <setting>=<value> …] [--against <git ref>] [--fill] [--alone]
// --fill: also how fast the picture fills (lab.fill), in a go of its own after each run's first, in a new browser, so that its small pictures cost the times nothing.
// Every square is made (no scenery kept: serve.ts --fresh). On the Mac it goes through the gate by itself (the Windows PC has none, and runs at once): as a job ended after 3 minutes (enough for one place and three runs), or, with --alone, as the only job
// on the Mac (for figures to compare with care; more than three runs need it). Each run: go, lab.timing(), lab.frames() (by car W held, in the
// air straight on, on foot standing still), lab.errors(). A run whose browser gave no figures (it died, or the page did) is shown and left out of
// the middle, and the table says how many runs its middle is of.
// --against <ref>: the same runs of an earlier version too (./version.ts: a worktree of it, with its own lab server), the two taking turns run by
// run, old first, then new first, so that a Mac that gets busier or quieter meanwhile weighs on both alike; then both tables, and now less before.
import { spawnSync } from "node:child_process"; import { mkdirSync, writeFileSync } from "node:fs"; import { cpus, loadavg } from "node:os"; import { dirname, join, resolve } from "node:path";
import { flags } from "./flags.ts"; import { GATE, KEPT_HEIGHTS, TIMINGS } from "./paths.ts"; import { serveLab } from "./serve.ts"; import { biggest, middle, type Timing } from "./timing.ts"; import type { Fill } from "./fill.ts"; import { checkOut, commitOf, fileAt, type Version } from "./version.ts"; import { SETTINGS, type Name } from "../settings.ts";

/** The places of the first start-up measure (work/drive-lab/measure/first-picture.md, 20 December): a city, a town, a village, open country. */
const PLACES: Record<string, [number, number]> = { Oslo: [261818, 6649428], Lillehammer: [255849, 6784009], Lom: [161735, 6872865], Hjerkinn: [216877, 6910964] };
const MOVE: Record<string, string> = { drive: "drive", fly: "fly", walk: "still" }, SHORT_RUNS = 3;
const USAGE = "bun worlds/norway/lab/time.ts [--place Oslo|Lillehammer|Lom|Hjerkinn|<east,north>] [--mode drive|walk|fly] [--runs 3] [--seconds 10] [--kept <folder>] [--out <file.json>] [--set <setting>=<value> …] [--against <git ref>] [--fill] [--alone]";
const { opt, all: every, has, rest } = flags(USAGE, { values: ["--place", "--mode", "--runs", "--seconds", "--kept", "--out", "--set", "--against"], switches: ["--alone", "--fill"], repeat: ["--set"] });
if (rest.length) { console.error(`time.ts takes flags only, not "${rest.join(" ")}"\n${USAGE}`); process.exit(2); }
/** Settings set before the go, as lab.set does (`--set firstReach=1000`, repeatable): an experiment with a setting needs no edit. With --against, on both. */
const sets = every("--set").map((a) => a.split("=") as [string, string]).map(([k, v]) => ["set", k, v === "true" ? true : v === "false" ? false : Number(v)] as const);
if (sets.some(([, k, v]) => !k || (typeof v === "number" && !Number.isFinite(v)))) throw new Error("--set is <setting>=<number|true|false>");
/** A setting marked "rebuild" (the builders, what each keeps) is taken only by a page loaded again after it is set (the builders start when the page opens): after such a set the page is loaded again before the go, on both sides of --against. */
const rebuild = sets.some(([, k]) => Object.hasOwn(SETTINGS, k) && SETTINGS[k as Name].shows === "rebuild") ? [["rebuild"] as const] : [];
const name = opt("--place") ?? "Lillehammer", mode = opt("--mode") ?? "drive", runs = Number(opt("--runs") ?? SHORT_RUNS), seconds = Number(opt("--seconds") ?? 10), alone = has("--alone"), filling = has("--fill"), kept = opt("--kept") ?? KEPT_HEIGHTS;
const at = PLACES[name] ?? (/^-?\d+(\.\d+)?,\d+(\.\d+)?$/.test(name) ? name.split(",").map(Number) as [number, number] : undefined);
if (!at) throw new Error(`--place is ${Object.keys(PLACES).join(", ")} or east,north`); if (!Object.hasOwn(MOVE, mode)) throw new Error("--mode is drive, walk or fly");
if (!(Number.isInteger(runs) && runs >= 1)) throw new Error("--runs is a whole number from 1"); if (!(seconds > 0 && seconds <= 60)) throw new Error("--seconds from 0 to 60");
const ref = opt("--against");
if (GATE && runs * (ref ? 2 : 1) * (filling ? 2 : 1) > SHORT_RUNS && !alone) throw new Error(`more than ${SHORT_RUNS} goes${ref ? " (of both versions together)" : ""} do not end within the gate's 3 minutes for a short job: add --alone`);
// the earlier version: there, and with the commands the runs give (looked at before the gate, so that a wrong ref does not wait for it)
const commit = ref ? commitOf(ref) : undefined, fresh = commit && fileAt(commit, "worlds/norway/lab/serve.ts").includes('"--fresh"') ? ["--fresh"] : [];   // an older one keeps no scenery
if (commit) {
  const page = fileAt(commit, "worlds/norway/lab/lab.ts"), lacks = ["timing", "frames", ...(filling ? ["fill"] : []), ...(sets.length ? ["set"] : []), ...(rebuild.length ? ["rebuild"] : [])].filter((c) => !new RegExp(`^ {2}${c}: \\{`, "m").test(page));
  if (lacks.length) { console.error(`${ref} (${commit.slice(0, 9)}) has no ${lacks.map((c) => "lab." + c).join(" or ")} here: it is older than the commands a timing gives, or older than this program's move to the folder it lies in, so nothing was run. Use a later version.`); process.exit(1); }
}

if (GATE && !process.env.SYNERGON_TIME_GATED) {   // into the gate, then this same command in it
  const gate = alone ? ["bun", GATE, "--alone"] : ["nice", "-n", "15", "bun", GATE, "--within", "3m"];
  const r = spawnSync(gate[0]!, [...gate.slice(1), "bun", import.meta.path, ...process.argv.slice(2)], { stdio: "inherit", env: { ...process.env, SYNERGON_TIME_GATED: "1" } }); process.exit(r.status ?? 1);
}

type Step = { command: string; result?: unknown; failed?: string };
type Figures = { middle: number; p95: number; worst: number; count: number };
type Frames = { frames: Figures; gpuMs?: Figures | null; gpu: string; hidden: boolean; focused: boolean; drawCalls: { middle: number }; triangles: { middle: number } };
type Run = { timing?: Timing; frames?: Frames; fill?: Fill; errors: unknown[]; failed: string[]; /** The computer's load as the run began: how many cores were busy (Windows: over the half second before it). */ load: number };
const spent = () => cpus().map(({ times: t }) => ({ idle: t.idle, all: t.user + t.nice + t.sys + t.idle + t.irq })), loadNow = async () => { if (process.platform !== "win32") return Math.round(loadavg()[0]! * 10) / 10; const a = spent(); await Bun.sleep(500); return Math.round(spent().reduce((s, c, k) => s + 1 - (c.idle - a[k]!.idle) / (c.all - a[k]!.all || 1), 0) * 10) / 10; }, counts = (r: Run) => typeof r.timing?.firstPicture === "number";

/** The earlier version's own lab server (its serve.ts, in its worktree) on a free port: its address once it says it, and once its car is built. */
async function serveOld(v: Version) {
  const p = Bun.spawn([process.execPath, join(v.root, "worlds/norway/lab/serve.ts"), "--port", "0", "--heights", "kept", "--kept", kept, ...fresh], { cwd: v.root, stdin: "ignore", stdout: "pipe", stderr: "inherit" });
  let said = ""; const dec = new TextDecoder(); void (async () => { for await (const c of p.stdout) said += dec.decode(c); })();
  const hear = async (re: RegExp, ms: number) => { for (const end = performance.now() + ms; performance.now() < end; await Bun.sleep(100)) { const m = re.exec(said); if (m) return m; if (p.exitCode !== null) break; } return undefined; };
  const url = (await hear(/Drive lab: (http:\/\/\S+?)\/?\s/, 60_000))?.[1];
  if (!url) { p.kill(); throw new Error(`the lab server of ${v.commit.slice(0, 9)} gave no address within a minute`); }
  return { url, built: hear(/vehicle for Drive/, 300_000).then(() => undefined), close: () => p.kill() };
}

// Windows now and then puts two busy threads on one core, for minutes at a time, and everything takes 40 % longer: this process, and so the servers and
// browsers it starts, keeps to one thread of each core (nothing of the computer's settings changes)
if (process.platform === "win32") { const mask = cpus().reduce((m, _, k) => k % 2 ? m : m + 2 ** k, 0), r = spawnSync("powershell.exe", ["-NoProfile", "-Command", `(Get-Process -Id ${process.pid}).ProcessorAffinity = [IntPtr]${mask}`], { encoding: "utf8" }); if (r.status || r.stderr) throw new Error("time: could not keep to one thread of each core: " + r.stderr); }
const load = await loadNow(), lab = await serveLab({ port: 0, heights: "kept", kept, fresh: true }), done: Record<"now" | "before", Run[]> = { now: [], before: [] };
let version: Version | undefined, old: Awaited<ReturnType<typeof serveOld>> | undefined;
const clean = () => { old?.close(); old = undefined; version?.remove(); version = undefined; };
for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.once(s, () => { lab.close(); clean(); process.exit(130); }); process.on("exit", clean);
try {
  const t0 = performance.now(), s = () => ((performance.now() - t0) / 1000).toFixed(0);
  if (commit) { version = checkOut(commit); old = await serveOld(version); }
  await Promise.all([lab.built, old?.built]);   // the car's library, before the first run, so that no run waits for it
  console.error(`time: lab server${old ? "s" : ""} and car ready after ${s()} s`);
  const batch = JSON.stringify([...sets, ...rebuild, ["go", at, mode], ["timing"], ["frames", { seconds, move: MOVE[mode] }], ["errors"]]), fillBatch = JSON.stringify([...sets, ...rebuild, ["fill", at, mode]]);
  /** One batch in a new browser: its steps, or the exit code where there are none. Not spawnSync: the lab server runs in this process and must answer the browser meanwhile. */
  const batchOf = async (batch: string, url: string) => { const r = Bun.spawn([process.execPath, join(import.meta.dir, "run.ts"), batch, "--url", url, "--heights", "kept"], { stdin: "ignore", stdout: "pipe", stderr: "inherit" }), text = await new Response(r.stdout).text(), code = await r.exited; try { return (JSON.parse(text) as { commands: Step[] }).commands; } catch { return code; } };
  const once = async (side: "now" | "before", url: string) => {
    const r0 = await loadNow(), got = await batchOf(batch, url), steps = typeof got === "number" ? undefined : got;
    const of = (c: string) => steps?.find((x) => x.command === c);
    const run: Run = steps ? { timing: of("timing")?.result as Timing | undefined, frames: of("frames")?.result as Frames | undefined, errors: (of("errors")?.result as unknown[] | undefined) ?? [], failed: steps.filter((x) => x.failed).map((x) => `${x.command}: ${x.failed}`), load: r0 }
      : { errors: [], failed: [`the run gave no figures (exit ${got})`], load: r0 };
    if (filling) { const f = await batchOf(fillBatch, url), step = typeof f === "number" ? undefined : f.find((x) => x.command === "fill"); run.fill = (step?.result as { fill: Fill } | undefined)?.fill; if (!run.fill) run.failed.push(`fill: ${step?.failed ?? `no figures (exit ${f})`}`); }
    done[side].push(run);
    console.error(`time: ${commit ? side + " " : ""}run ${done[side].length} done after ${s()} s: first picture ${run.timing?.firstPicture ?? "-"} s, settled ${run.timing?.settled ?? "-"} s`);
  };
  for (let k = 0; k < runs; k++) for (const side of !old ? ["now"] as const : k % 2 ? ["now", "before"] as const : ["before", "now"] as const) await once(side, side === "now" ? lab.url : old!.url);
} finally { lab.close(); clean(); }

// the tables: each run, then the middle of the runs with figures; the three parts that are biggest in the middle over all runs (of both versions)
const both = [...done.now, ...done.before], partsOf = (r: Run) => r.timing ? Object.fromEntries(biggest(r.timing, 6)) : {};
const names = [...new Set(both.flatMap((r) => Object.keys(partsOf(r))))].map((n) => [n, middle(both.filter(counts).map((r) => partsOf(r)[n] ?? 0))] as const).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n);
const head = ["run", "land s", "first picture s", "settled s", ...names.map((n) => n + (n.startsWith("make") ? " thread-s" : " s")), "frame ms middle", "95th", "card ms", ...(filling ? ["land half s", "land 90 % s", "fill index s"] : [])];
function table(list: Run[]) {
  const rows = list.map((r, k) => counts(r) ? [String(k + 1), r.timing!.land, r.timing!.firstPicture, r.timing!.settled, ...names.map((n) => partsOf(r)[n] ?? 0), r.frames?.frames.middle, r.frames?.frames.p95, r.frames?.gpuMs?.middle, ...(filling ? [r.fill?.half, r.fill?.ninety, r.fill?.index] : [])] : [String(k + 1), ...head.slice(1).map(() => undefined)]);
  const good = rows.filter((_, k) => counts(list[k]!)), counted = good.length;
  const mid = head.map((_, c) => c === 0 ? (counted === list.length ? "middle" : `middle of ${counted}`) : middle(good.map((r) => r[c]).filter((v): v is number => typeof v === "number")));
  return { rows, mid, counted };
}
const cell = (v: unknown) => v === undefined || v === null || (typeof v === "number" && Number.isNaN(v)) ? "-" : typeof v === "number" ? v.toFixed(2) : String(v);
const print = (label: string, list: Run[], t: ReturnType<typeof table>) => {
  if (label) console.log(label);
  const lines = [head, ...t.rows.map((r) => r.map(cell)), t.mid.map(cell)], width = head.map((_, c) => Math.max(...lines.map((r) => r[c]!.length)));
  for (const r of lines) console.log(r.map((v, c) => c === 0 ? v.padEnd(width[c]!) : v.padStart(width[c]!)).join("  "));
  for (const [k, r] of list.entries()) if (!counts(r) || r.failed.length || r.errors.length) console.log(`run ${k + 1}${counts(r) ? "" : " (left out of the middle)"}: ${[...r.failed, ...new Set(r.errors.map((e) => { const { kind, text } = e as { kind: string; text: string }; return `${kind}: ${text.replace(/\(\d+,\d+\): /, "").slice(0, 160)}`; }))].join("; ") || "no timing"}`);
};
const now = table(done.now), before = commit ? table(done.before) : undefined;
const card = [...new Set(both.map((r) => r.frames?.gpu).filter(Boolean))].join(", ") || "?", throttle = both.some((r) => r.frames && (r.frames.hidden || !r.frames.focused)) ? "; the page was hidden or without focus in some run" : "";
const loads = both.map((r) => r.load), spread = loads.length && Math.min(...loads) !== Math.max(...loads) ? `${Math.min(...loads)}–${Math.max(...loads)}` : `${loads[0] ?? load}`;
console.log(`${name} (${at.join(", ")}), ${mode}, ${runs} run${runs > 1 ? "s" : ""}${commit ? " of each version, taking turns" : ""}${alone ? ", alone on the Mac" : ""}, ${spread} cores busy as the runs began; height tiles kept here: ${lab.kept.served} served, ${lab.kept.fetched} fetched${commit ? " (by this version's server)" : ""}; ${card}${throttle}`);
if (before) {
  print(`before: ${commit!.startsWith(ref!) ? commit!.slice(0, 9) : `${ref} (${commit!.slice(0, 9)})`}`, done.before, before); print("now: this working copy", done.now, now);
  const diff = head.slice(1).map((h, i) => { const a = now.mid[i + 1], b = before.mid[i + 1]; if (typeof a !== "number" || typeof b !== "number" || Number.isNaN(a - b)) return undefined; const d = a - b, sign = d >= 0 ? "+" : ""; return `${h} ${sign}${d.toFixed(2)}${b ? ` (${sign}${Math.round(d / b * 100)} %)` : ""}`; }).filter(Boolean);
  console.log(`now less before, middles: ${diff.join("; ")}`);
} else print("", done.now, now);
const out = resolve(opt("--out") ?? join(TIMINGS, `${new Date().toISOString().replace(/[:.]/g, "-")}-${name.replace(/[^\w-]+/g, "_")}-${mode}${commit ? "-against-" + commit.slice(0, 9) : ""}.json`));
mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify({ made: new Date().toISOString(), place: name, at, mode, sets: Object.fromEntries(sets.map(([, k, v]) => [k, v])), seconds, alone, load, kept: lab.kept, columns: head, table: [...now.rows, now.mid], counted: now.counted, runs: done.now,
  ...(before ? { against: { ref, commit, table: [...before.rows, before.mid], counted: before.counted, runs: done.before } } : {}) }, null, 1) + "\n");
console.log(`figures: ${out}`); if (both.some((r) => r.failed.length)) process.exitCode = 1;
