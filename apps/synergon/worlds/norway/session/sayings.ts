// What components of a session say in a sentence: one whose "3d" visual follows a variable under `said` (a machine's stone-work, what its digging came
// to; a task, what it came to). The page shows a sentence when it changes, never one that was already said when it first looked. What speaks inside the
// machine the page sits in speaks without a name; everything else under the label of the component of the scenario it is in.
import type { Held, Visuals } from "./line.ts"; import { dataOf, followedOf } from "./visual.ts";

export class Sayings {
  private readonly last = new Map<string, string>(); private seen?: ReadonlyMap<string, Held>;
  /** The sentences that are new in what a look holds now. `visuals`: those of a definition once they have come; nothing while they are asked for, null
   *  where it has none. `mine`: the component the page sits in. */
  hear(held: ReadonlyMap<string, Held> | undefined, visuals: (of: string) => Visuals | null | undefined, mine?: string): string[] {
    if (!held || held === this.seen) return []; const out: string[] = []; let waits = false;
    for (const c of held.values()) {
      if (c.of === undefined) continue; const v = visuals(c.of); if (v === undefined) { waits = true; continue; } const follows = followedOf(v ?? undefined, "said"); if (follows === undefined) continue;
      const said = c.variables?.[follows], text = typeof said === "string" ? said : "", had = this.last.get(c.name); this.last.set(c.name, text); if (had === undefined || text === had || !text) continue;
      const top = "/" + c.name.split("/")[1], own = mine !== undefined && (c.name === mine || c.name.startsWith(mine + "/")), label = own ? undefined : dataOf(held.get(top) ?? c, "label");
      out.push(own ? text : `${typeof label === "string" ? label : top.slice(1)}: ${text}`);
    }
    if (!waits) this.seen = held; return out;
  }
  clear() { this.last.clear(); this.seen = undefined; }
}
