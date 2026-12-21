// The sweep without a browser: builds squares of the national map with the page's own builder code and measures them for faults a visitor
// would see or drive into (./measure.ts; the checks and their bars: ./README.md, "The sweep").
//   bun worlds/norway/lab/sweep.ts [--map national|nine|trial] [--sample 30] [--seed 1] [--jobs 2] [--compare <earlier .jsonl>] [--lab <address>] [place | east,north | i/j ...]
// Heavy: through the Mac's gate. Writes <SWEEPS>/<time>.jsonl (a line per square and check, per finding, per square's time) and <time>.md (the
// summary), and prints the summary. Accepted findings (./accepted.toml) are reported apart, unless they got worse.
import { mkdirSync, writeFileSync } from "node:fs"; import { basename, join } from "node:path";
import { BARS, measure, sources, type Finding, type Result } from "./measure.ts"; import { KINDS, LAB, MAPS, PUBLIC_HEIGHTS, ROOT, SWEEPS } from "./paths.ts"; import { coarseHeights, draw, kindOf, namesOf, named, placesOf, type Kind } from "./sample.ts";
import { settings } from "../settings.ts"; import { flags, read } from "./flags.ts";

const USAGE = "bun worlds/norway/lab/sweep.ts [--map national|nine|trial] [--sample 30] [--seed 1] [--jobs 2] [--compare <earlier .jsonl>] [--lab <address>] [place | east,north | i/j ...]";
/** --worker is the sweep's own, for the workers it starts. Only a sweep started as a program has its command line checked: a test that imports this file has its own. */
const SPEC = { values: ["--map", "--sample", "--seed", "--jobs", "--compare", "--lab", "--worker"] }, { opt, rest } = import.meta.main ? flags(USAGE, SPEC) : read(SPEC, []), NAME = opt("--map") ?? "national", MAP = MAPS[NAME]!, PLACE_FILE = KINDS[NAME]!, CHECKS = ["inside", "houses", "steps", "seams", "holes"];
if (!Object.hasOwn(MAPS, NAME)) throw new Error(`--map: no map "${NAME}" (the maps are ${Object.keys(MAPS).join(", ")})`);
const source = () => sources({ map: MAP, heights: PUBLIC_HEIGHTS, level: settings.heightLevel });

// a worker: measures the squares it is given, one JSON line each
if (opt("--worker") !== undefined) {
  const src = source(); for (const sq of opt("--worker")!.split(",").filter(Boolean)) { const [i, j] = sq.split("/").map(Number) as [number, number];
    try { console.log(JSON.stringify(await measure(src, i, j))); } catch (e) { console.log(JSON.stringify({ square: sq, error: String((e as Error).stack ?? e) })); } }
  process.exit(0);
}

/** A finding as a run's line has it. */
export interface Line { type: "finding"; square: string; kind: string; check: string; what: string; value: number; east: number; north: number; note?: string; link: string; accepted?: string; worse?: number }
export interface Accepted { check: string; what: string; east: number; north: number; value: number; reason: string; date: string }
/** Two findings are the same where check and kind agree and they lie within BARS.merge metres. */
export const same = (a: { check: string; what: string; east: number; north: number }, b: typeof a) => a.check === b.check && a.what === b.what && Math.hypot(a.east - b.east, a.north - b.north) < BARS.merge;
/** Worse: by more than a tenth (and more than a millimetre). */
export const worse = (now: number, was: number) => now > was * 1.1 && now - was > .001;
/** What is new, gone and worse in `now` against `was`, over the squares both runs measured. */
/** Findings of this run against an earlier one, over the squares both measured (a square measured without findings counts too). */
export function compare(now: Line[], was: Line[], measured: { now: string[]; was: string[] }) {
  const both = new Set(measured.now.filter((s) => measured.was.includes(s))), a = now.filter((l) => both.has(l.square)), b = was.filter((l) => both.has(l.square));
  return { squares: both.size, new: a.filter((l) => !b.some((w) => same(l, w))), gone: b.filter((w) => !a.some((l) => same(l, w))), worse: a.flatMap((l) => { const w = b.find((x) => same(l, x)); return w && worse(l.value, w.value) ? [{ ...l, was: w.value }] : []; }) };
}
/** The lab's page at a finding's look spot (./measure.ts lookFrom: on foot on open ground south of it, or in the air where all is water), facing north at it. */
const link = (lab: string, f: Finding) => { const [e, n] = f.look ?? [f.e, f.n - 8]; return `${lab}/?facts=maps/${NAME}&heights=${encodeURIComponent(PUBLIC_HEIGHTS)}&go=${e.toFixed(1)},${n.toFixed(1)}&mode=${f.lookMode ?? "walk"}`; };
/** A square with no buildings and at most this many driven ways measures next to nothing; the summary names it so. */
const EMPTY_WAYS = 2;

if (import.meta.main) {
  const n = Number(opt("--sample") ?? 30), seed = Number(opt("--seed") ?? 1), jobs = Math.max(1, Math.min(2, Number(opt("--jobs") ?? 2))), lab = (opt("--lab") ?? LAB).replace(/\/$/, ""), against = opt("--compare");
  const asked = rest, t0 = performance.now(), started = new Date();
  const places = await placesOf(PLACE_FILE), { packs } = source(), coarse = coarseHeights(), names = await namesOf(MAP);
  const list: { square: string; kind: Kind; named?: string }[] = n > 0 ? await draw(n, seed, places, packs, coarse) : [];
  for (const a of asked) { const q = named(a, names); if (!list.some((l) => l.square === q.square)) list.push({ square: q.square, kind: await kindOf(q.square, places, packs, coarse), named: q.name ?? a }); }
  console.error(`sweep: ${list.length} squares (${list.map((l) => `${l.square} ${l.kind}`).join(", ")}), ${jobs} processes`);
  // the squares round the processes, each a worker of this file
  const results = new Map<string, Result | { square: string; error: string }>(), parts = Array.from({ length: jobs }, (_, k) => list.filter((_, m) => m % jobs === k).map((l) => l.square));
  await Promise.all(parts.filter((p) => p.length).map(async (p) => { const child = Bun.spawn(["bun", import.meta.path, "--map", NAME, "--worker", p.join(",")], { stdout: "pipe", stderr: "inherit", cwd: ROOT }); let rest = "";
    const reader = child.stdout.getReader(), text = new TextDecoder(); for (;;) { const { value, done } = await reader.read(); if (done) break; rest += text.decode(value, { stream: true }); let k; while ((k = rest.indexOf("\n")) >= 0) { const line = rest.slice(0, k); rest = rest.slice(k + 1); if (!line.startsWith("{")) continue; const r = JSON.parse(line); results.set(r.square, r); console.error(`sweep: ${r.square} ${"error" in r ? "FAILED" : `${r.seconds.toFixed(1)} s, ${r.rssMB} MB`} (${results.size} of ${list.length})`); } }
    if (await child.exited) throw new Error("a worker of the sweep failed"); }));
  // findings, the accepted ones apart
  const accepted: Accepted[] = ((Bun.TOML.parse(await Bun.file(join(import.meta.dir, "accepted.toml")).text()) as { accepted?: Accepted[] }).accepted ?? []);
  const out: object[] = [], lines: Line[] = [], commit = Bun.spawnSync(["git", "-C", ROOT, "rev-parse", "--short", "HEAD"]).stdout.toString().trim(), dirty = Bun.spawnSync(["git", "-C", ROOT, "status", "--porcelain", "worlds", "packages"]).stdout.toString().trim() !== "";
  out.push({ type: "run", started: started.toISOString(), commit: commit + (dirty ? " with changes" : ""), map: MAP, heights: `${PUBLIC_HEIGHTS} level ${settings.heightLevel}`, sample: n, seed, jobs, squares: list, bars: BARS });
  for (const l of list) { const r = results.get(l.square); if (!r) continue; if ("error" in r) { out.push({ type: "failed", square: l.square, kind: l.kind, error: r.error }); continue; }
    out.push({ type: "time", square: l.square, kind: l.kind, seconds: +r.seconds.toFixed(2), rssMB: r.rssMB, counts: r.counts });
    for (const c of r.checks) { const worst = c.findings.reduce<Finding | undefined>((w, f) => !w || f.value > w.value ? f : w, undefined), mine: Line[] = c.findings.map((f) => ({ type: "finding", square: l.square, kind: l.kind, check: f.check, what: f.what, value: +f.value.toFixed(3), east: +f.e.toFixed(1), north: +f.n.toFixed(1), note: f.note, link: link(lab, f) }));
      for (const m of mine) { const a = accepted.find((x) => same(m, x)); if (a) { if (worse(m.value, a.value)) m.worse = a.value; else m.accepted = `${a.reason} (${a.date})`; } }
      lines.push(...mine); out.push({ type: "square", square: l.square, kind: l.kind, check: c.check, measured: c.measured, of: c.of, findings: mine.filter((m) => !m.accepted).length, accepted: mine.filter((m) => m.accepted).length, worst: worst ? +worst.value.toFixed(3) : null, where: worst ? [+worst.e.toFixed(1), +worst.n.toFixed(1)] : null, link: worst ? link(lab, worst) : null, ...c.extra }); } }
  out.push(...lines);
  const earlier: any[] = against ? (await Bun.file(against).text()).trim().split("\n").map((s) => JSON.parse(s)) : [], cmp = against ? compare(lines, earlier.filter((o) => o.type === "finding"), { now: (out as any[]).filter((o) => o.type === "time").map((o) => o.square), was: earlier.filter((o) => o.type === "time").map((o) => o.square) }) : undefined;
  const seconds = (performance.now() - t0) / 1000, times = [...results.values()].filter((r): r is Result => !("error" in r)), peak = Math.max(0, ...times.map((r) => r.rssMB));
  out.push({ type: "end", seconds: +seconds.toFixed(1), squares: times.length, failed: results.size - times.length, perSquare: { mean: +(times.reduce((s, r) => s + r.seconds, 0) / (times.length || 1)).toFixed(1), most: +Math.max(0, ...times.map((r) => r.seconds)).toFixed(1) }, peakMBperProcess: peak, ...(cmp ? { compared: basename(against!), new: cmp.new.length, gone: cmp.gone.length, worse: cmp.worse.length } : {}) });
  // the summary
  const cm = (l: Line) => l.check === "steps" || l.check === "seams" || l.what === "road under water" ? `${(l.value * 100).toFixed(1)} cm` : `${l.value.toFixed(2)} m`, row = (l: Line) => `| ${cm(l)} | ${l.what}${l.note ? ": " + l.note : ""} | ${l.square} (${l.kind}) | ${l.east.toFixed(0)}, ${l.north.toFixed(0)} | [open](${l.link}) |`;
  const md: string[] = [`# Sweep of ${started.toISOString().slice(0, 16).replace("T", " ")} UTC`, "", `Code ${commit}${dirty ? " with changes" : ""}; ${NAME} map; heights ${PUBLIC_HEIGHTS} at level ${settings.heightLevel}; seed ${seed}, ${n} drawn${asked.length ? " + " + asked.join("; ") : ""}. ${times.length} squares in ${seconds.toFixed(0)} s with ${jobs} processes: ${(times.reduce((s, r) => s + r.seconds, 0) / (times.length || 1)).toFixed(1)} s a square on average (most ${Math.max(0, ...times.map((r) => r.seconds)).toFixed(1)} s, each with its two neighbours), at most ${peak} MB a process.${results.size > times.length ? ` FAILED: ${[...results.values()].filter((r) => "error" in r).map((r) => r.square).join(", ")}.` : ""}`, "",
    "| Check | Squares | Measured | Findings | Accepted | Squares with findings |", "|---|---|---|---|---|---|"];
  for (const c of CHECKS) { const sq = out.filter((o: any) => o.type === "square" && o.check === c) as any[], f = lines.filter((l) => l.check === c); md.push(`| ${c} | ${sq.length} | ${sq.reduce((s, o) => s + o.measured, 0).toLocaleString("en")} ${sq[0]?.of ?? ""} | ${f.filter((l) => !l.accepted).length} | ${f.filter((l) => l.accepted).length} | ${new Set(f.filter((l) => !l.accepted).map((l) => l.square)).size} |`); }
  const empty = list.filter((l) => { const t = out.find((o: any) => o.type === "time" && o.square === l.square) as any; return t && t.counts.houses === 0 && t.counts.ways <= EMPTY_WAYS; }), seamMax = Math.max(0, ...out.filter((o: any) => o.type === "square" && o.check === "seams").map((o: any) => o["largest difference, m"] ?? 0));
  md.push("", `Seams: the largest difference of the run is ${seamMax.toFixed(4)} m. The check reads the ground and the roads as the page reads them on either side of an edge; neighbours' grounds are equal there by construction (the test shifts one to show the check fires). What the page draws at an edge between pieces of different detail is not measured.`, "", `Measure next to nothing (no buildings, at most ${EMPTY_WAYS} driven ways): ${empty.length} of ${list.length} squares${empty.length ? ": " + empty.map((l) => `${l.square} (${l.kind})`).join(", ") : ""}.`);
  for (const c of CHECKS) { const f = lines.filter((l) => l.check === c && !l.accepted).sort((a, b) => b.value - a.value); md.push("", `## ${c}: ${f.length} findings${f.length ? ", the worst ten" : ""}`); const kinds = new Map<string, number>(); for (const l of f) kinds.set(l.what, (kinds.get(l.what) ?? 0) + 1); if (kinds.size) md.push("", [...kinds].map(([k, v]) => `${k}: ${v}`).join("; ")); if (f.length) md.push("", "| Worst | What | Square | East, north | Lab |", "|---|---|---|---|---|", ...f.slice(0, 10).map((l) => row(l) + (l.worse !== undefined ? ` (accepted at ${l.worse}, now worse)` : ""))); }
  const acc = lines.filter((l) => l.accepted); md.push("", `## Accepted, looked at before: ${acc.length} of ${accepted.length} found`, "", ...acc.map((l) => `- ${l.check}, ${l.what}, ${cm(l)} at ${l.east.toFixed(0)}, ${l.north.toFixed(0)}: ${l.accepted}`), ...accepted.filter((a) => !lines.some((l) => same(l, a))).map((a) => `- not found this time: ${a.check}, ${a.what} at ${a.east}, ${a.north} (${a.reason})`));
  md.push("", "## Squares", "", "| Square | Kind | Seconds | Houses | Cars | Trees | Ways driven | " + CHECKS.join(" | ") + " | Steps over 2 cm |", "|---|---|---|---|---|---|---|" + CHECKS.map(() => "---|").join("") + "---|");
  for (const l of list) { const t = out.find((o: any) => o.type === "time" && o.square === l.square) as any; if (!t) { md.push(`| ${l.square} | ${l.kind} | failed |`); continue; } const per = CHECKS.map((c) => (out.find((o: any) => o.type === "square" && o.square === l.square && o.check === c) as any)?.findings ?? "-"), st = out.find((o: any) => o.type === "square" && o.square === l.square && o.check === "steps") as any; md.push(`| ${l.square}${l.named ? ` (${l.named})` : ""}${empty.includes(l) ? " (next to nothing)" : ""} | ${l.kind} | ${t.seconds} | ${t.counts.houses} | ${t.counts.cars} | ${t.counts.trees} | ${t.counts.ways} | ${per.join(" | ")} | ${st?.["share over 0.02, %"] ?? "-"} % |`); }
  if (cmp) md.push("", `## Against ${basename(against!)} (${cmp.squares} squares in both)`, "", `New: ${cmp.new.length}. Gone: ${cmp.gone.length}. Worse by more than a tenth: ${cmp.worse.length}.`, ...cmp.new.slice(0, 20).map((l) => "- new: " + row(l).slice(2, -2)), ...cmp.gone.slice(0, 20).map((l) => "- gone: " + row(l).slice(2, -2)), ...cmp.worse.slice(0, 20).map((l) => `- worse (was ${l.was}): ` + row(l).slice(2, -2)));
  md.push("", `Bars and what each check measures: worlds/norway/lab/README.md, "The sweep". Values: steps, seams and water in cm; the rest in metres (how far in, how far apart; holes at a tunnel's mouth: metres of wheel line or wall over its open ground, or how far inside a building the mouth lies).`);
  mkdirSync(SWEEPS, { recursive: true }); const stamp = started.toISOString().slice(0, 19).replace(/:/g, "-"), file = join(SWEEPS, stamp + ".jsonl");
  writeFileSync(file, out.map((o) => JSON.stringify(o)).join("\n") + "\n"); writeFileSync(join(SWEEPS, stamp + ".md"), md.join("\n") + "\n");
  console.log(md.join("\n")); console.error(`sweep: ${file}`);
}
