// Pipes as paths: a line of points with round bends, for outlines that show where something flows and not how the pipe is made.
import type { Kit, Mesh } from "./kit.ts";
import type { Vec3 } from "./math.ts";

const between = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** The points of a line with its corners rounded; a bend begins `bend` before its corner, or halfway where the next corner is near. */
export function rounded(points: readonly Vec3[], bend: number, steps = 5): Vec3[] {
  return points.flatMap((p, i) => {
    const a = points[i - 1], b = points[i + 1]; if (!a || !b) return [p];
    const cut = (q: Vec3) => between(p, q, Math.min(0.49, bend / Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]))), from = cut(a), to = cut(b);
    return Array.from({ length: steps + 1 }, (_, n) => { const t = n / steps; return between(between(from, p, t), between(p, to, t), t); });
  });
}
/** One pipe of the radius r through the points; its bends are three radii long unless told otherwise. */
export const pipe = (k: Kit, points: readonly Vec3[], r: number, bend = 3 * r, segments = 12): Mesh => k.tubePath(rounded(points, bend), r, { segments });
