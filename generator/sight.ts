// What is in sight through an opening: for each piece of work in a model's spec ([work]), which of its points eyes at the outer face of
// each opening see, at every height; and how high something of the model fills the place where a person would stand there. Lines of sight against the model's own triangles, without the parts that come out before the one
// worked on (the order of [ways]). The eyes are at the middle of the opening: nobody moves the head sideways.
// And whether what the spec says of openings and points is where the model has them (misplaced, for tools/check.ts).
import type { Manifest, ManifestWork } from "../shared/manifest.ts";
import type { Vec3 } from "../shared/math.ts";
import { scene } from "../tools/clearance.ts";

type Tri = [Vec3, Vec3, Vec3];
interface Solid { tris: Tri[]; min: Vec3; max: Vec3 }
const STEP = 0.01, ABOVE = 0.15;
/** A line ends this far before its point: what the point lies on is not in its way. */
const SHORT = 0.012;
/** How far the spec's openings and points may be from the model's. */
const OFF = 0.015;

const load = (buildDir: string, asset: string) => {
  const { manifest, rest } = scene(buildDir, asset) as unknown as { manifest: Manifest; rest: Map<string, { part: Solid }> }, above = new Map(manifest.components.map((c) => [c.id, c.parent]));
  const under = (id: string | null | undefined, node: string): boolean => !!id && (id === node || under(above.get(id), node));
  return { manifest, parts: [...rest].map(([id, { part }]) => ({ part, of: (node: string) => under(id, node) })) };
};
/** Whether a straight line from one point to another meets any of the triangles, that end `SHORT` of the way there left out. */
function lines(tris: Iterable<Tri>) {
  // one flat list: corner, two sides
  const flat: number[] = []; for (const [a, b, c] of tris) flat.push(...a, b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2]);
  const t = Float64Array.from(flat);
  return (from: Vec3, to: Vec3): boolean => {
    const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2], end = 1 - SHORT / Math.hypot(dx, dy, dz);
    for (let i = 0; i < t.length; i += 9) {
      const e1x = t[i + 3]!, e1y = t[i + 4]!, e1z = t[i + 5]!, e2x = t[i + 6]!, e2y = t[i + 7]!, e2z = t[i + 8]!, px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
      if (det < 1e-12 && det > -1e-12) continue;
      const sx = from[0] - t[i]!, sy = from[1] - t[i + 1]!, sz = from[2] - t[i + 2]!, u = (sx * px + sy * py + sz * pz) / det; if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) / det; if (v < 0 || u + v > 1) continue;
      const at = (e2x * qx + e2y * qy + e2z * qz) / det; if (at > 0 && at < end) return true;
    }
    return false;
  };
}
/** A point `r` from the axis and `v` beside the middle of opening `k`. */
const before = (count: number, k: number, r: number, z: number, v = 0): Vec3 => { const a = k / count * 2 * Math.PI; return [r * Math.cos(a) - v * Math.sin(a), r * Math.sin(a) + v * Math.cos(a), z]; };

/** Where somebody stands in front of an opening: this far out from the wall, and this far to each side (metres). */
const OUT = [0.03, 0.30] as const, SIDE = 0.20;
/** How high these triangles come in the standing place of opening `k`, below its lower edge; minus infinity where nothing does. */
function filled(tris: Iterable<Tri>, o: ManifestWork["opening"], k: number): number {
  const a = k / o.count * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); let top = -Infinity;
  // each triangle cut off at the sides of the place, one after the other: `at` is above 0 inside
  const sides: ((p: Vec3) => number)[] = [(p) => p[0] - o.outer - OUT[0], (p) => o.outer + OUT[1] - p[0], (p) => p[1] + SIDE, (p) => SIDE - p[1], (p) => o.low - p[2]];
  for (const t of tris) {
    let poly = t.map(([x, y, z]): Vec3 => [x * c + y * s, y * c - x * s, z]);
    for (const at of sides) { poly = poly.flatMap((p, i) => { const q = poly[(i + 1) % poly.length]!, d = at(p), e = at(q), f = d / (d - e); return [...(d >= 0 ? [p] : []), ...(d >= 0 !== e >= 0 ? [[0, 1, 2].map((m) => p[m]! + (q[m]! - p[m]!) * f) as Vec3] : [])]; }); if (!poly.length) break; }
    for (const p of poly) top = Math.max(top, p[2]);
  }
  return top;
}

export function sighted(work: readonly Omit<ManifestWork, "sight">[], buildDir: string, asset: string): ManifestWork[] {
  const { manifest, parts } = load(buildDir, asset);
  return work.map((w) => {
    const ways = manifest.ways ?? [], gone = ways.slice(0, Math.max(0, ways.findIndex((x) => x.node === w.node))), { opening: o, points } = w;
    const lo: Vec3 = [-o.outer, -o.outer, Math.min(...points.map((p) => p[2]))], hi: Vec3 = [o.outer, o.outer, o.high + ABOVE], near = (a: Vec3, b: Vec3) => a.every((x, k) => x <= hi[k]! && b[k]! >= lo[k]!);
    const there = parts.filter((p) => !gone.some((g) => p.of(g.node))), blocked = lines(there.filter((p) => near(p.part.min, p.part.max)).flatMap((p) => p.part.tris)
      .filter((t) => near([0, 1, 2].map((k) => Math.min(...t.map((q) => q[k]!))) as Vec3, [0, 1, 2].map((k) => Math.max(...t.map((q) => q[k]!))) as Vec3)));
    const from = Math.round((o.low - ABOVE) / STEP) * STEP, rows = Math.round((o.high + ABOVE - from) / STEP) + 1;
    const through = Array.from({ length: o.count }, (_, k) => Array.from({ length: rows }, (_, i) => points.reduce((bits, p, n) => blocked(before(o.count, k, o.outer + 0.005, from + i * STEP), p) ? bits : bits | 1 << n, 0)));
    const solid = there.flatMap((p) => p.part.tris), stand = Array.from({ length: o.count }, (_, k) => Math.max(o.low - 10, Math.round(filled(solid, o, k) * 1000) / 1000));
    return { ...w, sight: { from: Math.round(from * 1000) / 1000, step: STEP, through, stand } };
  });
}

/** What is not where the model has it: each opening is open just inside its edges and closed just outside them, and each point lies on its part. */
export function misplaced(work: readonly ManifestWork[], buildDir: string, asset: string): string[] {
  const { parts } = load(buildDir, asset), out: string[] = [], tris = (node: string) => parts.filter((p) => p.of(node)).flatMap((p) => p.part.tris);
  for (const w of work) {
    const o = w.opening, hit = lines(tris(o.node)), mid = (o.low + o.high) / 2, on = lines(tris(w.node));
    for (let k = 0; k < o.count; k++) for (const [edge, z, v] of [["lower edge", o.low, 0], ["upper edge", o.high, 0], ["side", mid, o.width / 2], ["other side", mid, -o.width / 2]] as const) for (const side of [-1, 1]) {
      const inward = edge === "lower edge" ? 1 : edge === "upper edge" ? -1 : 0, zz = z + side * inward * OFF, vv = v - side * Math.sign(v) * OFF, wall = hit(before(o.count, k, o.outer + 0.05, zz, vv), before(o.count, k, o.inner - 0.05, zz, vv));
      if (wall === (side > 0)) out.push(`${w.id}: the ${edge} of opening ${k + 1} is not within ${OFF * 1000} mm of where the spec has it`);
    }
    for (const [n, [x, y, z]] of w.points.entries()) if (!on([x, y, z + OFF], [x, y, z - OFF - SHORT])) out.push(`${w.id}: point ${n + 1} is not on top of ${w.node}`);
  }
  return [...new Set(out)];
}
