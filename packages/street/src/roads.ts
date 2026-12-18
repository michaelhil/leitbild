// The road network of a place, built from its road lines alone (any place: nothing here knows a town): nodes where lines share a point
// or end, directed edges between them, and the biggest piece in which every edge can reach every other. Read from the world's road list
// today; from the national archive later, behind the same reader.
import { dist, heading, turn, fromWorld, type XY } from "./geo.ts";

/** One line of the world's road list, as the world stores it (x east, z south of the place's middle). */
export interface RoadLine {
  line: number[][]; kind: string; oneway?: number; round?: 1 | true; speed?: number | string; bridge?: unknown; tunnel?: unknown;
}
export interface Sign { p: number[]; kind: string }
export interface Node { id: number; at: XY; out: number[]; in: number[] }
export interface Edge {
  id: number; from: number; to: number; line: XY[]; cum: number[]; len: number; kind: string;
  /** Speed limit, m/s. */ limit: number; oneway: boolean; round: boolean;
  /** A service road (driveway, car park, yard): a route uses it only to begin or end. */ minor: boolean;
  /** The same road the other way, if it is two-way. */ rev?: number;
  /** The road between two nodes, both ways: what a closure closes. */ piece: number;
  /** 1 on a bridge, -1 in a tunnel, else 0: two roads that cross without a node lie on different levels. */ level: number;
  /** A sign that stands on its last 30 m, for whoever drives in (give_way, stop, ...). */ sign?: string;
}
export interface Roads { nodes: Node[]; edges: Edge[]; pieces: number; dropped: number }

const LIMIT: Record<string, number> = { trunk: 70, primary: 50, secondary: 50, tertiary: 50, unclassified: 40, residential: 30, living_street: 10, service: 15 };
const RANK: Record<string, number> = { trunk: 6, primary: 5, secondary: 4, tertiary: 3, unclassified: 2, residential: 1, living_street: 0, service: 0 };
/** The road's width as the world draws it, m. */
export const WIDE: Record<string, number> = { trunk: 9, primary: 8, secondary: 7, tertiary: 6.5, unclassified: 5.5, residential: 5.5, living_street: 5, service: 3.6 };
const DRIVEN = /^(trunk|primary|secondary|tertiary|unclassified|residential|living_street|service)(_link)?$/;
const base = (kind: string) => kind.replace("_link", "");
export const rankOf = (e: Edge) => RANK[base(e.kind)] ?? 0;
export const wideOf = (e: Edge) => WIDE[base(e.kind)] ?? 5.5;

export function roadsOf(lines: readonly RoadLine[], signs: readonly Sign[] = []): Roads {
  const nodes: Node[] = [], key = (p: XY) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`, uses = new Map<string, number>(), ids = new Map<string, number>();
  const node = (p: XY) => { const k = key(p); let i = ids.get(k); if (i === undefined) { i = nodes.length; ids.set(k, i); nodes.push({ id: i, at: p, out: [], in: [] }); } return i; };
  const L = lines.filter((r) => DRIVEN.test(r.kind)).map((r) => ({ ...r, pts: r.line.map(fromWorld) }));
  for (const r of L) r.pts.forEach((p, i) => uses.set(key(p), (uses.get(key(p)) ?? 0) + (i === 0 || i === r.pts.length - 1 ? 2 : 1)));
  const raw: Omit<Edge, "id" | "rev">[] = []; let pieces = 0;
  for (const r of L) {
    const kind = r.kind, limit = (Number(r.speed) || LIMIT[base(kind)] || 30) / 3.6, round = !!r.round, oneway = r.oneway === 1 || r.oneway === -1 || round;
    let start = 0;
    for (let i = 1; i < r.pts.length; i++) {
      if (i < r.pts.length - 1 && (uses.get(key(r.pts[i]!)) ?? 0) < 2) continue;
      let line = r.pts.slice(start, i + 1); if (r.oneway === -1) line = [...line].reverse();
      const piece = pieces++, mk = (ln: XY[]) => {
        const cum = [0]; for (let k = 1; k < ln.length; k++) cum.push(cum[k - 1]! + dist(ln[k - 1]!, ln[k]!));
        return { from: node(ln[0]!), to: node(ln.at(-1)!), line: ln, cum, len: cum.at(-1)!, kind, limit, oneway, round, minor: base(kind) === "service", piece, level: r.bridge ? 1 : r.tunnel ? -1 : 0 };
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
  const edges: Edge[] = raw.filter((e) => comp[e.from] === best && comp[e.to] === best).map((e, id) => ({ ...e, id }));
  const byEnds = new Map<string, number>(); for (const e of edges) byEnds.set(`${e.piece}:${e.from}`, e.id);
  for (const e of edges) { if (!e.oneway) { const r = byEnds.get(`${e.piece}:${e.to}`); if (r !== undefined) e.rev = r; } nodes[e.from]!.out.push(e.id); nodes[e.to]!.in.push(e.id); }
  const R: Roads = { nodes, edges, pieces, dropped: raw.length - edges.length };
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
  return R;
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
