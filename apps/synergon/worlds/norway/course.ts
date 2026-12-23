// A line that the page round this one tells of (./framed.ts): tracks through the country, each a place every few metres with its height, where they are carried over a
// bridge or through a tunnel, masts with lamps beside them and barriers across the road. This page knows nothing else of what it is. Everything on it is found by a track
// and metres along it. The builders lay the ground under it and keep it clear (./make.ts, ./builder.ts), every square from the same numbers, so that the ground agrees on both sides of a
// line between squares; the page draws it (./trackway.ts) and what runs on it (./bodies.ts). The map's own rails are left out where the told ones lie.
import { national } from "../../packages/ground/frame.ts"; import { HALO, SIDE, type DeckFact, type Facts, type RoadFact } from "./facts.ts"; import { S } from "./region.ts"; import { WIDE } from "./ways.ts";

export type Colour = "red" | "yellow" | "green"; const COLOURS: readonly string[] = ["red", "yellow", "green"];
/** `faces`: which way somebody goes who reads it, 1 with rising metres. */
export interface Mast { id: string; track: string; m: number; faces: 1 | -1; /** Its lamps from the top down, each board by itself. */ boards: Colour[][] }
export interface Gate { id: string; track: string; m: number; /** s it takes to shut. */ shutsS: number }
export type Span = [track: string, from: number, to: number, kind: "bridge" | "tunnel"];
/** As it is told, and given on to the builders. `at`: longitude, latitude, metres above the sea in turn, evenly from the track's one end to its other. */
export interface CourseWord { tracks: Record<string, { long: number; at: number[] }>; spans: Span[]; masts: Mast[]; gates: Gate[] }
/** A track on the national grid: east, north, height in turn. */
export interface Track { id: string; long: number; count: number; step: number; at: Float64Array }
/** A place of it: where, how high, which way it goes there (a unit vector, east and north) and its climb. */
export interface Spot { e: number; n: number; h: number; de: number; dn: number; climb: number }

/** m: from the middle of the track, the ground that is its own; the sleepers' top is the height told, and the ground lies so far under it. */
export const BED = 3.4, UNDER = .12;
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
  return { tracks: Object.fromEntries(all.map(([id, t]) => [id, { long: t.long as number, at: t.at as number[] }])), spans: d.spans as Span[], masts: d.masts as Mast[], gates: d.gates as Gate[] };
}
const CELL = 50, WIDTH = 100_000, WEST = 50_000, cell = (i: number, j: number) => j * WIDTH + i + WEST;   // the national grid begins west of nought
interface Near { track: Track; m: number; off: number; h: number }

export class Course {
  readonly tracks = new Map<string, Track>(); /** Of every cell of the grid, which pieces of which track reach into it. */ private readonly cells = new Map<number, [Track, number][]>();
  constructor(readonly word: CourseWord) {
    for (const [id, { long, at }] of Object.entries(word.tracks)) { const count = at.length / 3, a = new Float64Array(at.length); for (let k = 0; k < count; k++) { const [e, n] = national(at[k * 3]!, at[k * 3 + 1]!); a[k * 3] = e; a[k * 3 + 1] = n; a[k * 3 + 2] = at[k * 3 + 2]!; } this.tracks.set(id, { id, long, count, step: long / (count - 1), at: a }); }
    for (const t of this.tracks.values()) for (let k = 1; k < t.count; k++) { const q = k * 3, a = t.at; for (let i = Math.floor(Math.min(a[q - 3]!, a[q]!) / CELL); i <= Math.floor(Math.max(a[q - 3]!, a[q]!) / CELL); i++) for (let j = Math.floor(Math.min(a[q - 2]!, a[q + 1]!) / CELL); j <= Math.floor(Math.max(a[q - 2]!, a[q + 1]!) / CELL); j++) { const key = cell(i, j), had = this.cells.get(key); if (had) had.push([t, k]); else this.cells.set(key, [[t, k]]); } }
  }
  /** Where `m` metres along a track is; on past an end it goes straight. The way it goes turns evenly from one place to the next, so nothing that runs on it jerks. */
  spot(id: string, m: number): Spot {
    const t = this.tracks.get(id)!, a = t.at, u = m / t.step, k = Math.max(0, Math.min(t.count - 2, Math.floor(u))), f = u - k, q = k * 3, way = (i: number): [number, number, number] => { const p = Math.max(0, i - 1) * 3, r = Math.min(t.count - 1, i + 1) * 3, x = a[r]! - a[p]!, y = a[r + 1]! - a[p + 1]!, l = Math.hypot(x, y); return [x / l, y / l, (a[r + 2]! - a[p + 2]!) / l]; };
    const [x0, y0, c0] = way(k), [x1, y1, c1] = way(k + 1), g = Math.max(0, Math.min(1, f)), x = x0 + (x1 - x0) * g, y = y0 + (y1 - y0) * g, l = Math.hypot(x, y), at = (o: number) => a[q + o]! + (a[q + 3 + o]! - a[q + o]!) * f; return { e: at(0), n: at(1), h: at(2), de: x / l, dn: y / l, climb: c0 + (c1 - c0) * g };
  }
  /** What a track is carried by at a place: a bridge, a tunnel, or the ground. */
  carried(id: string, m: number): Span | undefined { return this.word.spans.find((s) => s[0] === id && m >= s[1] && m <= s[2]); }
  /** The track nearest to a place of the national grid, at most `most` (under CELL) metres off. */
  near(e: number, n: number, most: number): Near | undefined {
    let best: Near | undefined; for (let i = Math.floor((e - most) / CELL); i <= Math.floor((e + most) / CELL); i++) for (let j = Math.floor((n - most) / CELL); j <= Math.floor((n + most) / CELL); j++) for (const [t, k] of this.cells.get(cell(i, j)) ?? []) {
      const q = k * 3, a = t.at, x = a[q - 3]!, y = a[q - 2]!, dx = a[q]! - x, dy = a[q + 1]! - y, u = Math.max(0, Math.min(1, ((e - x) * dx + (n - y) * dy) / (dx * dx + dy * dy))), off = Math.hypot(e - x - dx * u, n - y - dy * u);
      if (off <= most && (!best || off < best.off || off === best.off && (t.id < best.track.id || t.id === best.track.id && (k - 1 + u) * t.step < best.m))) best = { track: t, m: (k - 1 + u) * t.step, off, h: a[q - 1]! + (a[q + 2]! - a[q - 1]!) * u };
    } return best;
  }
  /** Whether nothing may grow there. */
  bare(e: number, n: number) { const q = this.near(e, n, CLEAR); return !!q && this.carried(q.track.id, q.m)?.[3] !== "tunnel"; }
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
    return { ...f, roads: [...f.roads.flatMap((r): RoadFact[] => r.kind !== "rail" || !told(r.line) ? [r] : r.tunnel ? [] : rest(r.line).map(({ line, run }) => ({ ...r, line, from: r.from + Math.round(run) }))), ...tubes], decks: f.decks.filter((d: DeckFact) => d.kind !== "rail" || !told(d.line)) };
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
    for (let c = 0; c < S * S; c++) if (under[c]) own[c] = 1;
  }
}
