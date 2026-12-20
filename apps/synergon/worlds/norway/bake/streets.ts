// What traffic needs of the roads, settled for the whole country before any square is cut, because the answer can hang on roads far away
// and must not change with the cut. The street engine's own rules (ride-along: `settled` in Leitbild's packages/street/src/roads.ts), with
// the islands rule as corrected for a country: every piece of 1 km or more in which every road reaches every other is kept, not only the
// biggest, so that what is reached only by ferry keeps its roads. Bits of a road's `street` (facts.ts).
import { ALONE, DRIVEN, ENDS_A, ENDS_B, GRAIN, YIELD_A, YIELD_B } from "../facts.ts";
export { ALONE, ENDS_A, ENDS_B, YIELD_A, YIELD_B };
// ALONE: a piece under 1 km in which every road reaches every other, or a road between two such pieces.
const LEAST = 1000;   // m
const RANK: Record<string, number> = { motorway: 7, trunk: 6, primary: 5, secondary: 4, tertiary: 3, unclassified: 2, residential: 1, living_street: 0, service: 0 };
const WIDE: Record<string, number> = { motorway: 11, trunk: 9, primary: 8, secondary: 7, tertiary: 6.5, unclassified: 5.5, residential: 5.5, living_street: 5, service: 3.6 };
/** A sign belongs to a road whose end lies this near (m), on that road's last `LAST` m, within half its width and `BESIDE` m of its middle line. */
const NEAR = 35, LAST = 30, BESIDE = 5, CELL = 40;

class Ints { a: Int32Array; n = 0; constructor(size = 1024) { this.a = new Int32Array(size); } push(v: number) { if (this.n === this.a.length) { const b = new Int32Array(this.a.length * 2); b.set(this.a); this.a = b; } this.a[this.n++] = v; } }
class Floats { a: Float64Array; n = 0; constructor(size = 1024) { this.a = new Float64Array(size); } push(v: number) { if (this.n === this.a.length) { const b = new Float64Array(this.a.length * 2); b.set(this.a); this.a = b; } this.a[this.n++] = v; } }

/** Roads come one by one (`add`), each a stretch between two places where roads meet or end, in whole centimetres of the national grid;
 *  then `settle` gives the bits of every road added. Signs come first, as points in whole centimetres. */
export class Streets {
  private readonly ids = new Map<number, number>(); private readonly ne = new Ints(); private readonly nn = new Ints();
  private readonly na = new Ints(); private readonly nb = new Ints(); private readonly len = new Floats(); private readonly rank = new Ints(); private readonly minor = new Ints(); private readonly dirs = new Ints();
  /** Signs a road end could take: which sign, which way along which road (road × 2 + 0 towards B, 1 towards A), and how well it fits. */
  private readonly cs = new Ints(); private readonly ce = new Ints(); private readonly ck = new Floats();
  private readonly cells = new Map<number, number[]>(); private readonly signs: ArrayLike<number>;
  constructor(signs: ArrayLike<number> = []) { this.signs = signs; for (let k = 0; k < signs.length; k += 2) { const c = this.cell(signs[k]! / 100, signs[k + 1]! / 100); (this.cells.get(c) ?? this.cells.set(c, []).get(c)!).push(k / 2); } }
  private cell(e: number, n: number) { return (Math.floor(n / CELL) + 1e6) * 4e6 + Math.floor(e / CELL) + 2e6; }
  /** The same place is the same node in every square: whole steps of the road grain, so the key is exact. */
  private node(e: number, n: number) {
    const x = e / GRAIN.road, y = n / GRAIN.road; if (!Number.isInteger(x) || !Number.isInteger(y) || Math.abs(x) >= 2e7 || y < 0 || y >= 1e8) throw new Error(`a road point off the grain or the grid: ${e}, ${n}`);
    const key = (x + 2e7) * 1e8 + y; let i = this.ids.get(key); if (i === undefined) { i = this.ne.n; this.ids.set(key, i); this.ne.push(e); this.nn.push(n); } return i;
  }
  /** A road: its class, one-way (1 along its line, -1 against it), whether ordinary cars may not use it, and its line. Its number, or -1
   *  when traffic never drives it (another class, or closed). */
  add(kind: string, oneway: -1 | 0 | 1, closed: boolean, line: ArrayLike<number>): number {
    if (closed || !DRIVEN.test(kind) || line.length < 4) return -1;
    const m = line.length, a = this.node(line[0]!, line[1]!), b = this.node(line[m - 2]!, line[m - 1]!), i = this.na.n, cum = [0];
    for (let k = 2; k < m; k += 2) cum.push(cum[cum.length - 1]! + Math.hypot(line[k]! - line[k - 2]!, line[k + 1]! - line[k - 1]!) / 100);
    const L = cum[cum.length - 1]!, base = kind.replace("_link", ""), dirs = L > .5 && a !== b ? (oneway >= 0 ? 1 : 0) | (oneway <= 0 ? 2 : 0) : 0;
    this.na.push(a); this.nb.push(b); this.len.push(L); this.rank.push(RANK[base] ?? 0); this.minor.push(base === "service" ? 1 : 0); this.dirs.push(dirs);
    // the signs near either end, as candidates; which road each takes is decided once the roads that traffic keeps are known
    const half = (WIDE[base] ?? 5.5) / 2;
    for (const d of [0, 1]) {
      if (!(dirs & (1 << d))) continue; const ee = line[d ? 0 : m - 2]! / 100, en = line[d ? 1 : m - 1]! / 100;
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) for (const s of this.cells.get(this.cell(ee + x * CELL, en + y * CELL)) ?? []) {
        const pe = this.signs[s * 2]! / 100, pn = this.signs[s * 2 + 1]! / 100; if (Math.hypot(pe - ee, pn - en) > NEAR) continue;
        let best = Infinity, at = 0; for (let k = 2; k < m; k += 2) { const x0 = line[k - 2]! / 100, y0 = line[k - 1]! / 100, dx = line[k]! / 100 - x0, dy = line[k + 1]! / 100 - y0, q = dx * dx + dy * dy, t = q ? Math.max(0, Math.min(1, ((pe - x0) * dx + (pn - y0) * dy) / q)) : 0, dd = Math.hypot(x0 + t * dx - pe, y0 + t * dy - pn); if (dd < best) { best = dd; at = cum[k / 2 - 1]! + t * Math.sqrt(q); } }
        const toEnd = d ? at : L - at; if (best <= half + BESIDE && toEnd <= LAST) { this.cs.push(s); this.ce.push(i * 2 + d); this.ck.push(best + toEnd / 100); }
      }
    }
    return i;
  }
  /** The bits of every road added, in the order added, and what was found. */
  settle(): { bits: Uint8Array; left: { roads: number; km: number }; ends: number; signs: { tied: number; of: number } } {
    const P = this.na.n, N = this.ne.n, na = this.na.a, nb = this.nb.a, dirs = this.dirs.a, E = P * 2, has = (e: number) => !!(dirs[e >> 1]! & (1 << (e & 1)));
    const from = (e: number) => e & 1 ? nb[e >> 1]! : na[e >> 1]!, to = (e: number) => e & 1 ? na[e >> 1]! : nb[e >> 1]!, rev = (e: number) => has(e ^ 1) ? e ^ 1 : -1;
    // every node's roads out and in, as lists in one array each
    const csr = (end: (e: number) => number, keep: (e: number) => boolean) => { const at = new Int32Array(N + 1); for (let e = 0; e < E; e++) if (keep(e)) at[end(e) + 1]!++; for (let v = 0; v < N; v++) at[v + 1]! += at[v]!; const list = new Int32Array(at[N]!), fill = at.slice(0, N); for (let e = 0; e < E; e++) if (keep(e)) list[fill[end(e)]!++] = e; return { at, list }; };
    const out = csr(from, has), inn = csr(to, has);
    // the pieces in which every road reaches every other (Kosaraju: the order in which a search leaves the nodes, then back against it)
    const seen = new Uint8Array(N), order = new Int32Array(N); let o = 0; const stack = new Int32Array(N), pos = new Int32Array(N);
    for (let s = 0; s < N; s++) { if (seen[s]) continue; let top = 0; stack[0] = s; pos[0] = out.at[s]!; seen[s] = 1; while (top >= 0) { const v = stack[top]!; if (pos[top]! < out.at[v + 1]!) { const w = to(out.list[pos[top]!++]!); if (!seen[w]) { seen[w] = 1; stack[++top] = w; pos[top] = out.at[w]!; } } else { order[o++] = v; top--; } } }
    const comp = new Int32Array(N).fill(-1); let C = 0;
    for (let k = N - 1; k >= 0; k--) { const s = order[k]!; if (comp[s]! >= 0) continue; let top = 0; stack[0] = s; comp[s] = C; while (top >= 0) { const v = stack[top--]!; for (let q = inn.at[v]!; q < inn.at[v + 1]!; q++) { const u = from(inn.list[q]!); if (comp[u]! < 0) { comp[u] = C; stack[++top] = u; } } } C++; }
    const long = new Float64Array(C); for (let i = 0; i < P; i++) if (dirs[i] && comp[na[i]!] === comp[nb[i]!]) long[comp[na[i]!]!]! += this.len.a[i]!;
    const kept = (e: number) => has(e) && comp[from(e)] === comp[to(e)] && long[comp[from(e)]!]! >= LEAST;
    // signs: each to the road end it fits best, among the roads kept (the first such end at equal fit)
    const sign = new Uint8Array(E), best = new Float64Array(this.signs.length / 2).fill(Infinity), which = new Int32Array(this.signs.length / 2).fill(-1);
    for (let c = 0; c < this.cs.n; c++) { const s = this.cs.a[c]!, e = this.ce.a[c]!; if (kept(e) && this.ck.a[c]! < best[s]!) { best[s] = this.ck.a[c]!; which[s] = e; } }
    let tied = 0; for (const e of which) if (e >= 0) { sign[e] = 1; tied++; }
    // roads that only end: a road whose every way on, but back, only ends. A main road that stops where no other road is leads on (only the
    // map stops there); and where a piece has nothing but roads that end or minor roads, none of them ends
    const inDeg = new Int32Array(N); for (let e = 0; e < E; e++) if (kept(e)) inDeg[to(e)]!++;
    const beyond = (e: number) => this.rank.a[e >> 1]! >= RANK.tertiary! && inDeg[to(e)] === 1, ends = new Uint8Array(E), need = new Int32Array(E), queue = new Int32Array(E); let qn = 0;
    for (let e = 0; e < E; e++) { if (!kept(e)) continue; const v = to(e), r = rev(e); for (let q = out.at[v]!; q < out.at[v + 1]!; q++) { const f = out.list[q]!; if (f !== r && kept(f)) need[e]!++; } if (!need[e] && !beyond(e)) { ends[e] = 1; queue[qn++] = e; } }
    for (let h = 0; h < qn; h++) { const e = queue[h]!, v = from(e), r = rev(e); for (let q = inn.at[v]!; q < inn.at[v + 1]!; q++) { const f = inn.list[q]!; if (f === r || !kept(f) || ends[f]) continue; if (--need[f]! === 0 && !beyond(f)) { ends[f] = 1; queue[qn++] = f; } } }
    const open = new Uint8Array(C); for (let e = 0; e < E; e++) if (kept(e) && !ends[e] && !this.minor.a[e >> 1]) open[comp[from(e)]!] = 1;
    for (let e = 0; e < E; e++) if (ends[e] && !open[comp[from(e)]!]) ends[e] = 0;
    const bits = new Uint8Array(P); let left = 0, km = 0, ended = 0;
    for (let i = 0; i < P; i++) { const f = i * 2, b = f + 1; if (!kept(f) && !kept(b)) { bits[i] = ALONE; left++; km += this.len.a[i]! / 1000; continue; } bits[i] = (ends[f] ? ENDS_B : 0) | (ends[b] ? ENDS_A : 0) | (sign[f] ? YIELD_B : 0) | (sign[b] ? YIELD_A : 0); if (ends[f] || ends[b]) ended++; }
    return { bits, left: { roads: left, km: +km.toFixed(2) }, ends: ended, signs: { tied, of: this.signs.length / 2 } };
  }
}
