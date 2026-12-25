// The road network of a place, built from its road lines alone (any place: nothing here knows a town): nodes where lines share a point
// or end, directed edges between them, and the biggest piece in which every edge can reach every other. A whole place is read at once
// (`roadsOf`); a map too big for that hands out its roads by parcels (a square of it: every road that touches the square, whole, and the
// nodes that lie in it), settled over the whole map first, and the network grows by them (`addRoads`). A whole place is one parcel.
import { dist, heading, turn, fromWorld, type XY } from "./geo.ts";

/** One line of the world's road list, as the world stores it (x east, z south of the place's middle). */
export interface RoadLine {
  line: number[][]; kind: string; oneway?: number; round?: 1 | true; speed?: number | string; bridge?: unknown; tunnel?: unknown;
}
export interface Sign { p: number[]; kind: string }
/** `key`: its name on the map. */
export interface Node { id: number; key: string; at: XY; out: number[]; in: number[] }
export interface Edge {
  id: number; from: number; to: number; line: XY[]; cum: number[]; len: number; kind: string;
  /** Speed limit, m/s. */ limit: number; oneway: boolean; round: boolean;
  /** A service road (driveway, car park, yard): a route uses it only to begin or end. */ minor: boolean;
  /** The same road the other way, if it is two-way. */ rev?: number;
  /** The road between two nodes, both ways: what a closure closes. */ piece: number;
  /** 1 on a bridge, -1 in a tunnel, else 0: two roads that cross without a node lie on different levels. */ level: number;
  /** A sign that stands on its last 30 m, for whoever drives in (give_way, stop, ...). */ sign?: string;
  /** From it the only way on is, sooner or later, to turn round: nobody drives there who is only passing through. */ ends: boolean;
  /** No background traffic begins on it or turns into it by chance; who was sent, or is driven by a person, does. A road whose only ways on,
   *  service roads left out, are quiet is quiet too. */ quiet?: boolean;
  /** How far its lane moves to the right (left: negative) of its own place, a number every metre: something stands beside the road. */ aside?: number[];
  /** The road as the map names it (`Stretch.id`, joined by ":"), and whether this edge runs against its line (from b to a). */ road: string; back: boolean;
  /** Its place in the order of roads: the road's numbers, then 0 for the way along its line, 1 for the way back. */ order: readonly number[];
}
/** `fills`: the parcels in the order they came: how many edges were known after each, and the nodes it made complete. A node is complete
 *  when every road at it is known: the curves through it are made then, and never before. */
export interface Roads { nodes: Node[]; edges: Edge[]; pieces: number; dropped: number; byKey: Map<string, number>; known: Set<string>; complete: Set<string>; fills: { edges: number; nodes: number[] }[] }
/** A road whole from one node to the next, as a map hands it out once it is settled over the whole map: its signs, roads that only end, and
 *  islands left out. `id`: numbers that name it and give the order of roads (a way of the map, and where on it this road begins); `a`, `b`:
 *  its nodes, by their names on the map; `line`: east, north, m, from a to b. */
export interface Stretch {
  id: readonly number[]; a: string; b: string; line: readonly XY[]; kind: string; /** km/h; left out: what its class allows. */ speed?: number;
  /** 1: only from a to b; -1: only from b to a. */ oneway: -1 | 0 | 1; round: boolean; /** 0 on the ground, above it on a bridge, below it in a tunnel. */ level: number;
  /** For whoever drives towards b, and towards a: a sign on its last 30 m (give_way, stop, ...). */ signs?: readonly [string | undefined, string | undefined];
  /** Towards b, and towards a: from there the only way on is, sooner or later, to turn round. */ ends?: readonly [boolean, boolean];
  /** Towards b, and towards a: no background traffic drives there by chance. The way to a gate, say, where a car that turns round would stand across it. */ quiet?: readonly [boolean, boolean];
}
/** What a square of a map brings: every road that touches it, whole, in the order of their ids, and the nodes that lie in it (south-west
 *  edges in, north-east edges out): each comes with every road at it. */
export interface Parcel { roads: readonly Stretch[]; nodes: readonly string[] }

const LIMIT: Record<string, number> = { motorway: 110, trunk: 70, primary: 50, secondary: 50, tertiary: 50, unclassified: 40, residential: 30, living_street: 10, service: 15 };
const RANK: Record<string, number> = { motorway: 7, trunk: 6, primary: 5, secondary: 4, tertiary: 3, unclassified: 2, residential: 1, living_street: 0, service: 0 };
/** The road's width as the world draws it, m. */
export const WIDE: Record<string, number> = { motorway: 11, trunk: 9, primary: 8, secondary: 7, tertiary: 6.5, unclassified: 5.5, residential: 5.5, living_street: 5, service: 3.6 };
const DRIVEN = /^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service)(_link)?$/;
const base = (kind: string) => kind.replace("_link", "");
export const rankOf = (e: Edge) => RANK[base(e.kind)] ?? 0;
export const wideOf = (e: Edge) => WIDE[base(e.kind)] ?? 5.5;
/** How far right of the road's middle its lane lies, m. */
export const offsetOf = (e: Edge) => e.oneway ? 0 : Math.max(1.3, Math.min(2, wideOf(e) / 4));
/** m: the middle of a car keeps this far from whatever stands beside the road, and this far from the road's edge. */
const ROOM = 1.1, KERB = 0.7;

/** Which of two places in the map's order of roads (`Edge.order`) comes first: below nought the first. */
export const earlier = (a: readonly number[], b: readonly number[]) => { for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i]! - b[i]!; return a.length - b.length; };
/** An empty network: roads come by `addRoads`. */
export const network = (): Roads => ({ nodes: [], edges: [], pieces: 0, dropped: 0, byKey: new Map(), known: new Set(), complete: new Set(), fills: [] });
/** A whole place: its roads settled and handed out as one parcel. `near`: how far a place (east, north) is from whatever stands there (a
 *  wall, a parked car), m; left out: nothing stands beside the roads. */
export function roadsOf(lines: readonly RoadLine[], signs: readonly Sign[] = [], near?: (east: number, north: number) => number): Roads {
  const { parcel, dropped } = settled(lines, signs), R = network(); addRoads(R, parcel, near); R.dropped = dropped; return R;
}
/** The roads of a place settled as a map settles them before it hands them out: split where lines meet, the biggest piece in which every
 *  road reaches every other, the signs, and the roads that only end. Their ids are their order. */
export function settled(lines: readonly RoadLine[], signs: readonly Sign[] = []): { parcel: Parcel; dropped: number } {
  const nodes: Node[] = [], key = (p: XY) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`, uses = new Map<string, number>(), ids = new Map<string, number>();
  const node = (p: XY) => { const k = key(p); let i = ids.get(k); if (i === undefined) { i = nodes.length; ids.set(k, i); nodes.push({ id: i, key: k, at: p, out: [], in: [] }); } return i; };
  const L = lines.filter((r) => DRIVEN.test(r.kind)).map((r) => ({ ...r, pts: r.line.map(fromWorld) }));
  for (const r of L) r.pts.forEach((p, i) => uses.set(key(p), (uses.get(key(p)) ?? 0) + (i === 0 || i === r.pts.length - 1 ? 2 : 1)));
  const raw: (Omit<Edge, "id" | "rev" | "ends" | "road" | "back" | "order"> & { kmh?: number | undefined })[] = []; let pieces = 0;
  for (const r of L) {
    const kind = r.kind, limit = (Number(r.speed) || LIMIT[base(kind)] || 30) / 3.6, round = !!r.round, oneway = r.oneway === 1 || r.oneway === -1 || round;
    let start = 0;
    for (let i = 1; i < r.pts.length; i++) {
      if (i < r.pts.length - 1 && (uses.get(key(r.pts[i]!)) ?? 0) < 2) continue;
      let line = r.pts.slice(start, i + 1); if (r.oneway === -1) line = [...line].reverse();
      const piece = pieces++, mk = (ln: XY[]) => {
        const cum = [0]; for (let k = 1; k < ln.length; k++) cum.push(cum[k - 1]! + dist(ln[k - 1]!, ln[k]!));
        return { from: node(ln[0]!), to: node(ln.at(-1)!), line: ln, cum, len: cum.at(-1)!, kind, limit, oneway, round, minor: base(kind) === "service", piece, level: r.bridge ? 1 : r.tunnel ? -1 : 0, kmh: Number(r.speed) || undefined };
      };
      const a = mk(line); if (a.len > 0.5 && a.from !== a.to) { raw.push(a); if (!oneway) raw.push(mk([...line].reverse())); }
      start = i;
    }
  }
  // keep the biggest piece in which every edge reaches every other (Kosaraju on nodes)
  const out = new Map<number, number[]>(), inn = new Map<number, number[]>();
  raw.forEach((e) => { (out.get(e.from) ?? out.set(e.from, []).get(e.from)!).push(e.to); (inn.get(e.to) ?? inn.set(e.to, []).get(e.to)!).push(e.from); });
  const seen = new Uint8Array(nodes.length), order: number[] = [];
  for (let s = 0; s < nodes.length; s++) {
    if (seen[s]) continue; const st: [number, number][] = [[s, 0]]; seen[s] = 1;
    while (st.length) { const top = st.at(-1)!, nx = out.get(top[0]) ?? []; if (top[1] < nx.length) { const t = nx[top[1]++]!; if (!seen[t]) { seen[t] = 1; st.push([t, 0]); } } else { order.push(top[0]); st.pop(); } }
  }
  const comp = new Int32Array(nodes.length).fill(-1); let c = 0, best = -1, bestN = 0;
  for (let k = order.length - 1; k >= 0; k--) {
    const s = order[k]!; if (comp[s]! >= 0) continue; let n = 0; const st = [s]; comp[s] = c;
    while (st.length) { const v = st.pop()!; n++; for (const u of inn.get(v) ?? []) if (comp[u]! < 0) { comp[u] = c; st.push(u); } }
    if (n > bestN) { bestN = n; best = c; } c++;
  }
  const edges: (Edge & { kmh?: number | undefined })[] = raw.filter((e) => comp[e.from] === best && comp[e.to] === best).map((e, id) => ({ ...e, id, ends: false, road: "", back: false, order: [] }));
  const byEnds = new Map<string, number>(); for (const e of edges) byEnds.set(`${e.piece}:${e.from}`, e.id);
  for (const e of edges) { if (!e.oneway) { const r = byEnds.get(`${e.piece}:${e.to}`); if (r !== undefined) e.rev = r; } nodes[e.from]!.out.push(e.id); nodes[e.to]!.in.push(e.id); }
  // a sign belongs to the road it stands nearest, on that road's last 30 m before a node and within half its width and 5 m of its
  // middle line (posts stand beside the road, either side: measured on the national road database's give-way signs at Halden and
  // Aurland); of a two-way road's two directions, the one whose end it is nearer
  for (const s of signs) {
    const p = fromWorld(s.p); let best: Edge | undefined, key = Infinity;
    for (const e of edges) {
      if (dist(nodes[e.to]!.at, p) > 35) continue; const q = project(e, p), toEnd = e.len - q.s;
      if (q.d <= wideOf(e) / 2 + 5 && toEnd <= 30 && q.d + toEnd / 100 < key) { key = q.d + toEnd / 100; best = e; }
    }
    if (best && !/give_way|yield|stop/.test(best.sign ?? "")) best.sign = s.kind; // a sign that says who goes first is never replaced by one that does not
  }
  // roads that only end. A main road that stops where no other road is leads on: only the map stops there. And where a place has nothing
  // but roads that end, they are its roads like any other
  const beyond = (e: Edge) => rankOf(e) >= RANK.tertiary! && nodes[e.to]!.in.length === 1;
  for (let again = true; again;) { again = false; for (const e of edges) if (!e.ends && !beyond(e) && nodes[e.to]!.out.every((o) => o === e.rev || edges[o]!.ends)) again = e.ends = true; }
  if (edges.every((e) => e.ends || e.minor)) for (const e of edges) e.ends = false;
  // handed out: one road for each piece, along its first edge (a one-way road along the way it is driven), its id its order
  const roads: Stretch[] = [];
  for (const e of edges) {
    if (e.rev !== undefined && e.rev < e.id) continue; const r = e.rev === undefined ? undefined : edges[e.rev]!;
    roads.push({ id: [roads.length], a: nodes[e.from]!.key, b: nodes[e.to]!.key, line: e.line, kind: e.kind, ...(e.kmh ? { speed: e.kmh } : {}), oneway: e.oneway ? 1 : 0, round: e.round, level: e.level, signs: [e.sign, r?.sign], ends: [e.ends, r?.ends ?? false] });
  }
  return { parcel: { roads, nodes: nodes.filter((n) => n.out.length || n.in.length).map((n) => n.key) }, dropped: raw.length - edges.length };
}
/** m: a road between two junctions is shorter than this; one that is not, or whose length is no number, is no road. */
const LONGEST = 100_000;
/** A parcel's roads into the network, in the order given, those already known left out, and its nodes complete. A road at a node that is
 *  already complete is a fault of the map: refused. */
export function addRoads(R: Roads, parcel: Parcel, near?: (east: number, north: number) => number): void {
  const node = (k: string, p: XY) => { let i = R.byKey.get(k); if (i === undefined) { i = R.nodes.length; R.byKey.set(k, i); R.nodes.push({ id: i, key: k, at: p, out: [], in: [] }); } return i; };
  for (const s of parcel.roads) {
    const name = s.id.join(":"); if (R.known.has(name) || !DRIVEN.test(s.kind)) continue;
    for (const k of [s.a, s.b]) if (R.complete.has(k)) throw new Error(`road ${name} came after its node ${k} was complete`);
    const kind = s.kind, limit = (s.speed || LIMIT[base(kind)] || 30) / 3.6, round = s.round, oneway = s.oneway !== 0 || round, against = s.oneway === -1, piece = R.pieces;
    const mk = (ln: XY[], a: string, b: string, back: boolean, dir: number, sign: string | undefined, ends: boolean | undefined): Edge => {
      const cum = [0]; for (let k = 1; k < ln.length; k++) cum.push(cum[k - 1]! + dist(ln[k - 1]!, ln[k]!));
      return { id: R.edges.length, from: node(a, ln[0]!), to: node(b, ln.at(-1)!), line: ln, cum, len: cum.at(-1)!, kind, limit, oneway, round, minor: base(kind) === "service", piece, level: s.level, ...(sign ? { sign } : {}), ends: !!ends, ...(s.quiet?.[back ? 1 : 0] ? { quiet: true } : {}), road: name, back, order: [...s.id, dir] };
    };
    const line = against ? [...s.line].reverse() : [...s.line], f = mk(line, against ? s.b : s.a, against ? s.a : s.b, against, 0, s.signs?.[against ? 1 : 0], s.ends?.[against ? 1 : 0]);
    if (!(f.len > 0.5 && f.len < LONGEST) || f.from === f.to) continue;
    R.known.add(name); R.pieces++; const all = [f];
    if (!oneway) { const r = mk([...s.line].reverse(), s.b, s.a, true, 1, s.signs?.[1], s.ends?.[1]); f.rev = r.id + 1; r.id++; r.rev = f.id; all.push(r); }
    for (const e of all) { R.edges.push(e); R.nodes[e.from]!.out.push(e.id); R.nodes[e.to]!.in.push(e.id); if (near && !e.level) { const a = asideOf(e, near); if (a) e.aside = a; } }
  }
  const done: number[] = []; for (const k of parcel.nodes) { if (R.complete.has(k)) continue; R.complete.add(k); const i = R.byKey.get(k); if (i !== undefined) done.push(i); }
  // quiet as far back as nothing else leads on, whichever parcel came first
  const look = R.edges.some((e) => e.quiet) ? [...done, ...R.edges.filter((e) => e.quiet).map((e) => e.from)] : [];
  for (let n; (n = look.pop()) !== undefined;) if (R.complete.has(R.nodes[n]!.key)) for (const i of R.nodes[n]!.in) { const e = R.edges[i]!, on = R.nodes[n]!.out.filter((o) => o !== e.rev && !R.edges[o]!.minor); if (!e.quiet && on.length && on.every((o) => R.edges[o]!.quiet)) { e.quiet = true; look.push(e.from); } }
  R.fills.push({ edges: R.edges.length, nodes: done });
}
/** Where something stands closer than ROOM to a lane's middle, the lane goes to the nearest place on its road that has room (or the most
 *  there is), and eases there and back. */
function asideOf(e: Edge, near: (east: number, north: number) => number): number[] | undefined {
  const own = offsetOf(e), edge = wideOf(e) / 2 - KERB, n = Math.ceil(e.len) + 1, to = new Array<number>(n).fill(0); let any = false;
  for (let i = 0; i < n; i++) {
    const { p, h } = at(e, i), room = (d: number) => near(p[0] + Math.sin(h) * d, p[1] - Math.cos(h) * d); let best = room(own); if (best >= ROOM) continue; any = true;
    for (let k = 1; k <= 60 && best < ROOM; k++) for (const d of [-k / 10, k / 10]) { if (Math.abs(own + d) > edge) continue; const r = room(own + d); if (r > best + 0.01) { best = r; to[i] = d; if (r >= ROOM) break; } }
  }
  if (!any) return undefined;
  const ix = (i: number) => Math.max(0, Math.min(n - 1, i)), wide = to.map((v, i) => { for (let j = -5; j <= 5; j++) { const w = to[ix(i + j)]!; if (Math.abs(w) > Math.abs(v)) v = w; } return v; });
  return wide.map((_, i) => { let s = 0, w = 0; for (let j = -6; j <= 6; j++) { const g = Math.exp(-j * j / 18); s += g * wide[ix(i + j)]!; w += g; } return s / w; });
}

/** Position and heading at s metres along an edge's middle line. */
export function at(e: Edge, s: number): { p: XY; h: number } {
  s = Math.max(0, Math.min(e.len, s)); let k = 1; while (k < e.cum.length - 1 && e.cum[k]! < s) k++;
  const a = e.line[k - 1]!, b = e.line[k]!, l = e.cum[k]! - e.cum[k - 1]!, t = l ? (s - e.cum[k - 1]!) / l : 0;
  return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], h: heading(a, b) };
}
/** Heading leaving the start / arriving at the end of an edge, over its first / last 15 m (so a kerb's kink does not count). */
export const headOut = (e: Edge) => heading(e.line[0]!, at(e, Math.min(15, e.len)).p);
export const headIn = (e: Edge) => heading(at(e, Math.max(0, e.len - 15)).p, e.line.at(-1)!);
/** Road pieces meeting at a node: three or more make it a junction. */
export const piecesAt = (R: Roads, n: number) => new Set([...R.nodes[n]!.out, ...R.nodes[n]!.in].map((i) => R.edges[i]!.piece)).size;
/** The ways on from the end of an edge, without turning back, each with how much it turns (left positive); at a dead end, the same road back. */
export function ways(R: Roads, edge: number): { edge: number; turn: number; back: boolean }[] {
  const e = R.edges[edge]!, hin = headIn(e), ex = R.nodes[e.to]!.out.filter((o) => o !== e.rev).map((o) => ({ edge: o, turn: turn(hin, headOut(R.edges[o]!)), back: false }));
  return ex.length ? ex : e.rev !== undefined ? [{ edge: e.rev, turn: Math.PI, back: true }] : [];
}
/** Where along an edge a point lies nearest, and how far from it. */
export function project(e: Edge, p: XY) {
  let best = { s: 0, d: Infinity, h: 0 };
  for (let k = 1; k < e.line.length; k++) {
    const a = e.line[k - 1]!, b = e.line[k]!, dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
    const d = dist(p, [a[0] + dx * t, a[1] + dy * t]); if (d < best.d) best = { s: e.cum[k - 1]! + t * Math.sqrt(l2), d, h: Math.atan2(dy, dx) };
  }
  return best;
}
export function nearestNode(R: Roads, p: XY, within = 30) {
  let best: number | undefined, bd = within; for (const n of R.nodes) { const d = dist(p, n.at); if (d < bd && (n.out.length || n.in.length)) { bd = d; best = n.id; } } return best;
}
/** Kilometres of road, each two-way road counted once. */
export const km = (R: Roads) => R.edges.reduce((a, e) => a + (e.rev !== undefined && e.rev < e.id ? 0 : e.len), 0) / 1000;
