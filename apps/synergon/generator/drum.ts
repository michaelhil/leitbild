// A stand or a skirt: one welded drum, foot ring and top ring included, with rounded openings that each have a welded rim.
import type { Kit, Mesh } from "./kit.ts";
import type { Vec2, Vec3 } from "./math.ts";
import { Skin, TAU, type Holes, type Loop, holedRing, holeWalls, polar } from "./skin.ts";

export interface Drum {
  /** Shell radii, outer and inner; ring radii of foot and top ring: outer, inner; heights: foot ring, underside of top ring, top. */
  shell: Vec2; foot: Vec2; top: Vec2; heights: [number, number, number];
  openings: { count: number; width: number; low: number; high: number; corner: number };
  /** The rim round an opening: its width, and the radii it reaches outside and inside. */
  rim: { width: number; out: number; into: number };
  weld: number; edge: number; holes: Holes; seg: number;
  /** Upright lines between two openings (3 if not said): few openings far apart need more to look round. */
  between?: number;
}

export function drum(k: Kit, d: Drum): Mesh {
  const s = new Skin(), [Ro, Ri] = d.shell, [zf, zu, zt] = d.heights, o = d.openings, h = o.high - o.low, zm = (o.high + o.low) / 2, w = d.weld, e = d.edge;
  // The opening's outline grown by g, as [angle, height]: the same points in the same order for every g. Width is a chord at the shell.
  const across = Math.asin(o.width / 2 / Ro) * 2 * Ro, ARC = 6, FLAT = 7;
  const outline = (g: number): Vec2[] => {
    const X = across / 2 + g, Z = h / 2 + g, c = o.corner + g, out: Vec2[] = [];
    ([[X - c, -Z + c, -1], [X - c, Z - c, 0], [-X + c, Z - c, 1], [-X + c, -Z + c, 2]] as const).forEach(([x, z, q], corner) => {
      for (let i = 0; i <= ARC; i++) { const a = ((q + i / ARC) * Math.PI) / 2; out.push([x + c * Math.cos(a), z + c * Math.sin(a)]); }
      if (corner % 2) for (let i = 1; i < FLAT; i++) { const t = i / FLAT; out.push([x + (corner === 1 ? -1 : 1) * t * 2 * (X - c), corner === 1 ? Z : -Z]); }
    });
    return out.map(([x, z]) => [x / Ro, zm + z]);
  };
  const ring = (g: number, r: number, q: number) => s.loop(outline(g).map(([a, z]) => polar(r, a + (q / o.count) * TAU, z)));
  const grown = outline(d.rim.width + w), angles = [...new Set(grown.map((p) => Math.round(p[0] * 1e7) / 1e7))].sort((a, b) => a - b), end = angles.at(-1)!, quarter = TAU / o.count;
  const more = d.between ?? 3, lines = [...angles, ...Array.from({ length: more }, (_, i) => end + ((i + 1) / (more + 1)) * (quarter - 2 * end))];   // upright lines of the drum, one opening's share
  const N = lines.length * o.count, all = (r: number, z: number): Loop => s.loop(Array.from({ length: N }, (_, i) => polar(r, lines[i % lines.length] + Math.floor(i / lines.length) * quarter, z)));
  // the two points of the opening's outline on each upright line that crosses it, the lower one first
  const pair = angles.map((a) => grown.map((p, i) => ({ p, i })).filter(({ p }) => Math.abs(p[0] - a) < 1e-6).sort((x, y) => x.p[1] - y.p[1]).map(({ i }) => i));
  if (pair.some((p) => p.length !== 2)) throw new Error("drum: an upright line must cross the opening's outline twice");
  /** One face of the shell between two heights, the openings left out; `cuts` are the rims' loops on this face. */
  const face = (low: Loop, high: Loop, cuts: Loop[]) => {
    const z = (p: Vec3) => p[2], n = lines.length;
    for (let q = 0; q < o.count; q++) for (let i = 0; i < n; i++) {
      const a = q * n + i, b = (a + 1) % N, on = (l: number, c: Loop) => (l < angles.length ? pair[l].map((v) => c[v]) : []);
      const A = on(i, cuts[q]), B = i + 1 < n ? on(i + 1, cuts[q]) : on(0, cuts[(q + 1) % o.count]);
      if (i + 1 < angles.length) { s.ladder([low[a], A[0]], [low[b], B[0]], z); s.ladder([A[1], high[a]], [B[1], high[b]], z); }
      else s.ladder([low[a], ...A, high[a]], [low[b], ...B, high[b]], z);   // between two openings
    }
  };
  const g = d.rim.width, rims = Array.from({ length: o.count }, (_, q) => {
    const L = [ring(g + w, Ro, q), ring(g, Ro + w, q), ring(g, d.rim.out - e, q), ring(g - e, d.rim.out, q), ring(e, d.rim.out, q), ring(0, d.rim.out - e, q), ring(0, d.rim.into, q), ring(g, d.rim.into, q), ring(g + w, Ri, q)];
    for (let i = 0; i + 1 < L.length; i++) s.strip(L[i], L[i + 1]);
    return [L[0], L.at(-1)!];
  });
  const oLow = all(Ro, zf + w * 2), oHigh = all(Ro, zu - w * 2), iLow = all(Ri, zf + w), iHigh = all(Ri, zu - w);
  face(oLow, oHigh, rims.map((r) => r[0])); face(iLow, iHigh, rims.map((r) => r[1]));
  // outside, from the shell down to the foot's lower face and up to the top face
  const footOut = [oLow, all(d.foot[0] - e, zf), all(d.foot[0], zf - e), all(d.foot[0], e), all(d.foot[0] - e, 0)], topOut = [oHigh, all(d.top[0] - e, zu), all(d.top[0], zu + e), all(d.top[0], zt - e), all(d.top[0] - e, zt)];
  const topIn = [topOut.at(-1)!, all(d.top[1] + e, zt), all(d.top[1], zt - e), all(d.top[1], zu), all(Ri - w, zu), iHigh];
  for (const L of [footOut, topOut, topIn]) for (let i = 0; i + 1 < L.length; i++) s.strip(L[i], L[i + 1]);
  // the foot: its two faces carry the stud holes, so they change from the drum's upright lines to an even division
  const seg = d.seg, inner = [s.circle(d.foot[1], 0, seg), s.circle(d.foot[1], zf - e, seg), s.circle(d.foot[1] + e, zf, seg)];
  s.strip(inner[0], inner[1]); s.strip(inner[1], inner[2]);
  const upIn = all(Ri - w, zf), upper = s.circle(Ri - 3 * w, zf, seg), lower = s.circle(d.foot[0] - e - w, 0, seg);
  s.strip(iLow, upIn); s.zip(upIn, upper); s.zip(footOut.at(-1)!, lower);
  holeWalls(s, holedRing(s, inner[2], upper, zf, d.holes), holedRing(s, inner[0], lower, 0, d.holes));
  return s.solid(k);
}
