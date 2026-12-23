// What the runs of a plant's components (holding-pressure, stuck-relief, swell-and-shrink …) have in common: how a needed value is written, how a table is read
// between its points, how a choice is offered, and how what happens is told. It knows no component. Water and steam as numbers: simulations/water-and-steam.
import type { Need, Note } from "../shared/simulation.ts";

export const need = (fact: string, unit: string, least: number, most: number, more: Pick<Need, "own" | "as"> = {}): Need => ({ fact, unit, least, most, ...more });
export const OWN = { own: true } as const, LIST = { own: true, as: "list" } as const;

/** The value at `x` on the line through the points; before the first and after the last it goes on straight. `xs` rises. */
export const line = (x: number, xs: readonly number[], ys: readonly number[]) => { let i = 1; while (i < xs.length - 1 && xs[i]! < x) i++; return ys[i - 1]! + (ys[i]! - ys[i - 1]!) * (x - xs[i - 1]!) / (xs[i]! - xs[i - 1]!); };
/** What is wrong with a table: its first list has to rise, and the others need as many points. */
export const uneven = (table: Readonly<Record<string, readonly number[]>>): string[] => {
  const [[first, xs], ...rest] = Object.entries(table) as [[string, readonly number[]], ...[string, readonly number[]][]];
  return [...(xs.some((x, i) => i > 0 && x <= xs[i - 1]!) ? [`${first} does not rise from point to point`] : []), ...rest.filter(([, ys]) => ys.length !== xs.length).map(([k, ys]) => `${k} has ${ys.length} points and ${first} ${xs.length}`)];
};

export const choice = (id: string, label: string, ...options: [string, string][]) => ({ id, label, options: options.map(([id, label]) => ({ id, label })) });

/** The notes of one run. `happened`: told as it happens. `tell`: told when it comes to be so, and marked when it no longer is. */
export function telling(now: () => number) {
  const notes: Note[] = [], standing = new Map<string, Note>();
  const happened = (text: string, grave?: 1 | 2) => { const x: Note = { t: now(), text, ...(grave ? { grave } : {}) }; notes.push(x); return x; };
  const tell = (id: string, so: boolean, text: () => string, grave: 1 | 2) => {
    const there = standing.get(id);
    if (so && !there) standing.set(id, happened(text(), grave));
    else if (!so && there) { there.over = now(); standing.delete(id); }
  };
  return { notes, happened, tell };
}
