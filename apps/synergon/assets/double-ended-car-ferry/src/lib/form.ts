// The hull's outer form as plain arithmetic, the same at both ends: no drawing in here, so that a sum (the water it pushes away) and
// the drawing use one definition. A station is [x from amidships, keel's height, half the flat of the bottom, height where the side
// is full, half the breadth there and above]; heights are over the design waterline.
export type Vec2 = [number, number];
export interface Section { keel: number; flat: number; full: number; half: number }
export interface Form { stations: number[][]; round: number }

/** A curve through all the points [at, value], which rise in `at`, that nowhere swings beyond them. */
export function smooth(points: Vec2[], at: number): number {
  const n = points.length, i = Math.min(n - 1, Math.max(1, points.findIndex((p) => p[0] >= at))), steep = (j: number) => (points[j]![1] - points[j - 1]![1]) / (points[j]![0] - points[j - 1]![0]);
  const slope = (j: number) => { if (j === 0) return steep(1); if (j === n - 1) return steep(n - 1); const a = steep(j), b = steep(j + 1); return a * b > 0 ? 2 * a * b / (a + b) : 0; };
  const [x0, y0] = points[i - 1]!, [x1, y1] = points[i]!, h = x1 - x0, t = Math.max(0, Math.min(1, (at - x0) / h)), t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * slope(i - 1) + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * h * slope(i);
}
/** The section at x, either end. */
export function section(form: Form, x: number): Section {
  const a = Math.abs(x), of = (k: number) => smooth(form.stations.map((s): Vec2 => [s[0]!, s[k]!]), a);
  return { keel: of(1), flat: of(2), full: of(3), half: of(4) };
}
/** Half the breadth of a section at a height: nothing under the keel, the flat, the rounded flank, the upright side. */
export function half(form: Form, s: Section, z: number): number {
  if (z < s.keel) return 0;
  if (z >= s.full) return s.half;
  return s.flat + (s.half - s.flat) * Math.pow((z - s.keel) / (s.full - s.keel), form.round);
}
/** The area of a section below a height, in `steps` slices. */
export function area(form: Form, x: number, below: number, steps: number): number {
  const s = section(form, x), dz = (below - s.keel) / steps; let sum = 0;
  if (dz <= 0) return 0;
  for (let i = 0; i < steps; i++) sum += 2 * half(form, s, s.keel + (i + 1 / 2) * dz) * dz;
  return sum;
}
/** The volume below a height between two places along the ship, and the area of the water's plane there. */
export function volume(form: Form, below: number, from: number, to: number, steps: number): { volume: number; plane: number } {
  const dx = (to - from) / steps; let v = 0, p = 0;
  for (let i = 0; i < steps; i++) { const x = from + (i + 1 / 2) * dx; v += area(form, x, below, steps) * dx; p += 2 * half(form, section(form, x), below) * dx; }
  return { volume: v, plane: p };
}
