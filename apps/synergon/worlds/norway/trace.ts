// Timing marks of the page and its builders, for the drive lab (lab/lab.ts `lab.timing()`; lab/timing.ts reads them). Off unless the lab
// listens: a mark is then a call that checks one flag and returns, with no clock read, nothing allocated and no text built. On, every mark is
// an event on one clock (ms since 1970, to a fraction of a ms), so that the page's and the builders' marks lie on one time line; a builder
// sends its own to the page every quarter of a second.
export interface Ev { k: string; s: number; e: number; sq?: string; n?: number; by?: number; x?: Record<string, number> }
/** Whether the lab listens: in the page from `listen()` (lab/lab.ts, before the page starts); in a builder from its start (`timing`). */
export let timing = false;
const events: Ev[] = []; let handed: Record<string, number> | undefined;
export const listen = () => { timing = true; };
/** The clock, ms since 1970; 0 while nobody listens. */
export const now = () => timing ? performance.timeOrigin + performance.now() : 0;
/** An event from `s` to now. `sq`: its square, `n`: a count or a level, `x`: its laps. */
export const span = (k: string, s: number, sq?: string, n?: number, x?: Record<string, number>) => { if (timing) events.push({ k, s, e: now(), sq, n, x }); };
/** The events since last taken. */
export const take = () => events.splice(0);
/** A builder's events, taken by the page. */
export const gather = (list: Ev[], by: number) => { for (const e of list) { e.by = by; events.push(e); } };
export interface Laps { lap(name: string): void; readonly r: Record<string, number> }
/** Laps of one piece of work: each the time since the one before, added up under its name. Undefined while nobody listens. */
export const laps = (): Laps | undefined => { if (!timing) return undefined; let t = now(); const r: Record<string, number> = {}; return { lap(name) { const n = now(); r[name] = (r[name] ?? 0) + n - t; t = n; }, r }; };
/** `r`, made by work that runs to its end at once; its laps, closed by a lap "pack", go to `handover()`. */
export const lapped = <T>(r: T, l: Laps | undefined): T => { if (l) { l.lap("pack"); handed = l.r; } return r; };
export const handover = () => { const r = handed; handed = undefined; return r; };
