// Reads the jobs: jobs/<component>/<job>.toml, one file each, strictly: a word the format does not have stops the build.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Job, JobStep } from "../shared/job.ts";

const TOP = { job: "text", about: "text", basis: "text", note: "text", start: "texts", "through?": "texts", "things?": "table", "gear?": "table", step: "steps" };
const THING = { label: "text", "over?": "text" }, GEAR = { label: "text", carries: "kilograms" }, HOLD = { ask: "text", by: "text", then: "texts" };
const STEP = { id: "text", do: "text", say: "text", "off?": "texts", "on?": "texts", "show?": "texts", "lift?": "text", "cut?": "yes", "hold?": "table", "critical?": "text", "wrong?": "text", "then?": "texts", "ends?": "texts", "facts?": "texts", "who?": "texts", "hours?": "range" };
type Table = Record<string, unknown>;
const text = (v: unknown) => typeof v === "string" && !!v.trim(), table = (v: unknown) => typeof v === "object" && !!v && !Array.isArray(v);
const IS: Record<string, (v: unknown) => boolean> = {
  text, table, yes: (v) => v === true, texts: (v) => Array.isArray(v) && v.length > 0 && v.every(text), steps: (v) => Array.isArray(v) && v.length > 0 && v.every(table),
  kilograms: (v) => text(v) && /^\d+ kg$/.test(v as string), range: (v) => Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === "number" && x > 0) && v[0] <= v[1],
};
const SAYS: Record<string, string> = { text: "a sentence", texts: "a list of sentences or names", table: "a table", yes: "true", steps: "a list of steps", kilograms: 'kilograms ("2000 kg")', range: "least and most, two numbers" };

export function readJob(source: string, id: string, file = id): Job {
  const wrong: string[] = [], t = Bun.TOML.parse(source) as Table;
  const look = (x: Table, words: Record<string, string>, where: string) => {
    for (const k of Object.keys(x)) if (!(k in words) && !(k + "?" in words)) wrong.push(`${where}"${k}" is not a word here; there are ${Object.keys(words).map((w) => w.replace("?", "")).join(", ")}`);
    for (const [w, kind] of Object.entries(words)) { const k = w.replace("?", ""); if (x[k] === undefined ? !w.endsWith("?") : !IS[kind]!(x[k])) wrong.push(`${where}${k}: ${x[k] === undefined ? "is missing; it is" : "has to be"} ${SAYS[kind]}`); }
  };
  look(t, TOP, "");
  for (const [k, v] of Object.entries(table(t.things) ? t.things as Table : {})) look(v as Table, THING, k + ": ");
  for (const [k, v] of Object.entries(table(t.gear) ? t.gear as Table : {})) look(v as Table, GEAR, k + ": ");
  for (const [i, s] of (Array.isArray(t.step) ? t.step as Table[] : []).entries()) { const at = `step ${i + 1}${text(s.id) ? " (" + s.id + ")" : ""}: `; look(s, STEP, at); if (table(s.hold)) look(s.hold as Table, HOLD, at + "hold: "); }
  if (wrong.length) throw new Error(`${file}:\n  ${wrong.join("\n  ")}`);
  const { job, step, gear, ...rest } = t as Table & { gear?: Record<string, { label: string; carries: string }> };
  return { id, label: job, ...rest, ...(gear ? { gear: Object.fromEntries(Object.entries(gear).map(([k, g]) => [k, { label: g.label, carries: parseInt(g.carries) }])) } : {}), steps: step as JobStep[] } as unknown as Job;
}
/** The jobs of a folder, by component. */
export function readJobs(root: string): Map<string, Job[]> {
  const out = new Map<string, Job[]>(); if (!existsSync(root)) return out;
  for (const c of readdirSync(root, { withFileTypes: true })) if (c.isDirectory())
    out.set(c.name, readdirSync(join(root, c.name)).filter((f) => f.endsWith(".toml")).sort().map((f) => readJob(readFileSync(join(root, c.name, f), "utf8"), f.slice(0, -5), `${c.name}/${f}`)));
  return out;
}
