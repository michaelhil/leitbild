// Reads the jobs: jobs/<component>/<job>.toml, one file each, strictly: a word the format does not have stops the build.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Job, JobStep } from "../shared/job.ts";
import type { ManifestJoint } from "../shared/manifest.ts";

const TOP = { job: "text", about: "text", basis: "text", note: "text", start: "texts", "set?": "places", "leaves?": "places", "through?": "texts", "things?": "table", "gear?": "table", step: "steps" };
const THING = { label: "text", "over?": "text" }, GEAR = { label: "text", carries: "kilograms" }, HOLD = { ask: "text", by: "text", then: "texts" };
const STEP = { id: "text", do: "text", say: "text", "off?": "texts", "on?": "texts", "show?": "texts", "lift?": "text", "cut?": "yes", "whole?": "texts", "set?": "places", "needs?": "texts", "hold?": "table", "critical?": "text", "wrong?": "text", "then?": "texts", "ends?": "texts", "facts?": "texts", "who?": "texts", "hours?": "range" };
type Table = Record<string, unknown>;
/** What a joint is set to, as it is written, in metres or radians. */
const PLACE = /^(-?\d+(?:\.\d+)?) (mm|deg)$/, place = (s: string) => { const [, n, unit] = PLACE.exec(s)!; return unit === "mm" ? Number(n) / 1000 : Number(n) * Math.PI / 180; };
const placed = (t: unknown) => Object.fromEntries(Object.entries(t as Record<string, string>).map(([j, v]) => [j, place(v)]));
const text = (v: unknown) => typeof v === "string" && !!v.trim(), table = (v: unknown) => typeof v === "object" && !!v && !Array.isArray(v);
const IS: Record<string, (v: unknown) => boolean> = {
  text, table, yes: (v) => v === true, texts: (v) => Array.isArray(v) && v.length > 0 && v.every(text), steps: (v) => Array.isArray(v) && v.length > 0 && v.every(table),
  places: (v) => table(v) && Object.keys(v as Table).length > 0 && Object.values(v as Table).every((x) => typeof x === "string" && PLACE.test(x)),
  kilograms: (v) => text(v) && /^\d+ kg$/.test(v as string), range: (v) => Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === "number" && x > 0) && v[0] <= v[1],
};
const SAYS: Record<string, string> = { text: "a sentence", texts: "a list of sentences or names", table: "a table", yes: "true", steps: "a list of steps", kilograms: 'kilograms ("2000 kg")', places: 'joints of the model, each in mm or deg ({ J_door = "100 deg" })', range: "least and most, two numbers" };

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
  return { id, label: job, ...rest, ...(gear ? { gear: Object.fromEntries(Object.entries(gear).map(([k, g]) => [k, { label: g.label, carries: parseInt(g.carries) }])) } : {}), ...(t.set ? { set: placed(t.set) } : {}), ...(t.leaves ? { leaves: placed(t.leaves) } : {}), steps: (step as JobStep[]).map((s) => s.set ? { ...s, set: placed(s.set) } : s) } as unknown as Job;
}
/** What a job sets that the model cannot do: a joint it does not have, one that only follows another, a place past its end. */
export function strangeJoints(job: Job, joints: readonly ManifestJoint[]): string[] {
  return [{ id: "start", set: job.set }, { id: "end", set: job.leaves }, ...job.steps].flatMap((s) => Object.entries(s.set ?? {}).flatMap(([id, to]) => {
    const j = joints.find((x) => x.id === id), bad = !j ? "the model has no such joint" : j.type === "ball" ? "one number cannot say where a ball joint stands" : j.locked ? "nobody moves it by itself" : to < j.lower - 1e-6 || to > j.upper + 1e-6 ? `it goes from ${j.lower} to ${j.upper} ${j.unit}` : undefined;
    return bad ? [`${s.id}: it sets ${id} to ${to}: ${bad}`] : [];
  }));
}
/** The jobs of a folder, by component. */
export function readJobs(root: string): Map<string, Job[]> {
  const out = new Map<string, Job[]>(); if (!existsSync(root)) return out;
  for (const c of readdirSync(root, { withFileTypes: true })) if (c.isDirectory())
    out.set(c.name, readdirSync(join(root, c.name)).filter((f) => f.endsWith(".toml")).sort().map((f) => readJob(readFileSync(join(root, c.name, f), "utf8"), f.slice(0, -5), `${c.name}/${f}`)));
  return out;
}
