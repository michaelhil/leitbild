// What a simulation needs, taken at build from the component's card and from the simulation's own facts (simulations/<name>/component.toml),
// in the units it wants. A value that is missing, unusable or impossible stops the build: nothing is filled in.
import { COMMON, convert, read, type Words } from "@shared/components";
import type { ComponentCard, Fact } from "../shared/component-card.ts";
import { nodesFromGlb, worldFrames, type KNode } from "../shared/kinematics.ts";
import { viewsOf, type ManifestJoint } from "../shared/manifest.ts";
import type { Need, Simulation, Values } from "../shared/simulation.ts";
import { SIMULATIONS } from "../simulations/index.ts";
import { facts, type BuiltEdition } from "./component-cards.ts";
import { drivenJob } from "./jobs.ts";
import { ROOT } from "../tools/timeline.ts";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** A fact as the simulation wants it, or the reason there is none. */
function value(words: Words, f: Fact | undefined, n: Need): number | readonly number[] | string {
  if (!f || f.value === undefined) return `${n.fact} is not stated`; if (f.fault) return `${n.fact}: ${f.fault}`;
  const one = (x: unknown) => typeof x === "number" ? convert(words, x, f.unit ?? "1", n.unit) : `${n.fact} is no number`, x = f.value;
  const all = n.as === "limits" ? f.allowed ?? (f.range !== undefined && typeof x === "number" ? [x - f.range, x + f.range] : []) : [x].flat();
  const out = all.map(one), bad = out.find((y) => typeof y === "string"); return bad !== undefined ? `${n.fact}: ${bad}` : n.as ? out as number[] : out.length === 1 ? out[0]! : `${n.fact} is a list, and one number is needed`;
}

export function simulationValues(sim: Simulation, card: ComponentCard, own: readonly Fact[], words: Words): Values {
  const out: Record<string, number | readonly number[]> = {}, wrong: string[] = [];
  for (const [k, n] of Object.entries(sim.needs)) {
    const at = n.fact.lastIndexOf("/"), among = n.own ? own : at < 0 ? card.facts : n.fact.startsWith("carries/") ? card.carries?.facts ?? [] : card.parts.find((p) => p.id === n.fact.slice(0, at))?.facts ?? [], v = value(words, among.find((f) => f.name === n.fact.slice(at + 1)), n);
    if (typeof v === "string") wrong.push(v); else out[k] = v;
  }
  if (wrong.length) throw new Error(`${card.id}: the simulation "${sim.label}" cannot run:\n  ${wrong.join("\n  ")}`);
  return out;
}

/** The joints that readings move, each with what makes a reading metres or radians. Each start is run once: an impossible value, or a joint that
 *  cannot stand where the run begins, is found here and not by a reader. */
export function movedJoints(sim: Simulation, values: Values, joints: readonly ManifestJoint[], words: Words): NonNullable<NonNullable<ComponentCard["simulation"]>["joints"]> {
  const out: Record<string, { by: string; times: number; node: string }> = {}, wrong: string[] = [];
  for (const r of sim.readings) if (r.joint) {
    const j = joints.find((x) => x.id === r.joint), times = j && convert(words, 1, r.unit, j.unit), bad = !j ? "the model has no such joint" : j.type === "ball" ? "one reading cannot say where a ball joint stands" : out[j.id] ? `${out[j.id]!.by} moves it already` : typeof times === "string" ? times : undefined;
    if (bad) wrong.push(`${r.id} moves ${r.joint}: ${bad}`); else out[j!.id] = { by: r.id, times: times as number, node: j!.child };
  }
  for (const { by } of sim.warmth?.of ?? []) if (!sim.readings.some((r) => r.id === by && r.unit === sim.warmth!.unit)) wrong.push(`warmth follows ${by}: there is no such reading in ${sim.warmth!.unit}`);
  for (const s of sim.starts) {
    const is = sim.begin(values, s.id).read();
    for (const [id, { by, times }] of Object.entries(out)) { const j = joints.find((x) => x.id === id)!, at = [is[by]!].flat().map((v) => v * times); if (at.some((v) => !(v >= j.lower - 1e-6 && v <= j.upper + 1e-6))) wrong.push(`${by} moves ${id}: it would begin "${s.label}" at ${at.join(" to ")} ${j.unit}, and goes from ${j.lower} to ${j.upper}`); }
  }
  if (wrong.length) throw new Error(`the simulation "${sim.label}" does not fit the model:\n  ${wrong.join("\n  ")}`); return out;
}

/** What the run reads off the model (Simulation.traces), every other joint as built, to a tenth of a millimetre or a milliradian. */
export function traced(sim: Simulation, nodes: KNode[]): Values {
  return Object.fromEntries(Object.entries(sim.traces ?? {}).map(([k, { node, of, gives }]) => {
    const poses = of.reduce<Record<string, number>[]>((all, [id, steps]) => {
      const j = nodes.find((n) => n.name === id)?.joint; if (!j || !nodes.some((n) => n.name === node)) throw new Error(`the simulation "${sim.label}" reads ${k} off ${node} and ${id}: the model has not both`);
      return all.flatMap((p) => Array.from({ length: steps + 1 }, (_, i) => ({ ...p, [id]: j.lower + (j.upper - j.lower) * i / steps })));
    }, [{}]);
    return [k, poses.map((p) => { const { t, q } = worldFrames(nodes, p)[node]!; return Math.round((gives === "ahead" ? t[0] : gives === "up" ? t[2] : -2 * Math.atan2(q[1], q[3])) * 1e4) / 1e4; })];
  }));
}

/** Gives every simulated component its values, and the joints of its model that the run moves, and holds its driven jobs against the run; or `only` some (componentCards). */
export async function addSimulations(cards: ComponentCard[], editions: readonly BuiltEdition[], only?: readonly string[]): Promise<void> {
  const lib = read([join(ROOT, "simulations"), COMMON]), fault = lib.findings.find((f) => f.level === "error"); if (fault) throw new Error(`simulations: ${fault.where}: ${fault.text}`);
  const built = (c: ComponentCard) => c.root ? undefined : editions.find((e) => e.release === c.release);
  for (const [id, { name, load }] of Object.entries(SIMULATIONS)) {
    if (only && !only.includes(id)) continue;
    const card = cards.find((c) => c.id === id); if (!card) throw new Error(`simulations/${name}: there is no component "${id}"`);
    const { simulation } = await load(), own = facts(lib, lib.comps.get(name)!), made = built(card);
    const values = { ...simulationValues(simulation, card, own, lib.words), ...(simulation.traces && made ? traced(simulation, nodesFromGlb(readFileSync(join(made.lifted, "..", made.asset + ".glb")))) : {}) };
    for (const { zoom } of viewsOf(made?.manifest.datums ?? [])) if (zoom && !simulation.readings.some((r) => r.id === zoom)) throw new Error(`${id}: a view of the model draws nearer by "${zoom}", and the simulation "${simulation.label}" has no such reading`);
    const joints = movedJoints(simulation, values, made?.manifest.joints ?? [], lib.words);
    card.simulation = { label: simulation.label, values, own, ...(Object.keys(joints).length ? { joints } : {}) };
  }
  for (const c of cards) if (c.jobs?.some((j) => j.begin)) { const sim = (await SIMULATIONS[c.id]?.load())?.simulation; c.jobs = c.jobs.map((j) => j.begin ? drivenJob(j, c, sim, lib.words, viewsOf(built(c)?.manifest.datums ?? []).map((v) => v.id)) : j); }
}
