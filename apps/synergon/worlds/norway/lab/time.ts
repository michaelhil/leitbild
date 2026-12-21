// One command for a start-up or frame-rate experiment: opens one place a few times, each in a new headless, muted browser (./run.ts), against one
// lab server of its own with the heights kept on this Mac (nothing from the internet once they are there), and prints a small table: seconds to the
// first picture and to settled, the three biggest parts of the first picture, and the frame times after it. The full figures go to a JSON file.
//   bun worlds/norway/lab/time.ts [--place Oslo|Lillehammer|Lom|Hjerkinn|<east,north>] [--mode drive|walk|fly] [--runs 3] [--seconds 10] [--kept <folder>] [--out <file.json>] [--set <setting>=<value> …] [--alone]
// It goes through the Mac's gate by itself: as a job ended after 3 minutes (enough for one place and three runs), or, with --alone, as the only job
// on the Mac (for figures to compare with care; more than three runs need it). Each run: go, lab.timing(), lab.frames() (by car W held, in the
// air straight on, on foot standing still), lab.errors().
import { spawnSync } from "node:child_process"; import { mkdirSync, writeFileSync } from "node:fs"; import { loadavg } from "node:os"; import { dirname, join, resolve } from "node:path";
import { GATE, KEPT_HEIGHTS, TIMINGS } from "./paths.ts"; import { serveLab } from "./serve.ts"; import { biggest, middle, type Timing } from "./timing.ts";

/** The places of the first start-up measure (work/drive-lab/measure/first-picture.md, 20 December): a city, a town, a village, open country. */
const PLACES: Record<string, [number, number]> = { Oslo: [261818, 6649428], Lillehammer: [255849, 6784009], Lom: [161735, 6872865], Hjerkinn: [216877, 6910964] };
const MOVE: Record<string, string> = { drive: "drive", fly: "fly", walk: "still" }, SHORT_RUNS = 3;
const args = process.argv.slice(2), opt = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const USAGE = "bun worlds/norway/lab/time.ts [--place Oslo|Lillehammer|Lom|Hjerkinn|<east,north>] [--mode drive|walk|fly] [--runs 3] [--seconds 10] [--kept <folder>] [--out <file.json>] [--set <setting>=<value> …] [--alone]";
if (args.includes("--help")) { console.log(USAGE); process.exit(0); }
/** Settings set before the go, as lab.set does (`--set firstReach=1000`, repeatable): an experiment with a setting needs no edit. */
const sets = args.flatMap((a, i) => args[i - 1] === "--set" ? [a.split("=") as [string, string]] : []).map(([k, v]) => ["set", k, v === "true" ? true : v === "false" ? false : Number(v)] as const);
if (sets.some(([, k, v]) => !k || (typeof v === "number" && !Number.isFinite(v)))) throw new Error("--set is <setting>=<number|true|false>");
const name = opt("--place") ?? "Lillehammer", mode = opt("--mode") ?? "drive", runs = Number(opt("--runs") ?? SHORT_RUNS), seconds = Number(opt("--seconds") ?? 10), alone = args.includes("--alone");
const at = PLACES[name] ?? (/^-?\d+(\.\d+)?,\d+(\.\d+)?$/.test(name) ? name.split(",").map(Number) as [number, number] : undefined);
if (!at) throw new Error(`--place is ${Object.keys(PLACES).join(", ")} or east,north`); if (!Object.hasOwn(MOVE, mode)) throw new Error("--mode is drive, walk or fly");
if (!(Number.isInteger(runs) && runs >= 1)) throw new Error("--runs is a whole number from 1"); if (!(seconds > 0 && seconds <= 60)) throw new Error("--seconds from 0 to 60");
if (runs > SHORT_RUNS && !alone) throw new Error(`more than ${SHORT_RUNS} runs do not end within the gate's 3 minutes for a short job: add --alone`);

if (!process.env.SYNERGON_TIME_GATED) {   // into the gate, then this same command in it
  const gate = alone ? ["bun", GATE, "--alone"] : ["nice", "-n", "15", "bun", GATE, "--within", "3m"];
  const r = spawnSync(gate[0]!, [...gate.slice(1), "bun", import.meta.path, ...args], { stdio: "inherit", env: { ...process.env, SYNERGON_TIME_GATED: "1" } }); process.exit(r.status ?? 1);
}

type Step = { command: string; result?: unknown; failed?: string };
type Frames = { frames: { middle: number; p95: number; worst: number; count: number }; gpu: string; hidden: boolean; focused: boolean; drawCalls: { middle: number }; triangles: { middle: number } };
const load = Math.round(loadavg()[0]! * 10) / 10, lab = await serveLab({ port: 0, heights: "kept", kept: opt("--kept") ?? KEPT_HEIGHTS }), all: { timing?: Timing; frames?: Frames; errors: unknown[]; failed: string[] }[] = [];
try {
  const t0 = performance.now(), s = () => ((performance.now() - t0) / 1000).toFixed(0); await lab.built;   // the car's library, before the first run, so that no run waits for it
  console.error(`time: lab server and car ready after ${s()} s`);
  const batch = JSON.stringify([...sets, ["go", at, mode], ["timing"], ["frames", { seconds, move: MOVE[mode] }], ["errors"]]);
  for (let k = 0; k < runs; k++) {
    // not spawnSync: the lab server runs in this process and must answer the browser meanwhile
    const r = Bun.spawn(["bun", join(import.meta.dir, "run.ts"), batch, "--url", lab.url, "--heights", "kept"], { stdin: "ignore", stdout: "pipe", stderr: "inherit" }), text = await new Response(r.stdout).text(), code = await r.exited;
    let steps: Step[] = []; try { steps = (JSON.parse(text) as { commands: Step[] }).commands; } catch { throw new Error(`run ${k + 1} gave no figures (exit ${code})`); }
    const of = (c: string) => steps.find((s) => s.command === c);
    all.push({ timing: of("timing")?.result as Timing | undefined, frames: of("frames")?.result as Frames | undefined, errors: (of("errors")?.result as unknown[] | undefined) ?? [], failed: steps.filter((s) => s.failed).map((s) => `${s.command}: ${s.failed}`) });
    console.error(`time: run ${k + 1} done after ${s()} s: first picture ${all.at(-1)!.timing?.firstPicture ?? "-"} s, settled ${all.at(-1)!.timing?.settled ?? "-"} s`);
  }
} finally { lab.close(); }

// the table: each run, then the middle; the three parts that are biggest in the middle over the runs
const parts = all.map((r) => r.timing ? Object.fromEntries(biggest(r.timing, 6)) : {}), names = [...new Set(parts.flatMap((p) => Object.keys(p)))].map((n) => [n, middle(parts.map((p) => p[n] ?? 0))] as const).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n);
const row = (r: (typeof all)[number], k: number) => [String(k + 1), r.timing?.firstPicture, r.timing?.settled, ...names.map((n) => parts[k]![n] ?? 0), r.frames?.frames.middle, r.frames?.frames.p95];
const rows = all.map(row), mid = rows[0]!.map((_, c) => c === 0 ? "middle" : middle(rows.map((r) => r[c]).filter((v): v is number => typeof v === "number")));
const head = ["run", "first picture s", "settled s", ...names.map((n) => n + (n.startsWith("make") ? " thread-s" : " s")), "frame ms middle", "95th"];
const cell = (v: unknown) => v === undefined || v === null || (typeof v === "number" && Number.isNaN(v)) ? "-" : typeof v === "number" ? v.toFixed(2) : String(v);
const table = [head, ...rows.map((r) => r.map(cell)), mid.map(cell)], width = head.map((_, c) => Math.max(...table.map((r) => r[c]!.length)));
const card = [...new Set(all.map((r) => r.frames?.gpu).filter(Boolean))].join(", ") || "?", throttle = all.some((r) => r.frames && (r.frames.hidden || !r.frames.focused)) ? "; the page was hidden or without focus in some run" : "";
console.log(`${name} (${at.join(", ")}), ${mode}, ${runs} run${runs > 1 ? "s" : ""}${alone ? " alone on the Mac" : ""}, the Mac's load ${load} at the start; height tiles kept on this Mac: ${lab.kept.served} served, ${lab.kept.fetched} fetched; ${card}${throttle}`);
for (const r of table) console.log(r.map((v, c) => c === 0 ? v.padEnd(width[c]!) : v.padStart(width[c]!)).join("  "));
for (const [k, r] of all.entries()) if (r.failed.length || r.errors.length) console.log(`run ${k + 1}: ${[...r.failed, ...r.errors.map((e) => JSON.stringify(e))].join("; ")}`);
const out = resolve(opt("--out") ?? join(TIMINGS, `${new Date().toISOString().replace(/[:.]/g, "-")}-${name.replace(/[^\w-]+/g, "_")}-${mode}.json`));
mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify({ made: new Date().toISOString(), place: name, at, mode, sets: Object.fromEntries(sets.map(([, k, v]) => [k, v])), seconds, alone, load, kept: lab.kept, columns: head, table: [...rows, mid], runs: all }, null, 1) + "\n");
console.log(`figures: ${out}`); if (all.some((r) => r.failed.length)) process.exitCode = 1;
