// The way back from an edit: the changes that lead from the scene after it to the scene before it, worked out from the two in one
// place, whatever the command did (packages/components/src/play.ts: edits, touched, standsOn). An edit can be taken back while
// no later one stands on it; what comes back comes last in the order of things, which says nothing.
import { apply, edits, free, standsOn, touched, type Touched } from "@shared/components/play";
import type { Edit } from "@shared/components/scene";
import type { Told, Written } from "../shared/scene-reader.ts";
import { plain } from "../shared/scene.ts";

type Table = Record<string, unknown>;
/** "told": what is said about the scene beside it (design decisions, runs, notes), by table and name; null takes it out. */
export interface Back { readonly edits: readonly Edit[]; readonly told?: Readonly<Record<string, Table>>; readonly touched: Touched }

/** All that is told but the version, whatever the tables are called: one that this file did not know would be lost with the next edit taken back. */
const tables = ({ version: _, ...texts }: Told): Record<string, Table> => texts as Record<string, Table>;
const full = (t: Table | undefined) => t !== undefined && Object.keys(t).length > 0;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function wayBack(after: Written, before: Written): Back {
  const back = edits(after.arranged, before.arranged), now = tables(after.told), was = tables(before.told);
  const told = Object.fromEntries([...new Set([...Object.keys(now), ...Object.keys(was)])].map(k => { const a = now[k] ?? {}, b = was[k] ?? {}; return [k, Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].filter(n => !same(a[n], b[n])).map(n => [n, b[n] ?? null]))] as const; }).filter(([, t]) => full(t)));
  const t = touched(edits(before.arranged, after.arranged), back);
  return structuredClone({ edits: back, ...(full(told) && { told }), touched: { ...t, written: [...t.written, ...Object.entries(told).flatMap(([k, x]) => Object.keys(x).map(n => k + "." + n))] } });
}
/** The scene with the edit taken back, on its revision. Throws when a thing the way back names is not there. */
export function takeBack({ arranged, told }: Written, back: Back): Written {
  // copies of the tables: the scene taken back from is a stored record's, and stays as it was
  const t = Object.fromEntries(Object.entries(tables(told)).map(([k, x]) => [k, { ...x }]));
  for (const [k, x] of Object.entries(back.told ?? {})) for (const [n, v] of Object.entries(x)) if (v === null) delete t[k]?.[n]; else t[k] = { ...t[k], [n]: v };
  return structuredClone({ arranged: back.edits.reduce(apply, arranged), told: { version: told.version, ...Object.fromEntries(Object.entries(t).filter(([, x]) => full(x))) } });
}
/** A stored way back, read leniently: one of an earlier release, or none, is kept and never offered. */
export const isBack = (x: unknown): x is Back => plain(x) && Array.isArray(x.edits) && plain(x.touched) && ["whole", "needs", "written"].every(k => Array.isArray((x.touched as Table)[k])) && plain((x.touched as Table).set);

interface Entry { readonly version: number; readonly back?: Back; readonly undoes?: number }
/** The edits not taken back, the newest first. There is no redo: one taken back never returns. */
export function standing<E extends Entry>(history: readonly E[]): (E & { readonly back: Back })[] {
  const undone = new Set(history.flatMap(e => e.undoes ?? []));
  return history.filter((e): e is E & { back: Back } => isBack(e.back) && e.undoes === undefined && !undone.has(e.version)).reverse();
}
export function undoable<E extends Entry>(history: readonly E[]) { const all = standing(history), ok = free(all.map(e => e.back.touched)); return all.filter((_, n) => ok[n]); }
/** The edit to take back before this one: the newest that stands on it, or on that one, and so on, so that it can go now. */
export function inTheWay<E extends Entry>(history: readonly E[], of: E & { readonly back: Back }) {
  const all = standing(history), over = (x: E & { readonly back: Back }) => all.find(e => e.version > x.version && standsOn(e.back.touched, x.back.touched));
  let first = over(of); for (let next = first; next; next = over(next)) first = next;
  return first;
}
/** Every id that came or went in the history, folded: a new thing that is named for somebody takes none of them. */
export const cameOrWent = (history: readonly Entry[]) => new Set(history.flatMap(e => isBack(e.back) ? e.back.touched.whole.map(id => id.toLowerCase()) : []));
