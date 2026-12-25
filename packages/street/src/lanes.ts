// The pieces a car drives: on every road its lane (the right-hand half of a two-way road, the middle of a one-way road), ending a few
// metres short of each junction, and at every junction one smooth curve for each way through it (from a lane's end to the next lane's
// start). A car's path is a list of pieces: lane, curve, lane, curve. Every piece is a line of points every half metre with the speed a
// careful driver takes there and how much it counts where it meets another. Nothing here knows a town.
import { dist, heading, turn, type XY } from "./geo.ts";
import { at, earlier, headIn, headOut, offsetOf, piecesAt, rankOf, wideOf, ways, type Edge, type Roads } from "./roads.ts";

export const STEP = 0.5;
/** m/s² on a dry road: the sideways pull a careful driver accepts in a bend, and how hard they slow for what is ahead. Both scale with
 *  the road's grip (1 dry). */
const SIDEWAYS = 2.5, EASE = 1.5;
/** Blue lights: how far over the limit, and the sideways pull accepted in a bend, m/s² on a dry road. */
export const BLUE = 1.5; const BLUE_SIDEWAYS = 3.5;
/** The rank of a roundabout's ring: whoever is on it goes first. */
const RING = 9;

export interface Piece {
  id: number; kind: "lane" | "turn";
  /** A lane: its road edge. A turn: the edge it comes from and the edge it goes to, at node `node`. */
  edge: number; to: number; node: number;
  /** East, north at even steps of `step` m (about STEP), from the exact start to the exact end. */ pts: Float64Array; len: number; step: number;
  /** The speed wanted at each point, m/s, already eased for the bends after it within this piece; and with blue lights. */ v: Float32Array; vb: Float32Array;
  /** Who goes first where it meets another: higher first; 0 a give-way sign. */ rank: number;
  /** A way from a road with a give-way or stop sign: it gives way to every way from another road, a left turn coming the other way too. */ yields: boolean;
  level: number;
  /** How much it turns from start to end, radians, left positive. */ bend: number;
  /** The pieces that may follow it. */ next: number[];
  /** A lane: where along its edge it begins and ends, m (a curve: 0). */ s0: number; s1: number;
}
/** `laneOf`: an edge's lane, -1 while one of its nodes is not complete. `fills`: how many of the network's parcels are in. */
export interface Lanes { pieces: Piece[]; laneOf: number[]; turnOf: Map<string, number>; grip: number; ease: number; fills: number; done: Set<number>; trims: Map<number, number> }

/** How far short of a node a lane ends: at a junction, room for the curves; at a bend of one road, a rounded corner. */
function trimAt(R: Roads, n: number): number {
  const node = R.nodes[n]!, ends = [...node.out, ...node.in].map((i) => R.edges[i]!);
  if (piecesAt(R, n) >= 3 || ends.some((e) => e.round)) return Math.max(...ends.map((e) => wideOf(e) / 2)) + 1.5;
  if (node.in.length && node.out.length) { const a = R.edges[node.in[0]!]!, b = R.edges[node.out.find((o) => o !== a.rev) ?? node.out[0]!]!; return Math.max(0.5, Math.min(4, Math.abs(turn(headIn(a), headOut(b))) * 5)); }
  return 1;
}
/** How far right of the road's middle the lane lies at s metres along it. */
const rightAt = (e: Edge, s: number) => { if (!e.aside) return offsetOf(e); const i = Math.min(e.aside.length - 2, Math.floor(s)), f = s - i; return offsetOf(e) + e.aside[i]! * (1 - f) + e.aside[i + 1]! * f; };

/** m: how far inside the road's edge a vehicle's side keeps. */
const EDGE_KEEP = 0.2;
/** How far right of its lane a vehicle half this wide may be at s m along a road, so that its side keeps inside the road; never left of
 *  the road's middle (one wider than the road keeps to its middle). */
export const inside = (e: Edge, s: number, half: number) => { const off = rightAt(e, s); return Math.max(-off, wideOf(e) / 2 - EDGE_KEEP - half - off); };

/** Points at even steps of about STEP m along a polyline, its exact first and last point among them, and the step. */
function even(line: XY[]): { pts: XY[]; step: number } {
  const cum = [0]; for (let i = 1; i < line.length; i++) cum.push(cum[i - 1]! + dist(line[i - 1]!, line[i]!));
  const total = cum.at(-1)!, n = Math.max(1, Math.round(total / STEP)), step = total / n, pts: XY[] = [line[0]!]; let i = 1;
  for (let k = 1; k < n; k++) {
    const s = k * step; while (i < line.length - 1 && cum[i]! < s) i++;
    const a = line[i - 1]!, b = line[i]!, l = cum[i]! - cum[i - 1]!, t = l ? (s - cum[i - 1]!) / l : 0; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  pts.push(line.at(-1)!); return { pts, step };
}
/** The speeds a careful driver takes along points: the limit, slower in bends, eased so that every bend is reached slowly enough. */
function speeds(pts: XY[], step: number, limit: number, grip: number, sideways = SIDEWAYS): Float32Array {
  const n = pts.length, v = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 4)]!, b = pts[i]!, c = pts[Math.min(n - 1, i + 4)]!, la = dist(a, b), lc = dist(b, c);
    const bend = la > 0.2 && lc > 0.2 ? Math.abs(turn(heading(a, b), heading(b, c))) / ((la + lc) / 2) : 0;
    v[i] = Math.min(limit, bend > 1e-4 ? Math.sqrt(sideways * grip / bend) : limit);
  }
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i]!, Math.sqrt(v[i + 1]! ** 2 + 2 * EASE * grip * step));
  return v;
}
function cubic(p0: XY, c0: XY, c1: XY, p1: XY): XY[] {
  const out: XY[] = []; for (let k = 0; k <= 48; k++) { const t = k / 48, u = 1 - t; out.push([u * u * u * p0[0] + 3 * u * u * t * c0[0] + 3 * u * t * t * c1[0] + t * t * t * p1[0], u * u * u * p0[1] + 3 * u * u * t * c0[1] + 3 * u * t * t * c1[1] + t * t * t * p1[1]]); }
  return out;
}

/** No lanes yet. `grip`: 1 on a dry road, less on a wet, snowy or icy one. */
export const lanesIn = (grip = 1): Lanes => ({ pieces: [], laneOf: [], turnOf: new Map(), grip, ease: EASE * grip, fills: 0, done: new Set(), trims: new Map() });
/** The lanes of every parcel of the network. */
export function lanesOf(R: Roads, grip = 1): Lanes { const L = lanesIn(grip); while (L.fills < R.fills.length) addLanes(R, L); return L; }
/** The network's next parcel in: a lane for every road whose two nodes are now complete, then a curve from every lane to every lane on
 *  that has none yet, in the order of their edges. A whole place, one parcel, gets all its lanes and then all its curves. */
export function addLanes(R: Roads, L: Lanes): void {
  const { pieces, laneOf, turnOf, grip, done } = L, fill = R.fills[L.fills++]!, first = L.fills > 1 ? R.fills[L.fills - 2]!.edges : 0;
  while (laneOf.length < fill.edges) laneOf.push(-1);
  for (const n of fill.nodes) done.add(n);
  const trim = (n: number) => { let v = L.trims.get(n); if (v === undefined) { v = trimAt(R, n); L.trims.set(n, v); } return v; };
  const add = (p: Omit<Piece, "id" | "len" | "v" | "vb" | "next" | "pts" | "step">, line: XY[], limit: number) => {
    const { pts, step } = even(line), f = new Float64Array(pts.length * 2); pts.forEach((q, i) => { f[i * 2] = q[0]; f[i * 2 + 1] = q[1]; });
    const piece: Piece = { ...p, id: pieces.length, pts: f, len: (pts.length - 1) * step, step, v: speeds(pts, step, limit, grip), vb: speeds(pts, step, limit * BLUE, grip, BLUE_SIDEWAYS), next: [] }; pieces.push(piece); return piece;
  };
  // the lanes: of the edges that came, and of those at the nodes made complete
  const maybe = new Set<number>(); for (let e = first; e < fill.edges; e++) maybe.add(e); for (const n of fill.nodes) for (const e of [...R.nodes[n]!.out, ...R.nodes[n]!.in]) maybe.add(e);
  const fresh = [...maybe].filter((e) => laneOf[e] === -1 && done.has(R.edges[e]!.from) && done.has(R.edges[e]!.to)).sort((a, b) => a - b);
  for (const id of fresh) {
    const e = R.edges[id]!; let t0 = trim(e.from), t1 = trim(e.to); if (t0 + t1 > 0.8 * e.len) { const k = 0.8 * e.len / (t0 + t1); t0 *= k; t1 *= k; }
    const line: XY[] = [], beside = (q: XY, h: number, s: number): XY => { const d = rightAt(e, s); return [q[0] + Math.sin(h) * d, q[1] - Math.cos(h) * d]; };
    for (let s = t0; s < e.len - t1 + 1e-6; s += 1) { const a = at(e, Math.max(0, s - 1.5)).p, b = at(e, Math.min(e.len, s + 1.5)).p, h = heading(a, b); line.push(beside(at(e, s).p, h, s)); }
    const end = at(e, e.len - t1).p, h1 = heading(at(e, Math.max(0, e.len - t1 - 1.5)).p, at(e, Math.min(e.len, e.len - t1 + 1.5)).p); line.push(beside(end, h1, e.len - t1));
    const rank = e.round ? RING : rankOf(e);
    laneOf[e.id] = add({ kind: "lane", edge: e.id, to: e.id, node: e.to, rank, yields: false, level: e.level, bend: 0, s0: t0, s1: e.len - t1 }, line.length > 1 ? line : [line[0]!, line[0]!], e.limit).id;
  }
  // the curves through every node, one for each way on (at a dead end, the turn round): from the new lanes, and into them
  const from = new Set<number>(); for (const id of fresh) { from.add(id); for (const i of R.nodes[R.edges[id]!.from]!.in) from.add(i); }
  for (const id of [...from].filter((e) => laneOf[e]! >= 0).sort((a, b) => a - b)) {
    const e = R.edges[id]!, a = pieces[laneOf[e.id]!]!, sign = !!e.sign && /give_way|yield|stop/.test(e.sign);
    // the roads of a junction meet on one level: that of all of them, else the ground, where a bridge or a tunnel ends (also for who turns round there)
    const node = R.nodes[e.to]!, level = [...node.in, ...node.out].every((o) => R.edges[o]!.level === e.level) ? e.level : 0;
    for (const w of ways(R, e.id)) {
      if (laneOf[w.edge]! < 0 || turnOf.has(`${e.id}:${w.edge}`)) continue;
      const b = pieces[laneOf[w.edge]!]!, n0 = a.pts.length / 2, p0: XY = [a.pts[(n0 - 1) * 2]!, a.pts[(n0 - 1) * 2 + 1]!], p1: XY = [b.pts[0]!, b.pts[1]!];
      const h0 = heading([a.pts[Math.max(0, n0 - 3) * 2]!, a.pts[Math.max(0, n0 - 3) * 2 + 1]!], p0), m = b.pts.length / 2, h1 = heading(p1, [b.pts[Math.min(m - 1, 2) * 2]!, b.pts[Math.min(m - 1, 2) * 2 + 1]!]);
      const d = dist(p0, p1), k = w.back ? Math.max(3, d) : Math.max(0.5, d * 0.45);
      const line = cubic(p0, [p0[0] + Math.cos(h0) * k, p0[1] + Math.sin(h0) * k], [p1[0] - Math.cos(h1) * k, p1[1] - Math.sin(h1) * k], p1);
      const into = R.edges[w.edge]!, rank = sign ? 0 : e.round ? RING : rankOf(e);
      const t = add({ kind: "turn", edge: e.id, to: w.edge, node: e.to, rank, yields: sign, level, bend: w.back ? Math.PI : turn(h0, h1), s0: 0, s1: 0 }, line, Math.min(e.limit, into.limit));
      turnOf.set(`${e.id}:${w.edge}`, t.id); a.next.push(t.id); t.next.push(b.id);
    }
    // the ways on in the map's order of the roads they go into, however the map came: a choice among them is then the same
    a.next.sort((x, y) => earlier(R.edges[pieces[x]!.to]!.order, R.edges[pieces[y]!.to]!.order));
  }
}

/** Where a piece is at m metres along it: east, north and heading. */
export function onPiece(p: Piece, m: number): { x: number; y: number; h: number } {
  const n = p.pts.length / 2, q = Math.max(0, Math.min(n - 1, m / p.step)), i = Math.floor(q), f = q - i, j = Math.min(n - 1, i + 1);
  const x = p.pts[i * 2]! + (p.pts[j * 2]! - p.pts[i * 2]!) * f, y = p.pts[i * 2 + 1]! + (p.pts[j * 2 + 1]! - p.pts[i * 2 + 1]!) * f;
  // the heading between two points lies between the headings of the stretches round it: a car turns evenly
  const way = (k: number) => { const a = Math.max(0, Math.min(k, n - 2)); return Math.atan2(p.pts[(a + 1) * 2 + 1]! - p.pts[a * 2 + 1]!, p.pts[(a + 1) * 2]! - p.pts[a * 2]!); };
  const k = Math.floor(q - 0.5), h = way(k); return { x, y, h: h + turn(h, way(k + 1)) * (q - 0.5 - k) };
}
