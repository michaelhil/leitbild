// bun worlds/norway/bake/rebuild.ts <folder> --extract <osm.pbf> [--from <step>] [--finish]
// Makes the national map again, every step in order, into a folder of its own: the in-between files stay there beside the edition in
// <folder>/norway (about 9 GB and 2.1 GB). Only through the Mac's gate with the Mac alone (work/drive-lab/BRIEF.md):
//   bun <main checkout>/work/wheel-loader/slot.ts --alone bun worlds/norway/bake/rebuild.ts <folder> --extract <osm.pbf>
// The sources are read where they lie (the Norway work folder's downloads, ../lab/paths.ts; the OSM extract wherever --extract or
// SYNERGON_OSM_EXTRACT says) and never written. A step whose outputs are whole is skipped; --from <step> makes it and all after it again;
// --finish makes only the last step again, for trying a rule of the last step (about 10 minutes).
// The traps, written into the steps below: each step runs alone, one after the other (the map step holds about 8 GB, the land cover 6 GB,
// the forest and the last step 5 GB: two side by side do not fit in 16 GB); the map step stores the points only where none are stored
// (map.ts), so its point files go first; the last step writes kinds.bin into the work folder and roads.bin and edition.json for the regions
// it is given only, so it is always given all; the N50 tables must lie inflated in their download folder already (inflating writes there).
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statfsSync, writeFileSync } from "node:fs"; import { dirname, join, resolve, sep } from "node:path";
import { NORWAY_WORK } from "../lab/paths.ts"; import { source } from "./sources.ts";

const HERE = import.meta.dir, DOWNLOADS = join(NORWAY_WORK, "downloads"), GB = 1e9;
/** Free disk that must be left when a run has made everything it will make. */
export const FLOOR = 30 * GB;
const at = (item: string, ...p: string[]) => join(DOWNLOADS, item, ...p);
/** One step: its script and arguments, what it leaves (relative to the folder; a name ending in / is a folder that must hold files), about how
 *  much disk it adds (measured on 19 December), and the source it reads, by its download's record, for the edition's list of sources. */
export interface Step { name: string; run: (dir: string, extract: string) => string[]; leaves: string[]; adds: number; source?: { name: string; item: string }; before?: (dir: string) => void }
export const STEPS: Step[] = [
  { name: "map", run: (d, x) => ["map.ts", x, d], leaves: ["point-runs.bin", "points.bin", "point-ids.bin", "buildings.bin", "anchors.bin", "quays.bin", "tunnels.bin", "places.json", "regions/"], adds: 5.5 * GB,
    before: (d) => { for (const f of ["point-runs.bin", "points.bin", "point-ids.bin"]) rmSync(join(d, f), { force: true }); } },
  { name: "land", run: (d) => ["land.ts", d, at("23-n50-norway", "lists.gdb")], leaves: ["regions/"], adds: 2.5 * GB, source: { name: "N50 Kartdata land cover, Kartverket", item: "23-n50-norway" } },
  { name: "register", run: (d) => ["register.ts", d, at("24-buildings-norway", "Basisdata_0000_Norge_25833_MatrikkelenBygning_GML.zip")], leaves: ["regions/"], adds: .2 * GB, source: { name: "Matrikkelen building points, Kartverket", item: "24-buildings-norway" } },
  { name: "forest", run: (d) => ["survey.ts", d, at("25-sr16-norway")], leaves: ["forest/"], adds: .8 * GB, source: { name: "SR16 forest survey, NIBIO", item: "25-sr16-norway" } },
  { name: "tunnels", run: (d) => ["tunnels.ts", d, at("22-coarse-norway"), at("26-nvdb-norway", "tunnels"), at("29-mouth-tiles")], leaves: ["tunnel-heights.bin"], adds: .01 * GB, source: { name: "NVDB tunnel tubes, Statens vegvesen", item: "26-nvdb-norway" } },
  { name: "names", run: (d, x) => ["names.ts", x, d, join(d, "norway")], leaves: ["norway/names.json"], adds: .03 * GB, before: (d) => mkdirSync(join(d, "norway"), { recursive: true }) },
  { name: "finish", run: (d) => ["finish.ts", d, join(d, "norway"), "all"], leaves: ["norway/edition.json", "kinds.bin"], adds: 2.3 * GB,
    before: (d) => { for (const f of readdirSync(join(d, "norway"))) if (f !== "names.json") rmSync(join(d, "norway", f), { force: true }); } },
];
/** The day a download is of: its edition as the record says it ("11 December 2026"), else the day it was fetched. */
export function dayOf(record: { edition?: string; fetched?: string }) {
  const m = /^(\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})$/.exec(record.edition ?? "");
  if (m) return `${m[3]}-${String(["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"].indexOf(m[2]!) + 1).padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  if (record.edition) throw new Error(`a download's edition "${record.edition}" is not a day this script reads`);
  if (!/^\d{4}-\d\d-\d\dT/.test(record.fetched ?? "")) throw new Error("a download's record says neither its edition nor when it was fetched"); return record.fetched!.slice(0, 10);
}
/** Which steps run: from the first whose mark or outputs are missing, or from `from` if that comes earlier; `finish` alone only where all before it are done. */
export function plan(done: (s: Step) => boolean, opts: { from?: string; finish?: boolean }): Step[] {
  const first = STEPS.findIndex((s) => !done(s)), asked = opts.finish ? STEPS.length - 1 : opts.from === undefined ? -1 : STEPS.findIndex((s) => s.name === opts.from);
  if (opts.from !== undefined && asked < 0) throw new Error(`no step "${opts.from}"; the steps are ${STEPS.map((s) => s.name).join(", ")}`);
  if (opts.finish && first >= 0 && first < asked) throw new Error(`--finish: the step "${STEPS[first]!.name}" is not done in this folder; run without --finish first`);
  const start = first < 0 ? asked : asked < 0 ? first : Math.min(first, asked); return start < 0 ? [] : STEPS.slice(start);
}
/** The folder, refused where it lies in the Norway work folder (whose maps and sources are never written) or is that folder. */
export function folderOf(given: string, norwayWork = NORWAY_WORK) {
  const real = (p: string): string => existsSync(p) ? realpathSync(p) : join(real(dirname(p)), p.slice(dirname(p).length + 1)), dir = real(resolve(given)), work = real(resolve(norwayWork));
  if (dir === work || dir.startsWith(work + sep)) throw new Error(`${dir}: lies in the Norway work folder (${work}), which this script never writes`); return dir;
}
/** Whether the process that holds the gate with the Mac alone is this one or one it was started by (the gate's own mark, work/wheel-loader/slot.ts). */
function underGateAlone() {
  let holder = 0; try { holder = Number(readFileSync("/tmp/synergon-alone-wanted/pid", "utf8")); } catch { return false; } if (!holder) return false;
  for (let pid = process.pid; pid > 1;) { if (pid === holder) return true; pid = Number(Bun.spawnSync(["ps", "-o", "ppid=", "-p", String(pid)]).stdout.toString().trim() || 0); } return false;
}
const done = (dir: string) => (s: Step) => existsSync(join(dir, "steps", s.name + ".json")) && s.leaves.every((l) => l.endsWith("/") ? existsSync(join(dir, l)) && readdirSync(join(dir, l)).length > 0 : existsSync(join(dir, l)));

if (import.meta.main) {
  const args = process.argv.slice(2), opt = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; }, given = args.find((a, i) => !a.startsWith("--") && !["--from", "--extract"].includes(args[i - 1] ?? ""));
  if (!given || args.includes("--help")) { console.error("bun worlds/norway/bake/rebuild.ts <folder> --extract <osm.pbf> [--from map|land|register|forest|tunnels|names|finish] [--finish]   (through the gate, --alone)"); process.exit(2); }
  const dir = folderOf(given), extract = opt("--extract") ?? process.env.SYNERGON_OSM_EXTRACT, steps = plan(done(dir), { from: opt("--from"), finish: args.includes("--finish") });
  if (!steps.length) { console.log(`${dir}: every step is done; --from <step> or --finish to make again`); process.exit(0); }
  if (!underGateAlone()) throw new Error("the rebuild runs only through the Mac's gate with the Mac alone: bun …/work/wheel-loader/slot.ts --alone bun worlds/norway/bake/rebuild.ts …");
  if (steps.some((s) => s.name === "map" || s.name === "names") && !(extract && existsSync(extract))) throw new Error(`the OSM extract: --extract <file> or SYNERGON_OSM_EXTRACT (now ${extract ?? "not given"})`);
  if (steps.some((s) => s.name === "land") && !existsSync(at("23-n50-norway", "lists.gdb"))) throw new Error(`N50 is not inflated in ${at("23-n50-norway")}: that writes into the download's folder, which this script does not`);
  for (const s of steps) for (const a of s.run(dir, extract ?? "").slice(1)) if (a.startsWith(DOWNLOADS) && !existsSync(a)) throw new Error(`${s.name}: ${a} is not there`);
  mkdirSync(join(dir, "steps"), { recursive: true }); const fs = statfsSync(dir), free = fs.bavail * fs.bsize, need = steps.reduce((t, s) => t + s.adds, 0);
  if (free - need < FLOOR) throw new Error(`${(free / GB).toFixed(0)} GB free; this run adds about ${(need / GB).toFixed(1)} GB and must leave ${FLOOR / GB} GB`);
  console.log(`rebuild into ${dir}: ${steps.map((s) => s.name).join(", ")}; ${(free / GB).toFixed(0)} GB free, about ${(need / GB).toFixed(1)} GB to add`);
  for (const s of steps) rmSync(join(dir, "steps", s.name + ".json"), { force: true });   // a step cut short, and all after it, run again next time
  const t0 = performance.now();
  for (const s of steps) {
    s.before?.(dir); const t = performance.now(), child = Bun.spawn(["/usr/bin/time", "-l", "bun", join(HERE, s.run(dir, extract ?? "")[0]!), ...s.run(dir, extract ?? "").slice(1)], { cwd: join(HERE, "../../.."), stdout: "inherit", stderr: "pipe" });
    console.log(`== ${s.name} ${new Date().toTimeString().slice(0, 5)}`); let rest = "", resident = 0, footprint = 0; const text = new TextDecoder();
    for await (const part of child.stderr as unknown as AsyncIterable<Uint8Array>) { rest += text.decode(part, { stream: true }); let k; while ((k = rest.indexOf("\n")) >= 0) { const line = rest.slice(0, k); rest = rest.slice(k + 1); const m = /^\s*(\d+)\s+(maximum resident set size|peak memory footprint)$/.exec(line); if (m) { if (m[2] === "peak memory footprint") footprint = Number(m[1]); else resident = Number(m[1]); continue; } if (/^\s*\d+\s+[a-z ]+$|^\s*[\d.]+ real/.test(line)) continue; process.stderr.write(line + "\n"); } }
    const code = await child.exited, seconds = Math.round((performance.now() - t) / 1000); if (code !== 0) throw new Error(`${s.name} ended with ${code} after ${seconds} s; this step and those after it run again next time`);
    if (s.source) { const record = await Bun.file(at(s.source.item, "record.json")).json(); await source(dir, s.source.name, dayOf(record)); }
    const fsNow = statfsSync(dir), mark = { seconds, "GB resident at most": +(resident / GB).toFixed(2), "GB footprint at most": +(footprint / GB).toFixed(2), "GB free after": +(fsNow.bavail * fsNow.bsize / GB).toFixed(1), at: new Date().toISOString() };
    writeFileSync(join(dir, "steps", s.name + ".json"), JSON.stringify(mark, null, 1) + "\n"); console.log(`== ${s.name}: ${seconds} s, at most ${mark["GB resident at most"]} GB resident, ${mark["GB footprint at most"]} GB footprint; ${mark["GB free after"]} GB free`);
  }
  console.log(`rebuild done: ${Math.round((performance.now() - t0) / 1000)} s; the edition is ${join(dir, "norway")} (trial: true)`);
}
