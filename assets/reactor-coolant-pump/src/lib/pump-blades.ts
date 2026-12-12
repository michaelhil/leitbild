// A row of curved blades grown out of a turned wall (impeller) or between two walls (diffuser), as one skin with them.
import type { Vec2 } from "../../../../generator/math.ts";
import { Skin, TAU, type Loop, polar, mix } from "./pump-solid.ts";

export interface BladeRow {
  count: number;
  /** The two walls seen in the half section, from the leading to the trailing edge (t from 0 to 1), as [radius, height]. */
  low: (t: number) => Vec2; high: (t: number) => Vec2;
  /** Blade angle from the circumference at the leading and trailing edge, on the low and on the high wall (radians). */
  angles: [Vec2, Vec2];
  /** +1: the blade runs forward round Z from its leading to its trailing edge; -1: backward. */
  turn: number;
  thickness: number;
  /** Grid: stations along the blade, steps across it, steps from blade to blade. */
  along: number; across: number; between: number;
  /** The blade ends free (an open impeller) instead of on a second wall. */
  free: boolean;
}

/** Adds the blades with the walls between them. Gives the wall loops at the leading and trailing edge, low then high. */
export function bladeRow(s: Skin, o: BladeRow): { low: [Loop, Loop]; high: [Loop, Loop] | null } {
  const M = o.along, B = o.across, K = o.between, w = TAU / o.count;
  const t = [0, 0.015, 0.06, ...Array.from({ length: M - 4 }, (_, i) => mix(0.06, 0.96, (i + 1) / (M - 3))), 0.96, 1];   // closer together at both ends
  const fine = 40, wrap = [o.low, o.high].map((wall, b) => {   // the blade's angle round Z: zero at the trailing edge, integrated backwards
    const a = new Array(fine + 1).fill(0);
    for (let i = fine - 1; i >= 0; i--) { const p = wall(i / fine), q = wall((i + 1) / fine); a[i] = a[i + 1] - (o.turn * Math.hypot(q[0] - p[0], q[1] - p[1])) / (((p[0] + q[0]) / 2) * Math.tan(mix(o.angles[b][0], o.angles[b][1], (i + 0.5) / fine))); }
    return (v: number) => { const x = v * fine, i = Math.min(fine - 1, Math.floor(x)); return mix(a[i], a[i + 1], x - i); };
  });
  const half = (v: number) => (v <= 0 || v >= 1 ? 0 : (o.thickness / 2) * Math.min(1, Math.sqrt(v / 0.09), 0.35 + (1 - v) * 3.2));
  const point = (v: number, b: number) => { const p = o.low(v), q = o.high(v); return [mix(p[0], q[0], b), mix(p[1], q[1], b)] as Vec2; };
  const camber = (v: number, b: number) => mix(wrap[0](v), wrap[1](v), b);
  const swell = (v: number, b: number) => half(v) / Math.sin(mix(mix(o.angles[0][0], o.angles[0][1], v), mix(o.angles[1][0], o.angles[1][1], v), b)) / point(v, b)[0];
  const id = new Map<string, number>();
  const blade = (i: number, side: number, j: number, b: number): number => {
    const key = [i % o.count, j === 0 || j === M ? 0 : side, j, b].join();
    if (!id.has(key)) { const [r, z] = point(t[j], b / B); id.set(key, s.add(polar(r, (i % o.count) * w + camber(t[j], b / B) + side * swell(t[j], b / B), z))); }
    return id.get(key)!;
  };
  const wall = (b: number): [Loop, Loop] => {
    const rows = t.map((v, j) => Array.from({ length: o.count }, (_, i) => Array.from({ length: K + 1 }, (_, m) => {
      if (m === 0) return blade(i, 1, j, b); if (m === K) return blade(i + 1, -1, j, b);
      const [r, z] = point(v, b / B), a = camber(v, b / B), e = swell(v, b / B); return s.add(polar(r, i * w + a + mix(e, w - e, m / K), z));
    })));
    for (let j = 0; j < M; j++) for (let i = 0; i < o.count; i++) s.strip(rows[j][i], rows[j + 1][i], true);
    return [rows[0].flatMap((l) => l.slice(0, K)), rows[M].flatMap((l) => l.slice(0, K))];
  };
  for (let i = 0; i < o.count; i++) for (const side of [1, -1]) for (let b = 0; b < B; b++) s.strip(t.map((_, j) => blade(i, side, j, b)), t.map((_, j) => blade(i, side, j, b + 1)), true);
  const low = wall(0);
  if (!o.free) return { low, high: wall(B) };
  for (let i = 0; i < o.count; i++) s.strip(t.map((_, j) => blade(i, 1, j, B)), t.map((_, j) => blade(i, -1, j, B)), true);
  return { low, high: null };
}
