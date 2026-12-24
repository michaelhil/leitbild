// The boat's form, said once: where a point of the hull lies, how thick its shell is, how wide the boat is inside at a height, and how its aft end leans.
// A half-section is a line of [y, z] on the port side, from the sheer down to the keel on the middle line. Heights are above the water.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";

/** A smooth curve through points (x growing) that never swings beyond them. */
export function curve(points: readonly (readonly number[])[], of = 1): (x: number) => number {
  const X = points.map((p) => p[0]!), Y = points.map((p) => p[of]!), n = X.length, d = X.slice(1).map((x, i) => (Y[i + 1]! - Y[i]!) / (x - X[i]!));
  const m = Y.map((_, i) => i === 0 ? d[0]! : i === n - 1 ? d[n - 2]! : d[i - 1]! * d[i]! <= 0 ? 0 : 2 / (1 / d[i - 1]! + 1 / d[i]!));
  return (x) => {
    if (x <= X[0]!) return Y[0]!; if (x >= X[n - 1]!) return Y[n - 1]!; let i = 0; while (X[i + 1]! < x) i++;
    const h = X[i + 1]! - X[i]!, t = (x - X[i]!) / h, u = 1 - t; return Y[i]! * (1 + 2 * t) * u * u + h * m[i]! * t * u * u + Y[i + 1]! * t * t * (3 - 2 * t) - h * m[i + 1]! * t * t * u;
  };
}
const smooth = (t: number) => { const q = Math.max(0, Math.min(1, t)); return q * q * (3 - 2 * q); };
/** A line of the port half, `t` inside it: cut level with its first point and on the middle line at its last. */
function inset(o: Vec2[], t: number): Vec2[] {
  const n = o.slice(1).map((p, i): Vec2 => { const dy = p[0] - o[i]![0], dz = p[1] - o[i]![1], len = Math.hypot(dy, dz); return [dz / len, -dy / len]; }), end = o.length - 1;
  return o.map((p, i): Vec2 => {
    if (i === 0) { const m = n[0]!, dy = o[1]![0] - p[0], dz = o[1]![1] - p[1], s = -t * m[1] / dz; return [p[0] + t * m[0] + s * dy, p[1]]; }
    if (i === end) { const m = n[end - 1]!, dy = p[0] - o[end - 1]![0], dz = p[1] - o[end - 1]![1], s = -(p[0] + t * m[0]) / dy; return [0, p[1] + t * m[1] + s * dz]; }
    const a = n[i - 1]!, b = n[i]!, k = t / (1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k];
  });
}

export type Form = ReturnType<typeof draw>;
const drawn = new WeakMap<Ctx["p"], Form>();
export function form(c: Ctx): Form { let f = drawn.get(c.p); if (!f) drawn.set(c.p, f = draw(c)); return f; }

function draw(c: Ctx) {
  const l = (key: string) => c.arr(key) as number[][], a = (key: string) => c.arr(key) as number[], { kit } = c;
  const stations = a("fine.stations"), rows = a("fine.topside"), [thin, step] = a("fine.stem") as Vec2, deep = c.p("hull.draught"), stem = stations.at(-1)!, aft = stations[0]!;
  if (aft !== c.p("hull.transom")) throw new Error(`open-motor-boat: the first station (${aft}) is not the transom (${c.p("hull.transom")})`);
  const above = (key: string) => { const f = curve(l(key)); return (x: number) => f(x) - deep; };
  const half = curve(l("hull.sheer_half")), chineHalf = curve(l("hull.chine_half")), flare = curve(l("hull.flare")), sheerHigh = above("hull.sheer_high"), chineHigh = above("hull.chine_high"), keel = above("hull.keel");
  const flat = c.p("hull.chine_flat"), wall = c.p("hull.wall"), cap = (c.arr("deck.shell") as number[])[0]!;
  /** The outside at x. */
  const outer = (x: number): Vec2[] => { const ys = half(x), zs = sheerHigh(x), yc = Math.min(chineHalf(x), ys), zc = chineHigh(x), p = flare(x); return [[ys, zs], ...rows.map((v): Vec2 => [yc + (ys - yc) * v ** p, zc + (zs - zc) * v]), [yc, zc], [yc - Math.min(flat, yc / 3), zc], [0, keel(x)]]; };
  /** The inside of the shell at x. At the stem the shell is full but for a sliver, so that the stem is closed. */
  const inner = (x: number): Vec2[] => { const o = outer(x); return x >= stem ? o.map((_, k): Vec2 => [thin * (1 - k / (o.length - 1)), o[0]![1] - k * step]) : inset(o, Math.min(wall, Math.min(chineHalf(x), half(x)) / 4)); };
  /** Half the width inside the shell at x, at the height z. */
  const inside = (x: number, z: number): number => { const n = inner(x); if (z >= n[0]![1]) return n[0]![0]; for (let i = 0; i + 1 < n.length; i++) { const [y0, z0] = n[i]!, [y1, z1] = n[i + 1]!; if (z0 > z1 && z <= z0 && z >= z1) return y0 + (y1 - y0) * (z0 - z) / (z0 - z1); } return 0; };
  // the transom leans aft: what is drawn upright is pushed aft by its height above the keel, wholly at the transom and not at all ahead of the well
  const lean = Math.tan(c.p("hull.transom_lean")), [from, to] = a("hull.lean_between") as Vec2, zero = keel(aft);
  const rake = (p: Vec3): Vec3 => [p[0] - lean * (p[2] - zero) * smooth((from - p[0]) / (from - to)), p[1], p[2]];
  const raked = (m: Mesh, crease?: number): Mesh => { const positions = m.positions.slice(); for (let i = 0; i < positions.length; i += 3) positions[i] = rake([m.positions[i]!, m.positions[i + 1]!, m.positions[i + 2]!])[0]; return kit.recomputeNormals({ ...m, positions }, crease); };
  /** The gunwale's upper side as it is drawn, straight from station to station: the point over x, `y` from the middle, and how steeply it rises ahead there. */
  const top = (x: number) => sheerHigh(x) + cap;
  const span = (x: number) => { const i = Math.min(stations.length - 1, Math.max(1, stations.findIndex((s) => s >= x))), [a, b] = [stations[i - 1]!, stations[i]!], A = rake([a, 0, top(a)]), B = rake([b, 0, top(b)]), t = (x - a) / (b - a); return { x: A[0] + t * (B[0] - A[0]), z: A[2] + t * (B[2] - A[2]), rise: (B[2] - A[2]) / (B[0] - A[0]) }; };
  const on = (x: number, y: number, over = 0): Vec3 => { const s = span(x); return [s.x, y, s.z + over]; };
  /** A thing drawn standing on the ground at its own origin, stood on the gunwale there. */
  const stand = (m: Mesh, x: number, y: number): Mesh => kit.translate(kit.rotate(m, [0, 1, 0], -Math.atan(span(x).rise)), on(x, y));
  return { stations, aft, stem, outer, inner, inside, sheer: (x: number): Vec2 => [half(x), sheerHigh(x)], keel, rake, raked, top, on, stand };
}
