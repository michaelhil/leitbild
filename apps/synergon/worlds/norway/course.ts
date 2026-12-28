// A line that the page round this one tells of (./framed.ts): tracks through the country, each a place every few metres with its height, where they are carried over a
// bridge or through a tunnel, masts with lamps beside them and barriers across the road. This page knows nothing else of what it is. Everything on it is found by a track
// and metres along it. The builders lay the ground under it and keep it clear (./make.ts, ./builder.ts), every square from the same numbers, so that the ground agrees on both sides of a
// line between squares; the page draws it (./trackway.ts) and what runs on it (./bodies.ts). The map's own rails are left out where the told ones lie.
import { national } from "../../packages/ground/frame.ts"; import { HALO, SIDE, type DeckFact, type Facts, type RoadFact } from "./facts.ts"; import { S } from "./region.ts"; import { WIDE } from "./ways.ts"; import { deckAt, deepOf, type Rise } from "./street.ts";

export type Colour = "red" | "yellow" | "green"; const COLOURS: readonly string[] = ["red", "yellow", "green"];
/** `faces`: which way somebody goes who reads it, 1 with rising metres. */
export interface Mast { id: string; track: string; m: number; faces: 1 | -1; /** Its lamps from the top down, each board by itself. */ boards: Colour[][] }
/** A three-cornered board, its corner up or down: large figures and a small one after them; without any it only marks a place. */
export interface Sign { track: string; m: number; faces: 1 | -1; points: "up" | "down"; says?: string; small?: string }
export interface Gate { id: string; track: string; m: number; /** s it takes to shut. */ shutsS: number }
export type Span = [track: string, from: number, to: number, kind: "bridge" | "tunnel"];
/** As it is told, and given on to the builders. `at`: longitude, latitude, metres above the sea in turn, evenly from the track's one end to its other. */
/** A raised floor beside a track: its border, longitude and latitude in turn; how high over where the wheels run, and how far from the middle of a track its edge is, m. */
export interface Floor { id: string; up: number; aside: number; at: number[] }
export interface CourseWord { tracks: Record<string, { long: number; at: number[] }>; spans: Span[]; masts: Mast[]; gates: Gate[]; floors?: Floor[]; signs?: Sign[]; /** Where a wheel is heard to run over a gap in the rails, track and metres. */ gaps?: [track: string, m: number][] }
/** A track on the national grid: east, north, height in turn. */
export interface Track { id: string; long: number; count: number; step: number; at: Float64Array }
/** A place of it: where, how high, which way it goes there (a unit vector, east and north) and its climb. */
export interface Spot { e: number; n: number; h: number; de: number; dn: number; climb: number }

/** m: from the middle of the track, the ground that is its own; the sleepers' top is the height told, and the ground lies so far under it. */
export const BED = 3.4, UNDER = .12;
/** m over the height told (the sleepers' top): where a wheel runs. */ export const RAIL = .17;
/** m from the middle of a track within which no house stands: what of one is drawn nearer is cut off, for the map draws houses and rails each a little off. */ export const ROOM = 2.6;
/** m² of a house that must be left then; a smaller rest is no house. */ const REST = 12;
/** m: a floor's border this near to a track is the edge that people board from, and is laid along the track; m between its places; m of its top over the ground under it. */ const EDGE = 3.6, FINE = 5, SLAB = .1;
/** m free over the rails under any bridge, and how steep a deck may rise for it. */ export const HEAD = 5; const STEEP = .07;
/** m: no tree stands nearer to the middle of a track, so that nothing hides the lamps beside it. */ export const CLEAR = 6.5;
/** m: a rail of the map's this near to a told one is the same rail. */ const SAME = 2.2;
/** m: a road that crosses comes up or down to the track over so far. */ const EASE = 16;

/** Way ids beyond any of the map's, for a told line's tunnels. */ const TUBE = 9e14;
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v), name = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 80, list = (v: unknown, most: number): v is unknown[] => Array.isArray(v) && v.length <= most;
/** What a message says of a line, or nothing if it is not in this form. */
export function courseIn(data: unknown): CourseWord | undefined {
  const d = data as Partial<Record<string, unknown>> | null; if (!d || typeof d !== "object" || d.type !== "line" || !d.tracks || typeof d.tracks !== "object") return undefined;
  const all = Object.entries(d.tracks as object) as [string, { long?: unknown; at?: unknown }][]; if (!all.length || all.length > 500 || all.some(([id, t]) => !name(id) || !t || !num(t.long) || t.long <= 0 || !list(t.at, 300_000) || t.at.length < 6 || t.at.length % 3 || !t.at.every(num))) return undefined;
  const has = (id: unknown) => typeof id === "string" && Object.hasOwn(d.tracks as object, id); if (!list(d.spans, 5000) || !list(d.masts, 5000) || !list(d.gates, 5000)) return undefined;
  if (!d.spans.every((s) => list(s, 4) && has(s[0]) && num(s[1]) && num(s[2]) && (s[3] === "bridge" || s[3] === "tunnel"))) return undefined;
  if (!(d.masts as Partial<Mast>[]).every((m) => m && name(m.id) && has(m.track) && num(m.m) && (m.faces === 1 || m.faces === -1) && list(m.boards, 4) && m.boards.every((b) => list(b, 6) && b.every((c) => COLOURS.includes(c as string))))) return undefined;
  if (!(d.gates as Partial<Gate>[]).every((g) => g && name(g.id) && has(g.track) && num(g.m) && num(g.shutsS))) return undefined;
  if (d.floors !== undefined && !(list(d.floors, 5000) && (d.floors as Partial<Floor>[]).every((f) => f && name(f.id) && num(f.up) && num(f.aside) && list(f.at, 20_000) && f.at.length >= 6 && f.at.length % 2 === 0 && f.at.every(num)))) return undefined;
  const figures = (v: unknown, most: number) => v === undefined || typeof v === "string" && /^\d+$/.test(v) && v.length <= most;
  if (d.signs !== undefined && !(list(d.signs, 5000) && (d.signs as Partial<Sign>[]).every((s) => s && has(s.track) && num(s.m) && (s.faces === 1 || s.faces === -1) && (s.points === "up" || s.points === "down") && figures(s.says, 2) && figures(s.small, 1)))) return undefined;
  if (d.gaps !== undefined && !(list(d.gaps, 20_000) && d.gaps.every((g) => list(g, 2) && has(g[0]) && num(g[1])))) return undefined;
  return { tracks: Object.fromEntries(all.map(([id, t]) => [id, { long: t.long as number, at: t.at as number[] }])), spans: d.spans as Span[], masts: d.masts as Mast[], gates: d.gates as Gate[], ...(d.floors === undefined ? {} : { floors: d.floors as Floor[] }), ...(d.signs === undefined ? {} : { signs: d.signs as Sign[] }), ...(d.gaps === undefined ? {} : { gaps: d.gaps as [string, number][] }) };
}
const CELL = 50, WIDTH = 100_000, WEST = 50_000, cell = (i: number, j: number) => j * WIDTH + i + WEST;   // the national grid begins west of nought
interface Near { track: Track; m: number; off: number; h: number }
/** A floor as it is laid: its border against the clock (east, north and the height of its top at each place), whether people board there, and how far it reaches. */
export interface Laid { id: string; ring: [e: number, n: number, h: number][]; edge: boolean[]; box: [w: number, s: number, e: number, n: number] }
type Place = [number, number];
export const inside = (e: number, n: number, ring: readonly (readonly number[])[]) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i]!, b = ring[j]!; if ((a[1]! > n) !== (b[1]! > n) && e < (b[0]! - a[0]!) * (n - a[1]!) / (b[1]! - a[1]!) + a[0]!) c = !c; } return c; };
const surface = (ring: readonly (readonly number[])[]) => { let s = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += ring[j]![0]! * ring[i]![1]! - ring[i]![0]! * ring[j]![1]!; return s / 2; };
/** What of a ring lies on the side of a line that `keep` counts up on, 0 on the line itself. */
const cutOff = (ring: Place[], keep: (p: Place) => number): Place[] => ring.flatMap((b, k) => { const a = ring[(k + ring.length - 1) % ring.length]!, u = keep(a), v = keep(b), on = (): Place => [a[0] + (b[0] - a[0]) * u / (u - v), a[1] + (b[1] - a[1]) * u / (u - v)]; return v >= 0 ? u < 0 ? [on(), b] : [b] : u >= 0 ? [on()] : []; });

/** A part of a line that came or went: the names of its tracks, and what stands on them. */
export interface Stretch { tracks: string[]; masts: Mast[]; gates: Gate[]; signs: Sign[]; floors: Laid[] }
/** m: a floor belongs to a track that passes one of its corners no farther off. */ const BESIDE_FLOOR = 15;
export class Course {
  readonly tracks = new Map<string, Track>(); /** Of every cell of the grid, which pieces of which track reach into it. */ private readonly cells = new Map<number, [Track, number][]>();
  readonly floors: Laid[] = [];
  /** The line as it is now: what was told first, and every stretch taken since. Its lists are this course's own, so the word it was made of stays as it was told. */ readonly word: CourseWord;
  constructor(told: CourseWord) { const { tracks, spans, masts, gates, floors, signs, gaps } = told; this.word = { tracks: { ...tracks }, spans: [...spans], masts: [...masts], gates: [...gates], ...(floors ? { floors: [...floors] } : {}), ...(signs ? { signs: [...signs] } : {}), ...(gaps ? { gaps: [...gaps] } : {}) }; this.joins(Object.keys(tracks), gaps ?? [], floors ?? []); }
  /** Tracks of the word, the gaps in them and floors beside them become part of the line. */
  private joins(ids: readonly string[], gaps: NonNullable<CourseWord["gaps"]>, floors: readonly Floor[]): Laid[] {
    const made: Track[] = [];
    for (const id of ids) { const { long, at } = this.word.tracks[id]!, count = at.length / 3, a = new Float64Array(at.length); for (let k = 0; k < count; k++) { const [e, n] = national(at[k * 3]!, at[k * 3 + 1]!); a[k * 3] = e; a[k * 3 + 1] = n; a[k * 3 + 2] = at[k * 3 + 2]!; } const t = { id, long, count, step: long / (count - 1), at: a }; this.tracks.set(id, t); made.push(t); }
    for (const t of made) for (let k = 1; k < t.count; k++) { const q = k * 3, a = t.at; for (let i = Math.floor(Math.min(a[q - 3]!, a[q]!) / CELL); i <= Math.floor(Math.max(a[q - 3]!, a[q]!) / CELL); i++) for (let j = Math.floor(Math.min(a[q - 2]!, a[q + 1]!) / CELL); j <= Math.floor(Math.max(a[q - 2]!, a[q + 1]!) / CELL); j++) { const key = cell(i, j), had = this.cells.get(key); if (had) had.push([t, k]); else this.cells.set(key, [[t, k]]); } }
    for (const [id, m] of gaps) { const had = this.cracks.get(id); if (had) had.push(m); else this.cracks.set(id, [m]); }
    const laid = floors.flatMap((f) => this.laid(f) ?? []); this.floors.push(...laid); return laid;
  }
  /** One more stretch of the same line, as it is told a stretch at a time. What is there already stays as it is; what is new is given back, for whoever draws it. */
  take(more: CourseWord): Stretch {
    const w = this.word, tracks = Object.keys(more.tracks).filter((id) => !this.tracks.has(id)), is = new Set(tracks);
    const masts = more.masts.filter((m) => !w.masts.some((o) => o.id === m.id)), gates = more.gates.filter((g) => !w.gates.some((o) => o.id === g.id)), signs = (more.signs ?? []).filter((x) => is.has(x.track)), gaps = (more.gaps ?? []).filter(([id]) => is.has(id)), told = (more.floors ?? []).filter((f) => !(w.floors ?? []).some((o) => o.id === f.id));
    for (const id of tracks) w.tracks[id] = more.tracks[id]!; w.spans.push(...more.spans.filter((x) => is.has(x[0]))); w.masts.push(...masts); w.gates.push(...gates); (w.signs ??= []).push(...signs); (w.gaps ??= []).push(...gaps); (w.floors ??= []).push(...told);
    return { tracks, masts, gates, signs, floors: this.joins(tracks, gaps, told) };
  }
  /** Tracks that lie far behind are told of no longer: they go, with all that stands on them, and a floor with the last track beside it. What went is given back. */
  drop(ids: readonly string[]): Stretch {
    const w = this.word, tracks = ids.filter((id) => this.tracks.has(id)), is = new Set(tracks), cut = <T>(all: T[] | undefined, gone: (x: T) => boolean): T[] => { const out: T[] = []; if (all) for (let k = all.length - 1; k >= 0; k--) if (gone(all[k]!)) out.unshift(...all.splice(k, 1)); return out; };
    for (const id of tracks) { this.tracks.delete(id); this.cracks.delete(id); delete w.tracks[id]; }
    for (const [key, all] of this.cells) { const left = all.filter(([t]) => !is.has(t.id)); if (left.length === all.length) continue; if (left.length) this.cells.set(key, left); else this.cells.delete(key); }
    cut(w.spans, (x) => is.has(x[0])); cut(w.gaps, ([id]) => is.has(id)); const masts = cut(w.masts, (x) => is.has(x.track)), gates = cut(w.gates, (x) => is.has(x.track)), signs = cut(w.signs, (x) => is.has(x.track));
    const floors = cut(this.floors, ({ ring }) => !ring.some(([e, n]) => this.near(e, n, BESIDE_FLOOR))), gone = new Set(floors.map(({ id }) => id)); cut(w.floors, ({ id }) => gone.has(id));
    return { tracks, masts, gates, signs, floors };
  }
  /** Where `m` metres along a track is; on past an end it goes straight. The way it goes turns evenly from one place to the next, so nothing that runs on it jerks. */
  spot(id: string, m: number): Spot {
    const t = this.tracks.get(id)!, a = t.at, u = m / t.step, k = Math.max(0, Math.min(t.count - 2, Math.floor(u))), f = u - k, q = k * 3, way = (i: number): [number, number, number] => { const p = Math.max(0, i - 1) * 3, r = Math.min(t.count - 1, i + 1) * 3, x = a[r]! - a[p]!, y = a[r + 1]! - a[p + 1]!, l = Math.hypot(x, y); return [x / l, y / l, (a[r + 2]! - a[p + 2]!) / l]; };
    const [x0, y0, c0] = way(k), [x1, y1, c1] = way(k + 1), g = Math.max(0, Math.min(1, f)), x = x0 + (x1 - x0) * g, y = y0 + (y1 - y0) * g, l = Math.hypot(x, y), at = (o: number) => a[q + o]! + (a[q + 3 + o]! - a[q + o]!) * f; return { e: at(0), n: at(1), h: at(2), de: x / l, dn: y / l, climb: c0 + (c1 - c0) * g };
  }
  /** What a track is carried by at a place: a bridge, a tunnel, or the ground. */
  carried(id: string, m: number): Span | undefined { return this.word.spans.find((s) => s[0] === id && m >= s[1] && m <= s[2]); }
  /** The gaps in a track's rails, m along it. */ gaps(id: string): readonly number[] { return this.cracks.get(id) ?? []; } private readonly cracks = new Map<string, number[]>();
  /** The track nearest to a place of the national grid, at most `most` (under CELL) metres off. */
  near(e: number, n: number, most: number): Near | undefined {
    let best: Near | undefined; for (let i = Math.floor((e - most) / CELL); i <= Math.floor((e + most) / CELL); i++) for (let j = Math.floor((n - most) / CELL); j <= Math.floor((n + most) / CELL); j++) for (const [t, k] of this.cells.get(cell(i, j)) ?? []) {
      const q = k * 3, a = t.at, x = a[q - 3]!, y = a[q - 2]!, dx = a[q]! - x, dy = a[q + 1]! - y, u = Math.max(0, Math.min(1, ((e - x) * dx + (n - y) * dy) / (dx * dx + dy * dy))), off = Math.hypot(e - x - dx * u, n - y - dy * u);
      if (off <= most && (!best || off < best.off || off === best.off && (t.id < best.track.id || t.id === best.track.id && (k - 1 + u) * t.step < best.m))) best = { track: t, m: (k - 1 + u) * t.step, off, h: a[q - 1]! + (a[q + 2]! - a[q - 1]!) * u };
    } return best;
  }
  /** Lays a floor's border: brought to the edge of the track it lies at, each place as high as the track beside it. None where that track is in a tunnel, or no track is near. */
  private laid(f: Floor): Laid | undefined {
    const pts: Place[] = []; for (let k = 0; k < f.at.length; k += 2) pts.push(national(f.at[k]!, f.at[k + 1]!) as Place); if (Math.hypot(pts[0]![0] - pts.at(-1)![0], pts[0]![1] - pts.at(-1)![1]) < .01) pts.pop(); if (surface(pts) < 0) pts.reverse();
    const fine = pts.flatMap((a, k): Place[] => { const b = pts[(k + 1) % pts.length]!, parts = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / FINE)); return Array.from({ length: parts }, (_, q) => [a[0] + (b[0] - a[0]) * q / parts, a[1] + (b[1] - a[1]) * q / parts]); });
    const by = fine.map(([e, n]) => { const q = this.near(e, n, CELL - 1); if (!q) return undefined; const s = this.spot(q.track.id, q.m); return { q, s, right: (e - s.e) * s.dn - (n - s.n) * s.de }; }), known = by.filter((b) => !!b); if (known.length < 2 || known.some(({ q }) => this.carried(q.track.id, q.m)?.[3] === "tunnel")) return undefined;
    // the side of the track it lies on: a place drawn over the track belongs there too
    const side = known.reduce((sum, b) => sum + b.right, 0) < 0 ? -1 : 1, ring: Laid["ring"] = [], edge: boolean[] = []; let h = known[0]!.q.h;
    fine.forEach(([e, n], k) => { const b = by[k]; if (b) h = b.q.h; const at = !!b && b.right * side < EDGE && b.q.off < EDGE, p: Place = at ? [b.s.e + b.s.dn * f.aside * side, b.s.n - b.s.de * f.aside * side] : [e, n], was = ring.at(-1); if (was && Math.hypot(was[0] - p[0], was[1] - p[1]) < .05) return; ring.push([...p, h + RAIL + f.up]); edge.push(at); });
    if (surface(ring) < REST) return undefined; return { id: f.id, ring, edge, box: [Math.min(...ring.map((p) => p[0])), Math.min(...ring.map((p) => p[1])), Math.max(...ring.map((p) => p[0])), Math.max(...ring.map((p) => p[1]))] };
  }
  /** The floor that lies there, or at most `more` metres away from there. */
  floor(e: number, n: number, more = 0): Laid | undefined { return this.floors.find(({ ring, box: [w, s, x, y] }) => e >= w - more && e <= x + more && n >= s - more && n <= y + more && (inside(e, n, ring) || more > 0 && ring.some((a, k) => { const b = ring[(k + 1) % ring.length]!, dx = b[0] - a[0], dy = b[1] - a[1], u = Math.max(0, Math.min(1, ((e - a[0]) * dx + (n - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a[0] + dx * u - e, a[1] + dy * u - n) <= more; }))); }
  /** A house's outline without what stands in the way of a track, or nothing if too little is left; the same one if none does. The rails stay where they are told: the house is cut straight along them, on the side where more of it stands. */
  clear(ring: Place[]): Place[] | undefined {
    let left = ring; for (let round = 0; round < 12; round++) {
      const xs = left.map((p) => p[0]), ys = left.map((p) => p[1]), w = Math.min(...xs) - ROOM, s = Math.min(...ys) - ROOM, x = Math.max(...xs) + ROOM, y = Math.max(...ys) + ROOM; let worst: { by: number; at: Spot } | undefined; const seen = new Set<string>();
      for (let i = Math.floor(w / CELL); i <= Math.floor(x / CELL); i++) for (let j = Math.floor(s / CELL); j <= Math.floor(y / CELL); j++) for (const [t, k] of this.cells.get(cell(i, j)) ?? []) { const name = t.id + "/" + k; if (seen.has(name)) continue; seen.add(name);
        for (let q = 0; q < 5; q++) { const m = (k - 1 + q / 5) * t.step, at = this.spot(t.id, m); if (at.e < w || at.e > x || at.n < s || at.n > y || this.carried(t.id, m)?.[3] === "tunnel") continue;
          let off = Infinity; for (let k = 0; k < left.length; k++) { const a = left[k]!, b = left[(k + 1) % left.length]!, dx = b[0] - a[0], dy = b[1] - a[1], u = Math.max(0, Math.min(1, ((at.e - a[0]) * dx + (at.n - a[1]) * dy) / (dx * dx + dy * dy || 1))); off = Math.min(off, Math.hypot(a[0] + dx * u - at.e, a[1] + dy * u - at.n)); }
          const by = inside(at.e, at.n, left) ? ROOM + off : ROOM - off; if (by > .02 && (!worst || by > worst.by)) worst = { by, at }; } }
      if (!worst) return left; const { at } = worst, right = (p: Place) => (p[0] - at.e) * at.dn - (p[1] - at.n) * at.de, a = cutOff(left, (p) => right(p) - ROOM), b = cutOff(left, (p) => -right(p) - ROOM), A = Math.abs(surface(a)), B = Math.abs(surface(b)); left = (A >= B ? a : b).filter((p, k, all) => { const was = all[(k + all.length - 1) % all.length]!; return Math.hypot(p[0] - was[0], p[1] - was[1]) > .02; }); if (left.length < 3 || Math.max(A, B) < REST) return undefined;
    } return undefined;
  }
  /** What makes a deck (its line on the national grid) leave HEAD metres free over the tracks it crosses in the open: it rises between its ends as far as that is not steep, and for what is still missing its ends stand higher; what leads on is brought up to them as to any bridge. Nothing where there is room. */
  over(d: { y0: number; y1: number; kind: string }, line: readonly (readonly number[])[]): { y0: number; y1: number; rise?: Rise } | undefined {
    let long = 0; for (let k = 1; k < line.length; k++) long += Math.hypot(line[k]![0]! - line[k - 1]![0]!, line[k]![1]! - line[k - 1]![1]!); let run = 0, most: { at: number; by: number } | undefined;
    for (let k = 1; k < line.length; k++) { const a = line[k - 1]!, b = line[k]!, dx = b[0]! - a[0]!, dy = b[1]! - a[1]!, l = Math.hypot(dx, dy), parts = Math.max(1, Math.ceil(l / .5));
      for (let q = 0; q < parts; q++) { const u = (q + .5) / parts, at = this.near(a[0]! + dx * u, a[1]! + dy * u, .6); if (!at || this.carried(at.track.id, at.m)) continue; const s = this.spot(at.track.id, at.m); if (Math.abs(dx * s.dn - dy * s.de) < .26 * l) continue; /* it runs along, not across */ const by = at.h + RAIL + HEAD + deepOf(long) - deckAt(d, run + l * u, long); if (by > .05 && by > (most?.by ?? 0)) most = { at: run + l * u, by }; }
      run += l; }
    if (!most) return undefined; const by = Math.min(most.by, STEEP / 1.5 * Math.min(most.at, long - most.at)), ends = most.by - by; return { y0: d.y0 + ends, y1: d.y1 + ends, rise: { at: most.at, by } };
  }
  /** Whether nothing may grow there. */
  bare(e: number, n: number) { if (this.floor(e, n, 1.5)) return true; const q = this.near(e, n, CLEAR); return !!q && this.carried(q.track.id, q.m)?.[3] !== "tunnel"; }
  /** What the map knows of a square, without the rails that are told: a way of the map's may run on where none is, and stays there. */
  without(f: Facts): Facts {
    const E = f.i * SIDE, N = f.j * SIDE, same = (l: ArrayLike<number>, k: number) => { const e = (l[k * 2 - 2]! + l[k * 2]!) / 200 + E, n = (l[k * 2 - 1]! + l[k * 2 + 1]!) / 200 + N; return !!this.near(e, n, SAME); };
    /** The runs of a line's pieces that are not told, each with the metres before it; a long piece is looked at every 20 m. */
    const rest = (line: ArrayLike<number>) => { const fine: number[] = [line[0]!, line[1]!]; for (let k = 1; k < line.length / 2; k++) { const a = [line[k * 2 - 2]!, line[k * 2 - 1]!] as const, b = [line[k * 2]!, line[k * 2 + 1]!] as const, parts = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2000)); for (let q = 1; q <= parts; q++) fine.push(Math.round(a[0] + (b[0] - a[0]) * q / parts), Math.round(a[1] + (b[1] - a[1]) * q / parts)); }
      const out: { line: number[]; run: number }[] = []; let last: number[] | undefined, run = 0; for (let k = 1; k < fine.length / 2; k++) { const long = Math.hypot(fine[k * 2]! - fine[k * 2 - 2]!, fine[k * 2 + 1]! - fine[k * 2 - 1]!); if (same(fine, k)) last = undefined; else { if (!last) out.push({ line: last = [fine[k * 2 - 2]!, fine[k * 2 - 1]!], run }); last.push(fine[k * 2]!, fine[k * 2 + 1]!); } run += long; } return out; };
    const told = (l: ArrayLike<number>) => { for (let k = 1; k < l.length / 2; k++) if (same(l, k)) return true; return false; };
    /** A tunnel of a told track as the map tells a road's: its line in whole centimetres with the floor under every point, open at both ends. */
    const tubes = this.word.spans.flatMap(([id, from, to, kind], k): RoadFact[] => { if (kind !== "tunnel") return []; const line: number[] = [], heights: number[] = [], n = Math.max(1, Math.ceil((to - from) / 5)); let here = false; for (let q = 0; q <= n; q++) { const s = this.spot(id, from + (to - from) * q / n), x = s.e - E, y = s.n - N; line.push(Math.round(x * 100), Math.round(y * 100)); heights.push(Math.round((s.h - UNDER) * 100)); if (x > -HALO - 60 && x < SIDE + HALO + 60 && y > -HALO - 60 && y < SIDE + HALO + 60) here = true; }
      return here ? [{ id: TUBE + k, kind: "rail", from: 0, long: Math.round((to - from) * 100), surface: "", service: "", width: 0, lanes: 0, speed: 0, oneway: 0, layer: -1, bridge: false, tunnel: true, lit: false, round: false, closed: false, line, heights, mouths: 3 }] : []; });
    const houses = f.houses.flatMap((h) => { const ring: Place[] = []; for (let k = 0; k < h.ring.length; k += 2) ring.push([h.ring[k]! / 100 + E, h.ring[k + 1]! / 100 + N]); const left = this.clear(ring); return left === ring ? [h] : left ? [{ ...h, ring: left.flatMap(([e, n]) => [Math.round((e - E) * 100), Math.round((n - N) * 100)]) }] : []; });
    return { ...f, houses, roads: [...f.roads.flatMap((r): RoadFact[] => r.kind !== "rail" || !told(r.line) ? [r] : r.tunnel ? [] : rest(r.line).map(({ line, run }) => ({ ...r, line, from: r.from + Math.round(run) }))), ...tubes], decks: f.decks.filter((d: DeckFact) => d.kind !== "rail" || !told(d.line)) };
  }
  /** Lays the ground of a square under the tracks (rows from the north, a cell a metre; `own`, `high`: the roads' own ground and its heights, ./beds.ts, which this goes over), and brings the roads that cross
   *  up or down to them. Every cell from its own place on the national grid, so two squares that share it say the same. Not where a bridge or a tunnel carries the track. */
  lay(f: Facts, own: Uint8Array, high: Float32Array) {
    const W = f.i * SIDE - HALO, T = (f.j + 1) * SIDE + HALO, mid = (c: number): [number, number] => [W + (c % S) + .5, T - Math.floor(c / S) - .5], under = new Uint8Array(S * S), seen = new Set<number>();
    for (const [key, all] of this.cells) { const i = key % WIDTH - WEST, j = Math.floor(key / WIDTH); if ((i + 1) * CELL < W - 5 || i * CELL > W + S + 5 || (j + 1) * CELL < T - S - 5 || j * CELL > T + 5) continue;
      for (const [t, k] of all) { const q = k * 3, a = t.at, parts = Math.ceil(t.step / 2); for (let p = 0; p <= parts; p++) { const e = a[q - 3]! + (a[q]! - a[q - 3]!) * p / parts, n = a[q - 2]! + (a[q + 1]! - a[q - 2]!) * p / parts, r = BED + 1.5; for (let y = Math.max(0, Math.floor(T - n - r)); y <= Math.min(S - 1, Math.floor(T - n + r)); y++) for (let x = Math.max(0, Math.floor(e - W - r)); x <= Math.min(S - 1, Math.floor(e - W + r)); x++) seen.add(y * S + x); } } }
    for (const c of seen) { const at = this.near(...mid(c), BED); if (!at || this.carried(at.track.id, at.m)) continue; under[c] = 1; high[c] = at.h - UNDER; }
    const E = f.i * SIDE, N = f.j * SIDE, meets: { e: number; n: number; h: number }[] = [];
    for (const r of f.roads) { if (!WIDE[r.kind] || r.bridge || r.tunnel) continue; for (let k = 1; k < r.line.length / 2; k++) { const ax = r.line[k * 2 - 2]! / 100 + E, ay = r.line[k * 2 - 1]! / 100 + N, dx = r.line[k * 2]! / 100 + E - ax, dy = r.line[k * 2 + 1]! / 100 + N - ay, long = Math.hypot(dx, dy), parts = Math.max(1, Math.ceil(long / 20)); let hit: Near | undefined;
      for (let p = 0; p <= parts; p++) { const q = this.near(ax + dx * p / parts, ay + dy * p / parts, 14); if (q && (!hit || q.off < hit.off)) hit = q; } if (!hit) continue;
      const s = this.spot(hit.track.id, hit.m), side = (x: number, y: number) => (x - s.e) * s.dn - (y - s.n) * s.de, u = side(ax, ay), v = side(ax + dx, ay + dy); if (u * v > 0 || u === v || this.carried(hit.track.id, hit.m)) continue; const w = u / (u - v); meets.push({ e: ax + dx * w, n: ay + dy * w, h: hit.h }); } }
    for (const m of meets) for (let y = Math.max(0, Math.floor(T - m.n - EASE)); y <= Math.min(S - 1, Math.floor(T - m.n + EASE)); y++) for (let x = Math.max(0, Math.floor(m.e - W - EASE)); x <= Math.min(S - 1, Math.floor(m.e - W + EASE)); x++) {
      const c = y * S + x; if (!own[c] || under[c]) continue; const d = Math.hypot(W + x + .5 - m.e, T - y - .5 - m.n); if (d >= EASE) continue; const at = this.near(W + x + .5, T - y - .5, EASE), t = 1 - Math.max(0, (at?.off ?? EASE) - BED) / (EASE - BED), w = Math.max(0, Math.min(1, t * 1.2)) * Math.min(1, (EASE - d) / 4), g = w * w * (3 - 2 * w); high[c] = high[c]! + ((at?.h ?? m.h) + .04 - high[c]!) * g; }
    // a floor beside the track has the ground close under it, but for the track's own
    for (const { ring, box: [w, s, x, y] } of this.floors) for (let r = Math.max(0, Math.floor(T - y)); r <= Math.min(S - 1, Math.floor(T - s)); r++) for (let i = Math.max(0, Math.floor(w - W)); i <= Math.min(S - 1, Math.floor(x - W)); i++) {
      const c = r * S + i, [e, n] = mid(c); if (under[c] || !inside(e, n, ring)) continue; let best = Infinity, h = 0; for (const p of ring) { const d = Math.hypot(p[0] - e, p[1] - n); if (d < best) { best = d; h = p[2]; } } own[c] = 1; high[c] = h - SLAB; }
    for (let c = 0; c < S * S; c++) if (under[c]) own[c] = 1;
  }
}
