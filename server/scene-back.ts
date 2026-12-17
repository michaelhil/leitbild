// The way back from an edit: the changes that lead from the scene after it to the scene before it, worked out from the two in one
// place, whatever the command did (shared/components/src/play.ts: edits, touched, standsOn). An edit can be taken back while
// no later one stands on it; what comes back comes last in the order of things, which says nothing.
import { apply, edits, free, standsOn, touched, type Touched } from "../shared/components/src/play.ts";
import type { Edit } from "../shared/components/src/scene.ts";
import { toDoc, toScene, type Beside } from "../shared/scene-form.ts";
import { plain, type SceneDoc } from "../shared/scene.ts";

type Table = Record<string, unknown>;
/** "told": what is said about the scene beside it (design decisions, runs, what waits), by table and name; null takes it out. */
export interface Back { readonly edits: readonly Edit[]; readonly told?: Readonly<Record<string, Table>>; readonly touched: Touched }

const tables = (b: Beside): Record<string, Table> => ({ design: b.design ?? {}, runs: b.runs ?? {}, lamps: b.waiting?.lamps ?? {}, shows: b.waiting?.shows ?? {}, unread: { ...b.unread } });
const full = (t: Table | undefined) => t !== undefined && Object.keys(t).length > 0;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function wayBack(after: SceneDoc, before: SceneDoc): Back {
  const a = toScene(after), b = toScene(before), back = edits(a.scene, b.scene), now = tables(a.beside), was = tables(b.beside);
  const told = Object.fromEntries(Object.keys(now).map(k => [k, Object.fromEntries([...new Set([...Object.keys(now[k]!), ...Object.keys(was[k]!)])].filter(n => !same(now[k]![n], was[k]![n])).map(n => [n, was[k]![n] ?? null]))] as const).filter(([, t]) => full(t)));
  const t = touched(edits(b.scene, a.scene), back);
  return structuredClone({ edits: back, ...(full(told) && { told }), touched: { ...t, written: [...t.written, ...Object.entries(told).flatMap(([k, x]) => Object.keys(x).map(n => k + "." + n))] } });
}
/** The scene with the edit taken back, on its revision. Throws when a thing the way back names is not there. */
export function takeBack(doc: SceneDoc, back: Back): SceneDoc {
  // copies of the tables: the scene taken back from is a stored record's, and stays as it was
  const { scene, beside: { version, ...beside } } = toScene(doc), t = Object.fromEntries(Object.entries(tables({ version, ...beside })).map(([k, x]) => [k, { ...x }]));
  for (const [k, x] of Object.entries(back.told ?? {})) for (const [n, v] of Object.entries(x)) if (v === null) delete t[k]![n]; else t[k] = { ...t[k], [n]: v };
  const { design, runs, lamps, shows, unread } = t, waiting = { ...(full(lamps) && { lamps }), ...(full(shows) && { shows }) };
  return structuredClone(toDoc(back.edits.reduce(apply, scene), { version, ...(full(design) && { design }), ...(full(runs) && { runs }), ...(full(waiting) && { waiting }), ...(full(unread) && { unread: unread as unknown as { content: unknown } }) }));
}
/** The scene without a thing and what stands in it: its cables go with it, and its lamps and pictures, which are its settings. */
export function without(doc: SceneDoc, id: string): SceneDoc { const { scene, beside } = toScene(doc); return structuredClone(toDoc(apply(scene, { remove: [id] }), beside)); }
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
