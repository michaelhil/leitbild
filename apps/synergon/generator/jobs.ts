// Reads the jobs: jobs/<component>/<job>.toml, one file each, strictly: a word the format does not have stops the build.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ComponentCard } from "../shared/component-card.ts";
import { convert, quantity, type Words } from "@shared/components";
import { factOf, so, type Job, type JobStep, type When } from "../shared/job.ts";
import type { ManifestJoint } from "../shared/manifest.ts";
import type { Simulation } from "../shared/simulation.ts";

const TOP = { job: "text", about: "text", basis: "text", note: "text", start: "texts", "set?": "places", "leaves?": "places", "through?": "texts", "without?": "texts", "things?": "table", "gear?": "table", step: "steps" };
const THING = { label: "text", "over?": "text", "is?": "water", "high?": "length", "wide?": "length" }, GEAR = { label: "text", carries: "kilograms" }, HOLD = { ask: "text", by: "text", then: "texts" };
const STEP = { id: "text", do: "text", say: "text", "off?": "texts", "on?": "texts", "show?": "texts", "lift?": "text", "cut?": "yes", "whole?": "texts", "set?": "places", "needs?": "texts", "hold?": "table", "critical?": "text", "wrong?": "text", "then?": "texts", "ends?": "texts", "facts?": "texts", "who?": "texts", "hours?": "range" };
/** The words of a job that is driven, which has a `begin`. */
const DRIVEN = { job: "text", about: "text", basis: "text", note: "text", start: "texts", begin: "text", "view?": "text", "score?": "limits", "brief?": "texts", step: "steps" }, TURN = { id: "text", do: "text", say: "text", "show?": "texts", until: "limits", "wrong?": "text", "wrong-when?": "limits" };
type Table = Record<string, unknown>;
/** What a joint is set to, as it is written, in metres or radians. */
const PLACE = /^(-?\d+(?:\.\d+)?) (mm|deg)$/, place = (s: string) => { const [, n, unit] = PLACE.exec(s)!; return unit === "mm" ? Number(n) / 1000 : Number(n) * Math.PI / 180; };
const placed = (t: unknown) => Object.fromEntries(Object.entries(t as Record<string, string>).map(([j, v]) => [j, place(v)]));
const text = (v: unknown) => typeof v === "string" && !!v.trim(), table = (v: unknown) => typeof v === "object" && !!v && !Array.isArray(v);
const IS: Record<string, (v: unknown) => boolean> = {
  text, table, yes: (v) => v === true, water: (v) => v === "water", texts: (v) => Array.isArray(v) && v.length > 0 && v.every(text), steps: (v) => Array.isArray(v) && v.length > 0 && v.every(table),
  places: (v) => table(v) && Object.keys(v as Table).length > 0 && Object.values(v as Table).every((x) => typeof x === "string" && PLACE.test(x)),
  limits: (v) => table(v) && Object.keys(v as Table).some((k) => k !== "for") && Object.values(v as Table).every(text),
  length: (v) => text(v) && /^\d+ mm$/.test(v as string),
  kilograms: (v) => text(v) && /^\d+ kg$/.test(v as string), range: (v) => Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === "number" && x > 0) && v[0] <= v[1],
};
const SAYS: Record<string, string> = { text: "a sentence", texts: "a list of sentences or names", table: "a table", yes: "true", water: '"water"', length: 'millimetres ("6500 mm")', steps: "a list of steps", kilograms: 'kilograms ("2000 kg")', places: 'joints of the model, each in mm or deg ({ J_door = "100 deg" })', range: "least and most, two numbers", limits: 'readings and settings of the run ({ speed = "at least 5 km/h", direction = "forward", for = "2 s" })' };

export function readJob(source: string, id: string, file = id): Job {
  const wrong: string[] = [], t = Bun.TOML.parse(source) as Table;
  const look = (x: Table, words: Record<string, string>, where: string) => {
    for (const k of Object.keys(x)) if (!(k in words) && !(k + "?" in words)) wrong.push(`${where}"${k}" is not a word here; there are ${Object.keys(words).map((w) => w.replace("?", "")).join(", ")}`);
    for (const [w, kind] of Object.entries(words)) { const k = w.replace("?", ""); if (x[k] === undefined ? !w.endsWith("?") : !IS[kind]!(x[k])) wrong.push(`${where}${k}: ${x[k] === undefined ? "is missing; it is" : "has to be"} ${SAYS[kind]}`); }
  };
  const driven = t.begin !== undefined; look(t, driven ? DRIVEN : TOP, "");
  for (const [k, v] of Object.entries(table(t.things) ? t.things as Table : {})) look(v as Table, THING, k + ": ");
  for (const [k, v] of Object.entries(table(t.gear) ? t.gear as Table : {})) look(v as Table, GEAR, k + ": ");
  for (const [i, s] of (Array.isArray(t.step) ? t.step as Table[] : []).entries()) { const at = `step ${i + 1}${text(s.id) ? " (" + s.id + ")" : ""}: `; look(s, driven ? TURN : STEP, at); if (table(s.hold)) look(s.hold as Table, HOLD, at + "hold: "); }
  if (wrong.length) throw new Error(`${file}:\n  ${wrong.join("\n  ")}`);
  const { job, step, gear, things, ...rest } = t as Table & { gear?: Record<string, { label: string; carries: string }>; things?: Record<string, Record<string, string>> };
  return { id, label: job, ...rest, ...(things ? { things: Object.fromEntries(Object.entries(things).map(([k, { high, wide, ...x }]) => [k, { ...x, ...(high ? { high: place(high) } : {}), ...(wide ? { wide: place(wide) } : {}) }])) } : {}), ...(gear ? { gear: Object.fromEntries(Object.entries(gear).map(([k, g]) => [k, { label: g.label, carries: parseInt(g.carries) }])) } : {}), ...(t.set ? { set: placed(t.set) } : {}), ...(t.leaves ? { leaves: placed(t.leaves) } : {}), steps: (step as JobStep[]).map((s) => s.set ? { ...s, set: placed(s.set) } : s) } as unknown as Job;
}
/** What a job sets that the model cannot do: a joint it does not have, one that only follows another, a place past its end. */
export function strangeJoints(job: Job, joints: readonly ManifestJoint[]): string[] {
  return [{ id: "start", set: job.set }, { id: "end", set: job.leaves }, ...job.steps].flatMap((s) => Object.entries(s.set ?? {}).flatMap(([id, to]) => {
    const j = joints.find((x) => x.id === id), bad = !j ? "the model has no such joint" : j.type === "ball" ? "one number cannot say where a ball joint stands" : j.locked ? "nobody moves it by itself" : to < j.lower - 1e-6 || to > j.upper + 1e-6 ? `it goes from ${j.lower} to ${j.upper} ${j.unit}` : undefined;
    return bad ? [`${s.id}: it sets ${id} to ${to}: ${bad}`] : [];
  }));
}
/** A driven job held against its component's run: each name in it is one of the run's, each limit fits and is given in the reading's own unit, and no step is
 *  done, or done wrong, before anybody has begun. A limit: "at least 5 km/h", "at most 0.3 m", "2 to 5 km/h"; a fact of the component, or "75 % of" it,
 *  stands for an amount. `views`: where the model can be seen from, the usual one first (shared/manifest.ts viewsOf). */
export function drivenJob(job: Job, card: ComponentCard, sim: Simulation | undefined, words: Words, views: readonly string[]): Job {
  const wrong: string[] = [], start = sim?.controls && sim.starts.find((s) => s.id === job.begin); if (!sim || !start) throw new Error(`jobs/${card.id}/${job.id}: there is no run to drive that begins at "${job.begin}"`);
  const options: Record<string, readonly string[]> = { ...Object.fromEntries(sim.settings.map((s) => [s.id, s.options.map((o) => o.id)])), view: views }, fact = (name?: string) => { const f = factOf(card, name); return typeof f?.value === "number" ? { value: f.value, unit: f.unit ?? "1" } : undefined; };
  const limits = (raw: object | undefined, at: string): When | undefined => raw && { for: 0, is: Object.fromEntries(Object.entries(raw as Record<string, string>).filter(([k]) => k !== "for").map(([k, text]) => {
    const say = (what: string) => { wrong.push(`${at}${k}: ${what}`); return [k, {}]; }, r = sim.readings.find((x) => x.id === k); if (options[k]) return options[k].includes(text) ? [k, text] : say(`"${text}" is not one of ${options[k].join(", ")}`); if (!r) return say("the run has no such reading or setting");
    const [, one, only, from, to] = /^(?:at (least|most) (.+)|(.+) to (.+))$/.exec(text) ?? []; if (!one && !to) return say(`"${text}" is no limit ("at least 5 km/h", "at most 1 m", "2 to 5 km/h")`);
    const amount = (x: string, unit = "") => { const [, share = "100", name] = /^(?:(\d+) % of )?([a-z][\w-]*)$/.exec(x) ?? [], q = quantity(unit && Number.isFinite(Number(x)) ? `${x} ${unit}` : x), f = q.unit ? q as { value: number; unit: string } : fact(name), v = f ? convert(words, q.unit ? f.value : f.value * Number(share) / 100, f.unit, r.unit) : `"${x}" is no amount with a unit and no fact of the component`; if (typeof v === "string") say(v); return v as number; };
    const limit = one ? { [one]: amount(only!) } : { least: amount(from!, quantity(to).unit), most: amount(to!) }; return limit.least! >= limit.most! ? say(`"${text}" ends before it begins`) : [k, limit];
  })), ...("for" in raw ? { for: seconds(raw.for as string) } : {}) }, seconds = (x: string) => { const { value, unit } = quantity(x); if (unit !== "s") wrong.push(`for: "${x}" is no time in seconds`); return value as number; };
  const names = new Set([...sim.controls!.map((c) => c.signal), ...Object.keys(options)]), run = sim.begin(card.simulation!.values, start.id), set = { ...run.settings, view: views[0]! };
  const steps = job.steps.map((s, i): JobStep => {
    const at = `${s.id}: `, until = limits(s.until, at)!, slip = limits(s["wrong-when"], at); for (const n of s.show ?? []) if (!names.has(n)) wrong.push(`${at}the run has no lever or switch "${n}"`); if (slip && !s.wrong) wrong.push(`${at}it says when something is wrong, and not what`);
    for (const [text, l] of [[s.do, until], [s.say, until], [s.wrong, slip]] as const) for (const [, n] of text?.matchAll(/\{([^}]*)\}/g) ?? []) if (typeof l?.is[n!] !== "object" && !fact(n)) wrong.push(`${at}"{${n}}" is neither a limit of this step nor a fact of the component that is one number`);
    if (!i && !wrong.length && [until, slip].some((w) => w && so(w, run.read(), set))) wrong.push(`${at}it is done, or done wrong, before anybody has begun`); return { ...s, until, ...(slip ? { "wrong-when": slip } : {}) };
  }), score = limits(job.score, "score: ")?.is; for (const n of job.brief ?? []) if (!factOf(card, n)) wrong.push(`brief: there is no fact "${n}"`);
  if (job.view && !options.view!.includes(job.view)) wrong.push(`view: "${job.view}" is not one of ${options.view!.join(", ")}`);
  if (wrong.length) throw new Error(`jobs/${card.id}/${job.id} does not fit the run:\n  ${wrong.join("\n  ")}`); return { ...job, steps, ...(score ? { score } : {}) };
}
/** The jobs of a folder, by component. */
export function readJobs(root: string): Map<string, Job[]> {
  const out = new Map<string, Job[]>(); if (!existsSync(root)) return out;
  for (const c of readdirSync(root, { withFileTypes: true })) if (c.isDirectory())
    out.set(c.name, readdirSync(join(root, c.name)).filter((f) => f.endsWith(".toml")).sort().map((f) => readJob(readFileSync(join(root, c.name, f), "utf8"), f.slice(0, -5), `${c.name}/${f}`)));
  return out;
}
