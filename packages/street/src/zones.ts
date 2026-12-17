// Every place where two pieces cross, merge or run too close to each other, found from the drawn lanes (any shape of junction, no
// junction map), and who goes first there: a way under a give-way or stop sign gives way to every way from another road; then oncoming
// traffic before a left turn; then the piece that counts more (a roundabout's ring most); then whoever comes from the right. Taken from
// the live world page's rules (`giveway.ts`, zones), the sign first added on the national road database's signs; keyed by pieces
// instead of whole rounds so that a car's path may change at any time.
import type { Lanes, Piece } from "./lanes.ts";
import type { Roads } from "./roads.ts";

/** m: two pieces closer than this at the same level share a zone. */
export const APART = 2.5;
export interface Side { piece: number; a: number; long: number }
/** `first`: the side that goes first, or -1 when neither does (then whoever has waited longer). */
export interface Zone { id: number; side: [Side, Side]; first: 0 | 1 | -1 }
export interface Zones { zones: Zone[]; onPiece: { zone: number; k: 0 | 1; a: number; long: number }[][] }

const dirAt = (p: Piece, i: number): [number, number] => {
  const n = p.pts.length / 2, a = Math.max(0, Math.min(n - 1, i - 2)), b = Math.max(0, Math.min(n - 1, i + 2));
  const x = p.pts[b * 2]! - p.pts[a * 2]!, y = p.pts[b * 2 + 1]! - p.pts[a * 2 + 1]!, l = Math.hypot(x, y) || 1; return [x / l, y / l];
};

export function zonesOf(R: Roads, L: Lanes): Zones {
  const P = L.pieces, CELL = 3.4, key = (x: number, y: number) => Math.floor(x / CELL) * 65536 + Math.floor(y / CELL), cell = new Map<number, number[]>();
  P.forEach((p, k) => { for (let i = 0; i < p.pts.length / 2; i += 2) { const q = key(p.pts[i * 2]!, p.pts[i * 2 + 1]!); (cell.get(q) ?? cell.set(q, []).get(q)!).push(k * 65536 + i); } });
  // pairs that never meet: pieces on different levels, a piece and what follows it within two pieces (one car drives them in turn), and two
  // curves from one lane (they part: the car ahead is the rule there). The two lanes of one road meet where they come too close (something
  // stands beside the road), also at a dead end, where one leads into the other
  const soon = (a: Piece, b: Piece) => a.next.includes(b.id) || a.next.some((t) => P[t]!.next.includes(b.id));
  const both = (a: Piece, b: Piece) => a.kind === "lane" && b.kind === "lane" && R.edges[a.edge]!.rev === b.edge;
  const apart = (a: Piece, b: Piece) => a.level !== b.level || !both(a, b) && (soon(a, b) || soon(b, a) || (a.kind === "turn" && b.kind === "turn" && a.edge === b.edge));
  const cross = new Map<number, [number, number][]>(), same = new Map<number, [number, number][]>(), beside = new Map<number, Set<number>>();
  P.forEach((a, k) => {
    for (let i = 0; i < a.pts.length / 2; i += 2) {
      const x = a.pts[i * 2]!, y = a.pts[i * 2 + 1]!;
      for (let u = -1; u <= 1; u++) for (let w = -1; w <= 1; w++) for (const e of cell.get(key(x + u * CELL, y + w * CELL)) ?? []) {
        const m = Math.floor(e / 65536), j = e % 65536; if (m <= k) continue; const b = P[m]!; if (apart(a, b)) continue;
        const d = Math.hypot(x - b.pts[j * 2]!, y - b.pts[j * 2 + 1]!); if (d > 3.3) continue;
        const da = dirAt(a, i), db = dirAt(b, j), dot = da[0] * db[0] + da[1] * db[1], q = k * 65536 + m, into = dot > 0.5 ? same : cross;
        if (into === same) (beside.get(q) ?? beside.set(q, new Set()).get(q)!).add(i * 65536 + j);
        if (d <= APART) (into.get(q) ?? into.set(q, []).get(q)!).push([i, j]);
      }
    }
  });
  const lumps = (l: [number, number][]) => { const o: { i0: number; i1: number; j0: number; j1: number }[] = []; for (const [i, j] of l) { const c = o.find((c) => i <= c.i1 + 8 && j >= c.j0 - 8 && j <= c.j1 + 8); if (c) { c.i1 = Math.max(c.i1, i); c.j0 = Math.min(c.j0, j); c.j1 = Math.max(c.j1, j); } else o.push({ i0: i, i1: i, j0: j, j1: j }); } return o; };
  const zones: Zone[] = [], onPiece: Zones["onPiece"] = P.map(() => []);
  const add = (k: number, m: number, i0: number, i1: number, j0: number, j1: number) => {
    const a = P[k]!, b = P[m]!, ha = dirAt(a, Math.max(0, i0 - 14)), hb = dirAt(b, Math.max(0, j0 - 14)), dot = ha[0] * hb[0] + ha[1] * hb[1];
    const from = hb[0] * ha[1] - hb[1] * ha[0];   // b's way along a's right hand: below nought, b comes from a's right
    const left = (p: Piece) => p.kind === "turn" && p.bend > 0.4;
    let first: 0 | 1 | -1 = -1;
    if (a.yields !== b.yields && a.edge !== b.edge) first = a.yields ? 1 : 0;
    else if (dot < -0.6) { const la = left(a), lb = left(b); first = la === lb ? -1 : la ? 1 : 0; }
    else if (a.rank !== b.rank) first = a.rank > b.rank ? 0 : 1;
    else if (Math.abs(from) > 0.2) first = from < 0 ? 1 : 0;
    const la = Math.min(a.len, i1 * a.step) - i0 * a.step, lb = Math.min(b.len, j1 * b.step) - j0 * b.step, z: Zone = { id: zones.length, side: [{ piece: k, a: i0 * a.step, long: Math.max(0.5, la) }, { piece: m, a: j0 * b.step, long: Math.max(0.5, lb) }], first };
    zones.push(z); onPiece[k]!.push({ zone: z.id, k: 0, a: z.side[0].a, long: z.side[0].long }); onPiece[m]!.push({ zone: z.id, k: 1, a: z.side[1].a, long: z.side[1].long });
  };
  for (const [q, l] of cross) for (const c of lumps(l)) add(Math.floor(q / 65536), q % 65536, c.i0, c.i1, c.j0, c.j1);
  // two ways side by side meet only where they come together, not where they part (two that begin side by side part, at a narrow fork,
  // unless they lead into the same piece: then it is a narrow merge)
  for (const [q, l] of same) {
    const k = Math.floor(q / 65536), m = q % 65536, has = beside.get(q)!, merge = P[k]!.next.some((x) => P[m]!.next.includes(x));
    for (const c of lumps(l)) { let before = false; for (let u = 8; u <= 9; u++) for (let v = 5; v <= 12; v++) if (has.has(((c.i0 - u * 2) & ~1) * 65536 + ((c.j0 - v * 2) & ~1))) before = true; if (!before && (merge || !(c.i0 < 4 && c.j0 < 4))) add(k, m, c.i0, c.i0 + 20, c.j0, c.j0 + 20); }
  }
  for (const l of onPiece) l.sort((x, y) => x.a - y.a);
  return { zones, onPiece };
}
