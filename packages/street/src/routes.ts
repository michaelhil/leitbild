// The quickest way between two places, as a unit's driver chooses it: over the pieces cars drive (lane, curve, lane), at the speeds
// they drive them, service roads priced three times slower (so a way uses them only to begin or end), a few seconds for every turn and a
// little more for a left one, and turning round (at a dead end, or on the spot on a two-way road) only as a last resort, priced at two
// minutes. The prices steer the choice only: the time a way is said to take is its driving time. Closed roads are never used, except the
// one it starts on (to drive off it). A point off the roads is reached on the nearest open road, however far that is. Nothing here knows
// a town.
import { type XY } from "./geo.ts";
import { onPiece, type Lanes, type Piece } from "./lanes.ts";
import type { Roads } from "./roads.ts";

const TURN_S = 3, LEFT_S = 2, MINOR = 3, BACK_S = 120, CELL = 25;
/** s: a turn round on the spot (a three-point turn), standing. */
export const TURN_TIME = 9;

/** A place on a lane: the piece, metres along it, and how far the point asked about lies from it. */
export interface Spot { piece: number; m: number; d: number }
/** A way: its pieces in order, where on the first it begins and on the last it ends, its length, its driving time, and whether it
 *  begins with a turn round on the spot (then its first piece is the other lane of the road the unit stands on). */
export interface Route { pieces: number[]; m0: number; m1: number; length: number; seconds: number; turn: boolean }
export interface RouteAsk {
  from: { piece: number; m: number };
  to: XY | { piece: number; m: number };
  /** Roads nobody may use (`Edge.piece`, both ways). */ closed?: ReadonlySet<number>;
  /** Driving time at blue-light speeds. */ blue?: boolean;
  /** It stands: it may begin by turning round on the spot, where the road is two-way. */ turn?: boolean;
}
export interface Router {
  /** The open lanes nearest a point within `within` m, nearest first; with a heading, only those going within 90° of it. */
  near(p: XY, within?: number, h?: number, closed?: ReadonlySet<number>): Spot[];
  route(ask: RouteAsk): Route | undefined;
  /** Driving time between two places on one piece. */
  seconds(piece: number, m0: number, m1: number, blue?: boolean): number;
  /** Whether a piece leads onto a closed road (other than `here`, the road one is on: closed or not, it may drive off it). */
  shut(piece: number, closed: ReadonlySet<number>, here?: number): boolean;
  /** The road (`Edge.piece`) a piece is on, or leads onto. */
  road(piece: number): number;
  /** The pieces that came since it was made or last grew taken in. */
  grow(): void;
}

export function routerOf(R: Roads, L: Lanes): Router {
  const P = L.pieces, cells = new Map<number, number[]>(), key = (i: number, j: number) => (i + 2 ** 21) * 2 ** 22 + (j + 2 ** 21);
  const road = (id: number) => { const p = P[id]!; return R.edges[p.kind === "lane" ? p.edge : p.to]!.piece; };
  const shut = (id: number, closed: ReadonlySet<number>, here = -1) => closed.size > 0 && closed.has(road(id)) && road(id) !== here;
  const secondsOn = (p: Piece, m0: number, m1: number, blue = false) => {
    const v = blue ? p.vb : p.v, a = Math.max(0, Math.round(m0 / p.step)), b = Math.min(v.length - 1, Math.round(m1 / p.step)); let t = 0;
    for (let k = a; k < b; k++) t += p.step / Math.max(1, v[k]!);
    return t;
  };
  const back = (p: Piece) => p.kind === "turn" && R.edges[p.edge]!.rev === p.to, whole: number[] = [], price: number[] = [];
  const grow = () => {
    for (let i = whole.length; i < P.length; i++) {
      const p = P[i]!; whole.push(secondsOn(p, 0, p.len));
      price.push(p.kind === "lane" ? whole[i]! * (R.edges[p.edge]!.minor ? MINOR : 1) : whole[i]! + (back(p) ? BACK_S : Math.abs(p.bend) > 0.5 ? TURN_S + (p.bend > 0 ? LEFT_S : 0) : 0));
      if (p.kind === "lane") for (let k = 0; k < p.pts.length; k += 2) { const c = key(Math.floor(p.pts[k]! / CELL), Math.floor(p.pts[k + 1]! / CELL)), l = cells.get(c); if (!l) cells.set(c, [p.id]); else if (l.at(-1) !== p.id) l.push(p.id); }
    }
  };
  grow();
  const part = (id: number, m0: number, m1: number) => price[id]! * Math.max(0, m1 - m0) / Math.max(1e-6, P[id]!.len);

  const near = (p: XY, within = 60, h?: number, closed: ReadonlySet<number> = new Set()): Spot[] => {
    const r = Math.ceil(within / CELL), ci = Math.floor(p[0] / CELL), cj = Math.floor(p[1] / CELL), seen = new Set<number>(), out: Spot[] = [];
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (const id of cells.get(key(ci + i, cj + j)) ?? []) {
      if (seen.has(id) || shut(id, closed)) continue; seen.add(id);
      const q = P[id]!, n = q.pts.length / 2; let best = Infinity, m = 0;
      for (let k = 0; k < n - 1; k++) {
        const ax = q.pts[k * 2]!, ay = q.pts[k * 2 + 1]!, ux = q.pts[k * 2 + 2]! - ax, uy = q.pts[k * 2 + 3]! - ay, l2 = ux * ux + uy * uy || 1e-9;
        const t = Math.max(0, Math.min(1, ((p[0] - ax) * ux + (p[1] - ay) * uy) / l2)), d = (p[0] - ax - ux * t) ** 2 + (p[1] - ay - uy * t) ** 2;
        if (d < best) { best = d; m = (k + t) * q.step; }
      }
      const d = Math.sqrt(best); if (d > within) continue;
      if (h !== undefined) { const hh = onPiece(q, m).h; if (Math.cos(hh - h) < 0) continue; }
      out.push({ piece: id, m, d });
    }
    return out.sort((a, b) => a.d - b.d || a.piece - b.piece);
  };

  const route = (ask: RouteAsk): Route | undefined => {
    const closed = ask.closed ?? new Set<number>(), here = road(ask.from.piece), off = (id: number) => shut(id, closed, here);
    // a point is reached on the nearest road (either way along it)
    const ends = "piece" in ask.to ? [{ ...ask.to, d: 0 }] : (() => { for (const w of [120, 500, 2000, 10000]) { const f = near(ask.to as XY, w, undefined, closed); if (f.length) return f.filter((x) => road(x.piece) === road(f[0]!.piece)).slice(0, 4); } return []; })();
    if (!ends.length) return undefined;
    const endOf = new Map<number, Spot>(); for (const e of ends) if (!endOf.has(e.piece)) endOf.set(e.piece, e);
    const starts: { piece: number; m: number; t: number; turn: boolean }[] = [{ ...ask.from, t: 0, turn: false }], f = P[ask.from.piece]!;
    if (ask.turn && f.kind === "lane" && R.edges[f.edge]!.rev !== undefined) {
      const o = onPiece(f, ask.from.m), other = L.laneOf[R.edges[f.edge]!.rev!]!, s = near([o.x, o.y], 15).find((x) => x.piece === other);
      if (s && !off(other)) starts.push({ piece: other, m: s.m, t: BACK_S + TURN_TIME, turn: true });
    }
    const n = P.length, best = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), heap: [number, number][] = [];
    const push = (t: number, id: number) => { heap.push([t, id]); let i = heap.length - 1; while (i > 0) { const q = (i - 1) >> 1; if (heap[q]![0] <= heap[i]![0]) break; [heap[q], heap[i]] = [heap[i]!, heap[q]!]; i = q; } };
    const pop = () => { const top = heap[0]!, last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l]![0] < heap[m]![0]) m = l; if (r < heap.length && heap[r]![0] < heap[m]![0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i]!, heap[m]!]; i = m; } } return top; };
    const chain = (id: number) => { const out = [id]; for (let k = prev[id]!; k !== -1; k = prev[k]!) out.unshift(k); return out; };
    let found: { t: number; pieces: number[]; start: (typeof starts)[number] } | undefined;
    const startOf = new Map<number, (typeof starts)[number]>();
    for (const s of starts) {
      const e = endOf.get(s.piece);
      if (e && e.m >= s.m) { const t = s.t + part(s.piece, s.m, e.m) + e.d / 5; if (!found || t < found.t) found = { t, pieces: [s.piece], start: s }; }
      const t = s.t + part(s.piece, s.m, P[s.piece]!.len); if (t < best[s.piece]!) { best[s.piece] = t; startOf.set(s.piece, s); push(t, s.piece); }
    }
    while (heap.length) {
      const [t, id] = pop(); if (t > best[id]!) continue; if (found && t >= found.t) break;
      for (const x of P[id]!.next) {
        if (off(x)) continue; const e = endOf.get(x);
        if (e) { const te = t + part(x, 0, e.m) + e.d / 5; if (!found || te < found.t) { const ps = [...chain(id), x]; found = { t: te, pieces: ps, start: startOf.get(ps[0]!)! }; } }
        const q = t + price[x]!; if (q < best[x]!) { best[x] = q; prev[x] = id; push(q, x); }
      }
    }
    if (!found) return undefined;
    const ps = found.pieces, m0 = found.start.m, m1 = endOf.get(ps.at(-1)!)!.m, blue = !!ask.blue;
    let length = 0, seconds = 0;
    ps.forEach((id, i) => { const a = i === 0 ? m0 : 0, b = i === ps.length - 1 ? m1 : P[id]!.len; length += b - a; seconds += secondsOn(P[id]!, a, b, blue); });
    return { pieces: ps, m0, m1, length, seconds: seconds + (found.start.turn ? TURN_TIME : 0), turn: found.start.turn };
  };
  return { near, route, seconds: (id, m0, m1, blue) => secondsOn(P[id]!, m0, m1, blue), shut, road, grow };
}
