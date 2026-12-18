// Cuts rings down to a box without moving anything inside it. An edge that touches the box keeps both its true ends, wherever they lie;
// the rest of the ring is led round along the box's own sides. So whatever is worked out inside the box from the cut ring comes out as from
// the whole one, to the last digit, and two neighbouring boxes agree along their seam. All numbers are whole (centimetres).
export type Ring = number[];   // e, n, e, n, ... ; not closed (the last point joins the first)
export interface Box { w: number; s: number; e: number; n: number }
const touches = (b: Box, x0: number, y0: number, x1: number, y1: number) => {
  if (x0 < b.w && x1 < b.w || x0 > b.e && x1 > b.e || y0 < b.s && y1 < b.s || y0 > b.n && y1 > b.n) return false;
  if (x0 >= b.w && x0 <= b.e && y0 >= b.s && y0 <= b.n || x1 >= b.w && x1 <= b.e && y1 >= b.s && y1 <= b.n) return true;
  const side = (x: number, y: number) => Math.sign((x1 - x0) * (y - y0) - (y1 - y0) * (x - x0)), k = side(b.w, b.s);
  return k === 0 || side(b.e, b.s) !== k || side(b.e, b.n) !== k || side(b.w, b.n) !== k;
};
/** `step`: the points led along the box's sides lie on whole steps too; the box's own sides must. */
export function cut(r: Ring, b: Box, step = 1): Ring | undefined {
  const n = r.length / 2, out: Ring = [], soft: boolean[] = []; let w = Infinity, s = Infinity, e = -Infinity, t = -Infinity, hard = false;
  for (let i = 0; i < r.length; i += 2) { const x = r[i]!, y = r[i + 1]!; if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > t) t = y; }
  if (w > b.e || e < b.w || s > b.n || t < b.s) return undefined; if (w >= b.w && e <= b.e && s >= b.s && t <= b.n) return r;
  const cx = (x: number) => x < b.w ? b.w : x > b.e ? b.e : x, cy = (y: number) => y < b.s ? b.s : y > b.n ? b.n : y;
  const add = (x: number, y: number, led: boolean) => { const m = soft.length; if (m && out[m * 2 - 2] === x && out[m * 2 - 1] === y) { if (!led) soft[m - 1] = false; return; }
    // three led points on one side of the box: the middle one says nothing
    if (led && m > 1 && soft[m - 1] && soft[m - 2] && (out[m * 2 - 2] === x && out[m * 2 - 4] === x && (x === b.w || x === b.e) || out[m * 2 - 1] === y && out[m * 2 - 3] === y && (y === b.s || y === b.n))) { out[m * 2 - 2] = x; out[m * 2 - 1] = y; if (out[m * 2 - 4] === x && out[m * 2 - 3] === y) { out.length -= 2; soft.length--; } return; }
    out.push(x, y); soft.push(led); };
  for (let i = 0; i < n; i++) { const k = (i + 1) % n, x0 = r[i * 2]!, y0 = r[i * 2 + 1]!, x1 = r[k * 2]!, y1 = r[k * 2 + 1]!;
    if (touches(b, x0, y0, x1, y1)) { add(x0, y0, false); add(x1, y1, false); hard = true; continue; }
    // an edge outside: where it crosses the four lines of the box, its way round can turn
    const dx = x1 - x0, dy = y1 - y0, ts: number[] = []; for (const [p, d, q] of [[x0, dx, b.w], [x0, dx, b.e], [y0, dy, b.s], [y0, dy, b.n]] as const) if (d) { const u = (q - p) / d; if (u > 0 && u < 1) ts.push(u); } ts.sort((p, q) => p - q);
    add(cx(x0), cy(y0), true); for (const u of ts) add(Math.round(cx(x0 + dx * u) / step) * step, Math.round(cy(y0 + dy * u) / step) * step, true); add(cx(x1), cy(y1), true); }
  if (!hard) { let a = 0; for (let i = 0, j = out.length - 2; i < out.length; j = i, i += 2) a += out[j]! * out[i + 1]! - out[i]! * out[j + 1]!; if (Math.abs(a) < (b.e - b.w) * (b.n - b.s)) return undefined; return [b.w, b.s, b.e, b.s, b.e, b.n, b.w, b.n]; }
  // a ring that comes back along the box to where it began does not say its first point twice (the shut ring's last side would be nothing)
  if (out.length > 4 && out[0] === out[out.length - 2] && out[1] === out[out.length - 1]) out.length -= 2;
  return out.length > 4 ? out : undefined;
}
/** Hands every square of a grid (its box widened by `halo`) the part of these rings that reaches it. Halves the field again and again, so that a ring of a hundred thousand points is not read once for every square. */
/** Whether a ring's outline crosses itself: two of its sides that share no corner pass through each other (touching is not crossing). Exact, in
 * whole numbers; rings of more than 64 points are looked at through a grid of about one side to a cell. */
export function crosses(r: ArrayLike<number>): boolean {
  const n = r.length / 2; if (n < 4) return false; const X = (k: number) => r[(k % n) * 2]!, Y = (k: number) => r[(k % n) * 2 + 1]!, side = (ax: number, ay: number, bx: number, by: number, x: number, y: number) => Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax));
  const meet = (p: number, q: number) => { const ax = X(p), ay = Y(p), bx = X(p + 1), by = Y(p + 1), cx = X(q), cy = Y(q), dx = X(q + 1), dy = Y(q + 1); return side(ax, ay, bx, by, cx, cy) * side(ax, ay, bx, by, dx, dy) < 0 && side(cx, cy, dx, dy, ax, ay) * side(cx, cy, dx, dy, bx, by) < 0; };
  if (n <= 64) { for (let p = 0; p < n; p++) for (let q = p + 2; q < n; q++) if (meet(p, q)) return true; return false; }
  let w = Infinity, s = Infinity, e = -Infinity, no = -Infinity; for (let k = 0; k < n; k++) { w = Math.min(w, X(k)); e = Math.max(e, X(k)); s = Math.min(s, Y(k)); no = Math.max(no, Y(k)); }
  const B = Math.max(1, Math.sqrt((e - w + 1) * (no - s + 1) / n)), across = Math.floor((e - w) / B) + 1, bins = new Map<number, number[]>();
  for (let p = 0; p < n; p++) { const x0 = Math.floor((Math.min(X(p), X(p + 1)) - w) / B), x1 = Math.floor((Math.max(X(p), X(p + 1)) - w) / B), y0 = Math.floor((Math.min(Y(p), Y(p + 1)) - s) / B), y1 = Math.floor((Math.max(Y(p), Y(p + 1)) - s) / B);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const key = y * across + x, l = bins.get(key); if (!l) { bins.set(key, [p]); continue; } for (const q of l) if (meet(p, q)) return true; l.push(p); } }
  return false;
}
export function share(rings: Ring[], side: number, halo: number, give: (i: number, j: number, rings: Ring[]) => void, step = 1, within?: { i0: number; i1: number; j0: number; j1: number }) {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity; for (const r of rings) for (let k = 0; k < r.length; k += 2) { w = Math.min(w, r[k]!); e = Math.max(e, r[k]!); s = Math.min(s, r[k + 1]!); n = Math.max(n, r[k + 1]!); }
  const go = (rs: Ring[], i0: number, i1: number, j0: number, j1: number) => { if (i0 >= i1 || j0 >= j1) return; const b = { w: i0 * side - halo, s: j0 * side - halo, e: i1 * side + halo, n: j1 * side + halo }, part = rs.map((r) => cut(r, b, step)).filter((r) => r) as Ring[]; if (!part.length) return;
    if (i1 - i0 === 1 && j1 - j0 === 1) return give(i0, j0, part); if (i1 - i0 >= j1 - j0) { const m = (i0 + i1) >> 1; go(part, i0, m, j0, j1); go(part, m, i1, j0, j1); } else { const m = (j0 + j1) >> 1; go(part, i0, i1, j0, m); go(part, i0, i1, m, j1); } };
  go(rings, Math.max(within?.i0 ?? -Infinity, Math.floor((w - halo) / side)), Math.min(within?.i1 ?? Infinity, Math.floor((e + halo) / side) + 1), Math.max(within?.j0 ?? -Infinity, Math.floor((s - halo) / side)), Math.min(within?.j1 ?? Infinity, Math.floor((n + halo) / side) + 1));
}
