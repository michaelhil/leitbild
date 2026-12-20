// Soft and bent things of the stretcher: a section drawn along a line (belts, piping), a bed of sections that fold, cushions that meet
// on the line halving each fold, a pillow. No sizes in here; every function returns closed solids.
import { shade, type Mesh } from "../../../../generator/kit.ts";
import { dense, softRect } from "../../../../generator/panels.ts";
import { add, cross, dot, mul, norm, sub, type Vec2, type Vec3 } from "../../../../generator/math.ts";

const range = (n: number) => [...Array(n).keys()];

/** A section drawn along a line. Its first number runs along `side` (never parallel to the line), its second along side × line. */
export function drawn(section: Vec2[], path: Vec3[], side: Vec3, o: { closed?: boolean; crease?: number } = {}): Mesh {
  const n = path.length, m = section.length, tris: number[] = [];
  const pts = path.flatMap((p, i) => {
    const t = norm(sub(path[o.closed ? (i + 1) % n : Math.min(i + 1, n - 1)], path[o.closed ? (i + n - 1) % n : Math.max(i - 1, 0)])), u = norm(sub(side, mul(t, dot(side, t)))), v = cross(u, t);
    return section.map(([a, b]): Vec3 => add(p, add(mul(u, a), mul(v, b))));
  });
  for (let i = 0; i < (o.closed ? n : n - 1); i++) for (let k = 0; k < m; k++) { const l = (k + 1) % m, j = (i + 1) % n; tris.push(i * m + k, i * m + l, j * m + l, i * m + k, j * m + l, j * m + k); }
  if (!o.closed) for (let k = 1; k + 1 < m; k++) tris.push(0, k + 1, k, (n - 1) * m, (n - 1) * m + k, (n - 1) * m + k + 1);
  return shade(pts, tris, { orient: true, crease: o.crease });
}

/** One section of the bed. `at(s, y, h)`: s along it from its lower end, y to the left, h over its plate; `cut` is how much s its end
 *  loses for each metre of h where it meets its neighbour. */
export interface Section { long: number; angle: number; along: Vec3; at: (s: number, y: number, h: number) => Vec3 }
/** The sections between the points [x, z] of a folded line, foot to head. */
export function bed(line: Vec2[]): Section[] {
  const angle = line.slice(1).map((p, i) => Math.atan2(p[1] - line[i][1], p[0] - line[i][0])), cut = line.map((_, i) => (i && i < angle.length ? Math.tan((angle[i] - angle[i - 1]) / 2) : 0));
  return angle.map((a, i) => {
    const [x, z] = line[i], long = Math.hypot(line[i + 1][0] - x, line[i + 1][1] - z), c = Math.cos(a), d = Math.sin(a);
    return { long, angle: a, along: [c, 0, d], at: (s, y, h) => { const t = s + h * (cut[i] * (1 - s / long) - (cut[i + 1] * s) / long); return [x + t * c - h * d, y, z + t * d + h * c]; } };
  });
}

export interface Cushion { mesh: Mesh; /** The line of its piping. */ edge: Vec3[]; /** Height of its top at (s, y). */ top: (s: number, y: number) => number }
/** A cushion on a section: round edges, corners rounded by `corners` at its two ends, its top swelling between the `seams` welded across it. */
export function cushion(on: Section, o: { thick: number; half: number; edge: number; swell: number; gap: number; corners: Vec2; seams: number[]; weld: Vec2 }): Cushion {
  const k = 2, turn = Math.PI / 2, from = o.gap, to = on.long - o.gap, stops = [from, ...o.seams, to];
  const inset = (r: number, d: number) => (d >= r ? 0 : r - Math.sqrt(r * r - (r - d) ** 2)), bulge = (s: number) => { const i = Math.max(1, stops.findIndex((q) => q >= s)), a = stops[i - 1], b = stops[i] ?? to; return Math.sin((Math.PI * Math.max(0, Math.min(1, (s - a) / (b - a))))); };
  const rounding = (r: number) => { const n = r > o.edge ? 6 : 3; return range(n + 1).map((i) => r * (1 - Math.cos((turn * i) / n))); }, [r0, r1] = o.corners.map((r) => Math.max(r, o.edge));
  const stations = [...rounding(r0).map((d) => from + d), ...rounding(r1).map((d) => to - d)].map((s) => ({ s, weld: 0 }));
  for (const q of o.seams) stations.push({ s: q - o.weld[0], weld: 0 }, { s: q, weld: 1 }, { s: q + o.weld[0], weld: 0 });
  stops.slice(1).forEach((b, i) => stations.push({ s: (stops[i] + b) / 2, weld: 0 }));
  stations.sort((a, b) => a.s - b.s);
  const shape = (s: number, weld: number) => { const d = weld * o.weld[1], low = Math.max(inset(o.edge, s - from), inset(o.edge, to - s)); return { w: o.half - Math.max(inset(r0, s - from), inset(r1, to - s)) , z0: low, z1: o.thick - low - d, r: o.edge - low / 2 }; };
  const rings = stations.map(({ s, weld }) => {
    const { w, z0, z1, r } = shape(s, weld), corner = (y: number, z: number, a: number, k: number) => range(k + 1).map((i): Vec2 => [y + r * Math.cos(a + (turn * i) / k), z + r * Math.sin(a + (turn * i) / k)]);
    const crown = [1, 0, -1].map((u): Vec2 => [(u * (w - r)) / 2, z1 + (o.swell * bulge(s) * (4 - u * u)) / 4]);
    return [...corner(r - w, z0 + r, -2 * turn, 1), ...corner(w - r, z0 + r, -turn, 1), ...corner(w - r, z1 - r, 0, k), ...crown, ...corner(r - w, z1 - r, turn, k)].map(([y, h]) => on.at(s, y, h));
  });
  const m = rings[0].length, tris: number[] = [], left = 5, right = m - k;
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < m; j++) { const l = (j + 1) % m; tris.push(i * m + j, i * m + l, (i + 1) * m + l, i * m + j, (i + 1) * m + l, (i + 1) * m + j); }
  for (let j = 1; j + 1 < m; j++) tris.push(0, j + 1, j, (rings.length - 1) * m, (rings.length - 1) * m + j, (rings.length - 1) * m + j + 1);
  const whole = rings.filter((_, i) => !stations[i].weld);
  return { mesh: shade(rings.flat(), tris, { orient: true }), edge: [...whole.map((r) => r[left]), ...whole.map((r) => r[right]).reverse()], top: (s, y) => { const { w, z1, r } = shape(s, 0), u = Math.min(1, Math.abs(y) / (w - r)); return z1 + o.swell * bulge(s) * (1 - u * u); } };
}

/** A pillow lying on z = 0, x along `long`: its outline, again and again nearer to its middle and higher. `shape` ends in the middle of its top. */
export function pillow([long, wide, high, corner, , , step]: number[], shape: Vec2[]): Mesh {
  const line = dense(softRect(-long / 2, -wide / 2, long / 2, wide / 2, corner, 4), step), n = line.length, tris: number[] = [], loops = shape.slice(0, -1);
  const pts = loops.flatMap(([inward, up]) => line.map(([x, y]): Vec3 => [x * (1 - inward), y * (1 - inward), up * high])), low = pts.push([0, 0, 0]) - 1, top = pts.push([0, 0, shape.at(-1)![1] * high]) - 1, last = (loops.length - 1) * n;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; for (let k = 0; k < last; k += n) tris.push(k + i, k + j, k + n + j, k + i, k + n + j, k + n + i); tris.push(low, j, i, top, last + i, last + j); }
  return shade(pts, tris, { orient: true, crease: 70 });
}
