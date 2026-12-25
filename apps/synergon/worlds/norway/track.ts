// Where a vehicle that somebody else moves has been and is going: the one a page round this one tells of (./framed.ts), about once a second. A track goes
// evenly between the places told, along the vehicle's route. Nothing here knows the picture (./moving.ts) or who tells.

/** Longitude and latitude, degrees. */
export type Point = readonly [number, number];
/** Where one vehicle is. */
export interface Place { id: string; at: Point; /** When it was there, ms, by the clock of whoever says so. */ when: number; /** The whole way it is on, if it is on one. */ route?: readonly Point[]; /** The first point of `route` it has not reached yet. */ next?: number; /** m/s */ speed?: number; /** Where it is going, also while it is on no way. */ to?: Point; /** Whether it goes through the air. */ flies?: boolean; /** Whether it is on the water, and then which way it points, degrees from true north to the right (./floating.ts). */ floats?: boolean; heading?: number; /** It goes, or lies as it came, with its stern first. */ astern?: boolean; /** The library's name for what it is. */ model?: string }
const real = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && v >= lo && v <= hi, point = (v: unknown): v is Point => Array.isArray(v) && v.length === 2 && real(v[0], -180, 180) && real(v[1], -90, 90);
/** One vehicle of a message, or nothing where it is not in this form. */
function placeOf(x: unknown): Place | undefined {
  const v = x as Record<string, unknown> | null; if (!v || typeof v.id !== "string" || !point(v.at) || !real(v.when, 0, 1e14)) return undefined;
  const way = Array.isArray(v.route) && v.route.length <= 100_000 && v.route.every(point) && Number.isInteger(v.next) && real(v.next, 0, v.route.length);
  return { id: v.id, at: v.at, when: v.when, ...(way ? { route: v.route as Point[], next: v.next as number } : {}), ...(real(v.speed, 0, 1000) ? { speed: v.speed } : {}), ...(point(v.to) ? { to: v.to } : {}), flies: v.flies === true, ...(v.floats === true ? { floats: true } : {}), ...(v.astern === true ? { astern: true } : {}), ...(real(v.heading, 0, 360) ? { heading: v.heading } : {}), ...(typeof v.model === "string" ? { model: v.model } : {}) };
}
/** Every vehicle of a `set` message (`{ type: "set", eye: { from: "seat", vehicle }, vehicles }`), without those that are not in this form; nothing where it tells of none at all. */
export function placesIn(data: unknown): Place[] | undefined { const m = data as { type?: unknown; vehicles?: unknown } | null; return typeof m === "object" && m?.type === "set" && Array.isArray(m.vehicles) ? m.vehicles.map(placeOf).filter((p) => p !== undefined) : undefined; }
/** Whether it is the word that nobody looks at the frame now. */
export const restIn = (data: unknown): boolean => typeof data === "object" && (data as { type?: unknown } | null)?.type === "rest";
/** Whether the person in it drives it by hand, or would if the scene were not paused. */
export function handIn(data: unknown): "drives" | "waits" | undefined { const hand = (data as { eye?: { hand?: unknown } }).eye?.hand; return hand === "drives" || hand === "waits" ? hand : undefined; }
/** Where the message puts one ashore, on foot, and which vehicle one looks for from there (`eye: { from: "shore", at, vehicle }`), if it does. */
export function shoreIn(data: unknown): { at: Point; vehicle: string } | undefined { const { eye } = data as { eye?: { from?: unknown; at?: unknown; vehicle?: unknown } }; return eye?.from === "shore" && point(eye.at) && typeof eye.vehicle === "string" ? { at: eye.at, vehicle: eye.vehicle } : undefined; }
/** Which of those the message puts one into, if any. */
export function seatIn(data: unknown, places: readonly Place[]): string | undefined { const { eye } = data as { eye?: { from?: unknown; vehicle?: unknown } }; return eye?.from === "seat" ? places.find((p) => p.id === eye.vehicle)?.id : undefined; }

/** Metres east and north. */
export type Flat = readonly [number, number];
/** A place on the flat map (./moving.ts turns degrees into metres). */
export interface Laid { at: Flat; when: number; route?: readonly Flat[]; next?: number; /** m/s, as the teller has it. */ speed?: number }
/** m: how far beside a way a point may lie that is still on it; how far a vehicle may go straight between two places before that counts as put elsewhere (World puts a unit from its station on the nearest road); one on no way, which somebody drives by hand, as far as its speed takes it in three seconds. */
const ON = 3, STRAIGHT = 12;
/** m/s: whoever would have to go faster than this, and than three times the speed told, was put there (a session that runs as fast as it can, or a unit reset). */
const FASTEST = 70;
/** ms: World's places come this far apart; two farther apart in time had a pause or a stop between them, and the vehicle set off that long before the second. */
export const APART = 1300;
/** m kept of the way behind. */
const BEHIND = 80;
const off = (a: Flat, b: Flat) => Math.hypot(b[0] - a[0], b[1] - a[1]);
/** The first place along a line, from its start and at most `most` metres on, that lies within ON of a point: the segment's end and the point on it. */
function meets(line: readonly Flat[], p: Flat, most: number): { k: number; at: Flat } | undefined {
  let run = 0, best: { k: number; at: Flat; d: number } | undefined;
  for (let k = 1; k < line.length && run <= most; k++) { const a = line[k - 1]!, b = line[k]!, dx = b[0] - a[0], dy = b[1] - a[1], u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))), at: Flat = [a[0] + dx * u, a[1] + dy * u], d = off(at, p); if (d < ON && d < (best?.d ?? Infinity)) best = { k, at, d }; else if (best) break; run += off(a, b); }
  return best;
}
/** One vehicle's way through its places: the line it went, the line it will go on by, and when it was how far along. Distances count on from its first place. */
export class Track {
  private line: Flat[] = []; private far: number[] = []; /** The newest place's number in `line`. */ private here = 0; private fixes: { t: number; d: number }[] = [];
  /** Counts up whenever what lies along the line behind a distance already asked for has changed (put elsewhere, or sent another way). */ turned = 0;
  /** When it was last heard of, and how far along it was then. */
  get newest() { return this.fixes.at(-1); }
  add(p: Laid) {
    const last = this.newest; if (last && p.when <= last.t) return; const ahead = this.line.slice(this.here), rest = p.route && p.next !== undefined ? [p.at, ...p.route.slice(p.next)] : [p.at]; if (!last) return this.put(p, rest);
    const from = ahead[0]!, fastest = Math.max(FASTEST, 3 * (p.speed ?? 0)), most = fastest * 3, gone = p.route && p.next !== undefined ? [...p.route.slice(0, p.next), p.at] : [p.at];
    // on along the way it was on; or to where its new way leaves the old one; or along the new way, which it was already on, or straight to its start
    let between: Flat[] | undefined; const on = meets(ahead, p.at, most); if (on) between = ahead.slice(1, on.k);
    else { this.turned++; const s = meets(ahead, gone[0]!, most); if (s && gone.length > 1) between = [...ahead.slice(1, s.k), s.at, ...gone.slice(1, -1)]; else { const b = meets(gone, from, Infinity); if (b) between = gone.slice(b.k, -1); else if (off(from, gone[0]!) <= (p.route ? STRAIGHT : Math.max(STRAIGHT, 3 * (p.speed ?? 0)))) between = gone.slice(0, -1); } }
    let run = 0, was = from; for (const q of [...between ?? [], p.at]) { run += off(was, q); was = q; } const t0 = Math.max(last.t, p.when - APART); if (!between || run / Math.max(.5, (p.when - t0) / 1000) > fastest) { this.turned++; return this.put(p, rest); }
    if (t0 > last.t) this.fixes.push({ t: t0, d: last.d }); this.fixes.push({ t: p.when, d: last.d + run });
    this.set([...this.line.slice(0, this.here + 1), ...between], this.far[0]!); this.here = this.line.length; this.set([...this.line, ...rest], this.far[0]!);
    let cut = 0; while (cut < this.here && this.far[cut + 1]! < last.d - BEHIND) cut++; if (cut) { const f = this.far[cut]!; this.here -= cut; this.set(this.line.slice(cut), f); } while (this.fixes.length > 12) this.fixes.shift();
  }
  private put(p: Laid, rest: Flat[]) { this.here = 0; this.set(rest, 0); this.fixes = [{ t: p.when, d: 0 }]; }
  private set(line: Flat[], from: number) { this.line = line; let d = from; this.far = line.map((q, k) => (d += k ? off(line[k - 1]!, q) : 0)); }
  /** How far along it was at a time: evenly between two places; before the first and after the last it stands. */
  private along(t: number) { const f = this.fixes; if (t <= f[0]!.t) return f[0]!.d; for (let k = 1; k < f.length; k++) if (t <= f[k]!.t) { const a = f[k - 1]!, b = f[k]!; return a.d + (b.d - a.d) * (t - a.t) / (b.t - a.t || 1); } return f.at(-1)!.d; }
  /** The same with the starts and stops taken gently: the mean over a second before and after. */
  gently(t: number) { let s = 0; for (let k = -8; k <= 8; k++) s += this.along(t + k * 125); return s / 17; }
  /** The point so far along and which way the line goes there (a unit vector); past an end, straight on. No way: it has never moved and is on no route. */
  at(d: number): { at: Flat; way?: Flat } {
    const l = this.line, f = this.far; let k = 1; while (k < l.length - 1 && f[k]! < d) k++; while (k < l.length - 1 && f[k] === f[k - 1]) k++; while (k > 1 && f[k] === f[k - 1]) k--;
    const a = l[k - 1]!, b = l[k]; if (!b || f[k] === f[k - 1]) return { at: a }; const n = f[k]! - f[k - 1]!, way: Flat = [(b[0] - a[0]) / n, (b[1] - a[1]) / n], u = d - f[k - 1]!; return { at: [a[0] + way[0] * u, a[1] + way[1] * u], way };
  }
}
