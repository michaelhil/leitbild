// A place where several machines work in one ground: it moves them all, one after another, always in the same order, and then lets the ground settle, once. Who asks
// for the steps is not its business: a page that is alone, or a program that several pages are joined to (./serve.ts). It knows no machine by name.
import type { Field, Place, Run, Simulation } from "../../shared/simulation.ts";
import type { Earth } from "@shared/components";

/** Steps in a second. */ export const STEPS = 60;
/** What a person reads and works on a machine, as its own page has it. */
export type Tables = Pick<Simulation, "readings" | "settings"> & { controls: NonNullable<Simulation["controls"]> };
export interface Machine { id: string; asset: string; label: string; run: Run; tables: Tables }
/** What stands there and is run by nobody. */
export interface Standing { id: string; asset: string; label: string; at: Place }
/** Loose material: `on`: the machine and the node of its model that it lies in; else it lies in the place itself. */
export interface Lies { id: string; field: Field & { readonly floor?: Int32Array }; at: Place; on?: { machine: string; node: string } }

export class Workplace {
  steps = 0;
  constructor(readonly earth: Earth, readonly machines: readonly Machine[], readonly standing: readonly Standing[], private readonly settle: () => void) {}
  /** On by one step. */
  step() { for (const { run } of this.machines) run.go(1 / STEPS); this.settle(); this.steps++; }
  falls() { return this.machines.flatMap(({ run }) => run.world!().falling); }
  lies(): Lies[] {
    const all: Lies[] = []; for (const { id, run } of this.machines) for (const { on, ...f } of run.world!().fields) if (on) all.push({ ...f, id: `${id}/${f.id}`, on: { machine: id, node: on } }); else if (!all.some((x) => x.id === f.id)) all.push(f); return all;
  }
}
