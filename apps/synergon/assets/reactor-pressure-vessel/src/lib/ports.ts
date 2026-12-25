// A round wall with nozzles in it: the vessel where the pipes join it, and the barrel where the hot water leaves.
import type { Vec3 } from "../../../../generator/math.ts";
import { type Loop, Skin, TAU } from "../../../../generator/skin.ts";

/** A nozzle: radius of its bore, its outside, the weld round its foot, and how far from the axis it ends. With `round` the foot is a round of so many
 *  pieces, not one slope; with `tip` it narrows to that radius over the length `taper` before its end. */
export interface Nozzle { bore: number; out: number; weld: number; end: number; round?: number; tip?: number; taper?: number }
/** The part of the wall that holds them: its two radii, its lower and upper end, the height of the nozzles, points round it, equal sectors, and what stands in the
 *  middle of each; points round a nozzle. */
export interface Course { inner: number; outer: number; z0: number; z1: number; at: number; seg: number; count: number; nozzle: (q: number) => Nozzle | null; sides: number }

/** The course in a skin; gives back its four edges, to which the rest of the wall is joined. */
export function course(s: Skin, o: Course) {
  const per = o.seg / o.count, turn = (q: number, [x, y, z]: Vec3): Vec3 => { const a = q / o.count * TAU; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z]; };
  if (per % 2) throw new Error(`course: ${o.seg} points for ${o.count} sectors (needs an even number each)`);
  const ring = (q: number, r: number, x: (y: number) => number) => s.loop(Array.from({ length: o.sides }, (_, i) => { const a = i / o.sides * TAU, y = r * Math.cos(a); return turn(q, [x(y), y, o.at + r * Math.sin(a)]); }));
  /** One face of the wall; `foot`: how wide each opening is there. */
  const face = (R: number, foot: (n: Nozzle) => number) => {
    const low = s.circle(R, o.z0, o.seg), high = s.circle(R, o.z1, o.seg), on = (y: number) => Math.sqrt(R * R - y * y);
    const feet = Array.from({ length: o.count }, (_, q) => {
      const take = (L: Loop) => Array.from({ length: per + 1 }, (_, i) => L[(q * per + i - per / 2 + o.seg) % o.seg]!), A = take(low), B = take(high), n = o.nozzle(q);
      if (!n) { for (let i = 0; i < per; i++) s.quad(A[i]!, A[i + 1]!, B[i + 1]!, B[i]!); return null; }
      const a = q / o.count * TAU, r = foot(n), L = ring(q, r, on), wide = ring(q, r + (o.z1 - o.z0) / o.sides, on);   // one ring further out keeps the wall round
      s.strip(L, wide); s.zip(wide, [...A, ...B.reverse()], (p) => Math.atan2(p[2] - o.at, p[1] * Math.cos(a) - p[0] * Math.sin(a))); return L;
    });
    return { low, high, feet };
  };
  const outside = face(o.outer, (n) => n.out + n.weld), inside = face(o.inner, (n) => n.bore);
  for (let q = 0; q < o.count; q++) {
    const n = o.nozzle(q); if (!n) continue; const at = (r: number, x: number) => ring(q, r, () => x), root = Math.min(o.outer + n.weld, n.end - n.weld / 2);
    const on = (y: number) => Math.sqrt(o.outer * o.outer - y * y), m = n.round ?? 1, arc = Array.from({ length: m - 1 }, (_, i) => { const t = (i + 1) / m * TAU / 4, u = 1 - Math.cos(t); return ring(q, n.out + n.weld * (1 - Math.sin(t)), (y) => on(y) * (1 - u) + root * u); });
    const last = n.tip === undefined ? [at(n.out, n.end)] : [at(n.out, n.end - n.taper! * 5 / 4), at(n.tip, n.end - n.taper! / 4), at(n.tip, n.end)];
    const L = [outside.feet[q]!, ...arc, ...(n.end > o.outer + n.weld ? [at(n.out, root)] : []), ...last, at(n.bore, n.end), inside.feet[q]!]; for (let i = 0; i + 1 < L.length; i++) s.strip(L[i]!, L[i + 1]!);
  }
  return { outside, inside };
}
