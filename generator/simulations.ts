// What a simulation needs, taken at build from the component's card and from the simulation's own facts (simulations/<name>/component.toml),
// in the units it wants. A value that is missing, unusable or impossible stops the build: nothing is filled in.
import { COMMON, convert, read, type Words } from "../shared/components/src/index.ts";
import type { ComponentCard, Fact } from "../shared/component-card.ts";
import type { Need, Simulation, Values } from "../shared/simulation.ts";
import { SIMULATIONS } from "../simulations/index.ts";
import { facts } from "./component-cards.ts";
import { ROOT } from "../tools/timeline.ts";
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
    const at = n.fact.lastIndexOf("/"), among = n.own ? own : at < 0 ? card.facts : card.parts.find((p) => p.id === n.fact.slice(0, at))?.facts ?? [], v = value(words, among.find((f) => f.name === n.fact.slice(at + 1)), n);
    if (typeof v === "string") wrong.push(v); else out[k] = v;
  }
  if (wrong.length) throw new Error(`${card.id}: the simulation "${sim.label}" cannot run:\n  ${wrong.join("\n  ")}`);
  return out;
}

/** Gives every simulated component its values, and runs each start once: an impossible value is found here and not by a reader. */
export async function addSimulations(cards: ComponentCard[]): Promise<void> {
  const lib = read([join(ROOT, "simulations"), COMMON]), fault = lib.findings.find((f) => f.level === "error"); if (fault) throw new Error(`simulations: ${fault.where}: ${fault.text}`);
  for (const [id, { name, load }] of Object.entries(SIMULATIONS)) {
    const card = cards.find((c) => c.id === id); if (!card) throw new Error(`simulations/${name}: there is no component "${id}"`);
    const { simulation } = await load(), own = facts(lib, lib.comps.get(name)!), values = simulationValues(simulation, card, own, lib.words);
    for (const s of simulation.starts) simulation.begin(values, s.id);
    card.simulation = { label: simulation.label, values, own };
  }
}
