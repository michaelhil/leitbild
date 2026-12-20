// A cast body: a turned surface with branches (nozzles, feet) growing out of it through smooth blends, as one skin.
// Where a branch leaves, a patch of the turned grid is left out; loops of points run from the patch's edge to the branch's
// own section and are drawn onto the smooth union of the two shapes, which gives the blend a casting has.
import type { Vec2, Vec3 } from "./math.ts";
import { Skin, TAU, type Loop, polar, mix } from "./skin.ts";

/** Signed distance to a closed polygon, negative inside. */
export function polygonDistance(poly: Vec2[]): (x: number, y: number) => number {
  // each side once, in plain numbers (where it begins, how it runs, its length squared, where it ends): a cast body asks this millions of times
  const n = poly.length, S = new Float64Array(n * 6); for (let i = 0, j = n - 1; i < n; j = i++) { const [ax, ay] = poly[j]!, [bx, by] = poly[i]!, ex = bx - ax, ey = by - ay; S.set([ax, ay, ex, ey, ex * ex + ey * ey, by], i * 6); }
  return (x, y) => {
    let d = Infinity, inside = false;
    for (let i = 0; i < S.length; i += 6) {
      const ay = S[i + 1]!, ex = S[i + 2]!, ey = S[i + 3]!, l = S[i + 4]!, by = S[i + 5]!, u = x - S[i]!, v = y - ay, s = u * ex + v * ey, t = l > 0 ? s <= 0 ? 0 : s >= l ? 1 : s / l : 0, p = u - ex * t, q = v - ey * t, e = p * p + q * q;
      if (e < d) d = e;
      if (ay > y !== by > y && x < S[i]! + (v / (by - ay)) * ex) inside = !inside;
    }
    return inside ? -Math.sqrt(d) : Math.sqrt(d);
  };
}

/** One branch, along the horizontal direction `azimuth` (a multiple of the grid's step). */
export interface Branch {
  azimuth: number;
  /** Half width of the patch in grid steps, and its first and last row. */
  half: number; rows: [number, number];
  /** Width of the blend, and how many loops are drawn across it. */
  blend: number; between: number;
  /** Distance from the branch's surface at (out, across, height). */
  distance: (u: number, t: number, z: number) => number;
  /** The branch's own loops from just outside the blend to its end, for a patch edge of `n` points with the given sides. */
  loops: (n: number, sides: [number, number], lead: number) => [number, number, number][][];
}
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - (h * h * k) / 4; };

/** Adds the surface to the skin; rows run along `profile` (a piece of the half section `body`, if that goes on). Gives back the first and last row and each branch's end loop. */
export function cast(s: Skin, profile: Vec2[], seg: number, branches: Branch[], opts: { body?: Vec2[] } = {}): { first: Loop; last: Loop; ends: Loop[] } {
  const line = opts.body ?? profile, body = polygonDistance([...line, [0, line.at(-1)![1]], [0, line[0][1]]]);
  const field = (p: Vec3) => branches.reduce((d, b) => { const c = Math.cos(b.azimuth), n = Math.sin(b.azimuth), u = p[0] * c + p[1] * n; return u > 0 ? smin(d, b.distance(u, p[1] * c - p[0] * n, p[2]), b.blend) : d; }, body(Math.hypot(p[0], p[1]), p[2]));
  const draw = (p: Vec3): Vec3 => {
    let q = p; const e = 1e-4;
    for (let i = 0; i < 4; i++) {
      const f = field(q); if (Math.abs(f) < 1e-6) break;
      const g = [0, 1, 2].map((a) => { const hi = [...q] as Vec3, lo = [...q] as Vec3; hi[a] += e; lo[a] -= e; return (field(hi) - field(lo)) / (2 * e); }), l = g[0] ** 2 + g[1] ** 2 + g[2] ** 2;
      if (l < 1e-6) break;
      q = q.map((v, a) => v - (f * g[a]) / l) as Vec3;
    }
    return q;
  };
  const M = profile.length;
  const row = profile.map(([r, z], j) => s.loop(Array.from({ length: seg }, (_, i) => { const p = polar(r, (i / seg) * TAU, z); return j === 0 || j === M - 1 ? p : draw(p); })));
  const at = (i: number, j: number) => row[j][((i % seg) + seg) % seg], mid = branches.map((b) => Math.round((b.azimuth / TAU) * seg));
  for (let j = 0; j + 1 < M; j++) for (let i = 0; i < seg; i++) {
    if (branches.some((b, q) => j >= b.rows[0] && j < b.rows[1] && (((i - mid[q] + b.half) % seg) + seg) % seg < 2 * b.half)) continue;
    s.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
  }
  const ends = branches.map((b, q) => {
    const [j0, j1] = b.rows, w = b.half, c = Math.cos(b.azimuth), n = Math.sin(b.azimuth), edge: Loop = [];
    for (let i = -w; i < w; i++) edge.push(at(mid[q] + i, j1)); for (let j = j1; j > j0; j--) edge.push(at(mid[q] + w, j));   // low side, up,
    for (let i = w; i > -w; i--) edge.push(at(mid[q] + i, j0)); for (let j = j0; j < j1; j++) edge.push(at(mid[q] - w, j));   // back, down
    const N = edge.length, zc = (s.pts[edge[0]][2] + s.pts[at(mid[q], j0)][2]) / 2, first = s.pts[edge[0]], lead = Math.atan2(first[2] - zc, first[1] * c - first[0] * n);
    const own = b.loops(N, [2 * w, j1 - j0], lead).map((l) => l.map(([u, t, z]): Vec3 => [u * c - t * n, u * n + t * c, z]));
    const K = b.between, from = edge.map((i) => s.pts[i]);
    let mids = Array.from({ length: K }, (_, m) => from.map((p, i) => draw(p.map((v, a) => mix(v, own[0][i][a], (m + 1) / (K + 1))) as Vec3)));
    for (let pass = 0; pass < 30; pass++) {
      const all = [from, ...mids, own[0]];
      mids = mids.map((l, m) => l.map((p, i) => { const nb = [all[m][i], all[m + 2][i], l[(i + 1) % N], l[(i + N - 1) % N]]; return draw(p.map((v, a) => v / 2 + (nb[0][a] + nb[1][a] + nb[2][a] + nb[3][a]) / 8) as Vec3); }));
    }
    const loops = [edge, ...mids.map((l) => s.loop(l)), ...own.map((l) => s.loop(l))];
    for (let m = 0; m + 1 < loops.length; m++) s.strip(loops[m], loops[m + 1]);
    return loops.at(-1)!;
  });
  return { first: row[0], last: row[M - 1], ends };
}

/** A round branch: `radius` by distance from the axis (for the blend), and its own rings, `[[out, radius], ...]`. */
export function roundBranch(azimuth: number, z0: number, radius: (u: number) => number, rings: Vec2[], o: { half: number; rows: [number, number]; blend: number; between: number }): Branch {
  return { azimuth, ...o, distance: (u, t, z) => Math.hypot(t, z - z0) - radius(u), loops: (n, _, lead) => rings.map(([u, q]) => Array.from({ length: n }, (_, i) => { const a = lead + (i / n) * TAU; return [u, q * Math.cos(a), z0 + q * Math.sin(a)]; })) };
}

/** A block-shaped branch (a foot): `top` and `bottom(u)` heights, corners rounded; `rings` lists [out, inset] of its loops. */
export function blockBranch(azimuth: number, width: number, top: number, bottom: (u: number) => number, corner: number, rings: Vec2[], o: { half: number; rows: [number, number]; blend: number; between: number }): Branch {
  return {
    azimuth, ...o,
    distance: (u, t, z) => { const b = bottom(u), h = (top - b) / 2, x = Math.abs(t) - width / 2 + corner, y = Math.abs(z - b - h) - h + corner; return Math.hypot(Math.max(x, 0), Math.max(y, 0)) + Math.min(Math.max(x, y), 0) - corner; },
    loops: (_, [across, up]) => rings.map(([u, inset]) => {
      const b = bottom(u) + inset, w = width / 2 - inset, h = (top - inset - b) / 2, c = Math.max(corner - inset, corner / 4), out: [number, number, number][] = [];
      // each side from the middle of one corner arc to the middle of the next: two steps of arc, the straight, two steps of arc
      [across, up, across, up].forEach((n, side) => {
        const L = side % 2 ? h : w, D = side % 2 ? w : h, turn = (side * Math.PI) / 2;
        for (let i = 0; i < n; i++) {
          const e = Math.min(i, n - i), a = Math.PI / 4 - (Math.min(e, 2) * Math.PI) / 8, sg = i <= n - i ? -1 : 1;
          const along = e <= 2 ? sg * (L - c + c * Math.sin(a)) : mix(-(L - c), L - c, (i - 2) / (n - 4)), off = -(D - c) - c * Math.cos(Math.min(e, 2) === 2 ? 0 : a);
          out.push([u, along * Math.cos(turn) - off * Math.sin(turn), b + h + along * Math.sin(turn) + off * Math.cos(turn)]);
        }
      });
      return out;
    }),
  };
}
