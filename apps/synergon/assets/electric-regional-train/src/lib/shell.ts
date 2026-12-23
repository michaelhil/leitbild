// The skin of a car. A wall is a plate on lines that run along the car and up it, bent by the car's section, with the openings left out of it. The nose is
// such a plate too, its lines drawn round the front, so that its form and its colours are only numbers in params/cars.toml.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import { cellPlate } from "../../../../generator/skin.ts";
import { line, list, type Vec2, type Vec3 } from "./plain.ts";

/** An opening: from and to behind the coupler's face, bottom and top. */
export type Hole = readonly [number, number, number, number];
/** Half the width of the car at a height. */
export const half = (c: Ctx) => { const s = list<Vec2>(c, "shell.section"); return (z: number) => line(s, z); };
const near = (a: number, b: number) => Math.abs(a - b) * 1e6 < 1;
/** The two ends and every line between them, rising, each once. */
const lines = (from: number, to: number, between: number[]) => [from, ...between.filter((v) => v > from && v < to), to].sort((a, b) => a - b).filter((v, i, l) => !i || !near(v, l[i - 1]!));

/** A piece of wall on one side (1 left, -1 right) of a car whose origin is at `mid`: from and to along, bottom and top, how deep its two faces lie. */
export function wall(c: Ctx, mid: number, side: number, [s0, s1]: Vec2, [z0, z1]: Vec2, [t0, t1]: Vec2, all: readonly Hole[] = []): Mesh {
  const holes = all.filter((h) => h[1] > s0 && h[0] < s1 && h[3] > z0 && h[2] < z1).sort((a, b) => a[0] - b[0]), w = half(c);
  // a piece for each opening, so that the lines of one do not run through the wall round the others
  if (holes.length > 1) return c.kit.merge(...holes.map((h, i) => wall(c, mid, side, [i ? (holes[i - 1]![1] + h[0]) / 2 : s0, i + 1 < holes.length ? (h[1] + holes[i + 1]![0]) / 2 : s1], [z0, z1], [t0, t1], [h])));
  const S = lines(s0, s1, holes.flatMap((h) => [h[0], h[1]])), Z = lines(z0, z1, [...holes.flatMap((h) => [h[2], h[3]]), ...list<Vec2>(c, "shell.section").map((p) => p[0])]);
  const free = (i: number, j: number) => { const s = (S[i]! + S[i + 1]!) / 2, z = (Z[j]! + Z[j + 1]!) / 2; return !holes.some((h) => s > h[0] && s < h[1] && z > h[2] && z < h[3]); };
  return cellPlate(c.kit, S.length - 1, Z.length - 1, free, (i, j, d) => [mid - S[i]!, side * (w(Z[j]!) - (d ? t1 : t0)), Z[j]!]);
}
/** The section of a car from a height up, `inset` inside its skin, as a drawing [aside, up]. */
export function section(c: Ctx, from: number, inset: number): Vec2[] {
  const w = half(c), top = list<Vec2>(c, "shell.section").at(-1)![0] - inset, right = lines(from, top, list<Vec2>(c, "shell.section").map((p) => p[0])).map((z): Vec2 => [w(z) - inset, z]);
  return [...right, ...right.map(([y, z]): Vec2 => [-y, z]).reverse()];
}
/** The roof between the walls, as a drawing [aside, up]. */
export function roofline(c: Ctx): Vec2[] {
  const t = c.p("shell.roof"), low = c.p("shell.roof_from"), over = list<Vec2>(c, "shell.section").filter((p) => p[0] >= low), out = over.map(([z, y]): Vec2 => [y, z]), under = over.map(([z, y], i): Vec2 => [y - t, i ? z - t : z]);
  const flip = (l: Vec2[]) => l.map(([y, z]): Vec2 => [-y, z]);
  return [...out, ...flip(out).reverse(), ...flip(under), ...under.slice().reverse()];
}

/** The nose: `f` is how far aside, from -1 to 1 of half the width; `z` the height in the middle; `t` how deep under the outside. */
export function nose(c: Ctx, mid: number) {
  const w = half(c), front = list<Vec2>(c, "nose.line"), plan = list<Vec2>(c, "nose.plan"), rows = list<Vec2>(c, "nose.rows"), end = c.p("nose.ends"), sweep = c.p("nose.sweep"), flat = c.p("shell.roof_from"), top = rows.at(-1)![0];
  const at = (f: number, z: number, t: number): Vec3 => {
    const g = line(plan, Math.abs(f)), side = line(rows, z), h = z + (side - z) * Math.min(1, g / sweep), s = line(front, z) * (1 - g) + end * g;
    return [mid - s - t * (1 - g), f * (w(h) - t), h - t * Math.max(0, (h - flat) / (top - flat))];
  };
  const F = [...plan.slice(1).map(([f]) => -f).reverse(), ...plan.map(([f]) => f)];
  /** Of a cell: how far back it is, as a part of the nose's length, and how far aside. */
  const cell = (i: number) => { const f = Math.abs(F[i]! + F[i + 1]!) / 2; return { f, g: line(plan, f) }; };
  const [g0, g1, fw] = c.arr("nose.glass") as Vec3, [s0, s1, a, b] = c.arr("nose.side_glass") as number[];
  const front_ = (i: number, r: number) => cell(i).f < fw && r >= g0 && r < g1, aside = (i: number, r: number) => { const { g } = cell(i); return g > a! && g < b! && r >= s0! && r < s1!; };
  const plate = (t: Vec2, on: (i: number, r: number) => boolean) => cellPlate(c.kit, F.length - 1, rows.length - 1, on, (i, r, d) => at(F[i]!, rows[r]![0], t[d]!));
  /** What lies on the nose: a drawing of four corners [aside, height in the middle], round them once. */
  const on = (corners: Vec2[], [out, thick]: Vec2): Mesh => {
    const [n, m] = c.arr("nose.pieces") as Vec2, [p, q, r, s] = corners as [Vec2, Vec2, Vec2, Vec2], mix = (u: Vec2, v: Vec2, by: number): Vec2 => [u[0] + (v[0] - u[0]) * by, u[1] + (v[1] - u[1]) * by];
    return cellPlate(c.kit, n, m, () => true, (i, up, d) => { const [f, z] = mix(mix(p, q, i / n), mix(s, r, i / n), up / m); return at(f, z, d ? -out : -out - thick); });
  };
  const [d0, d1, d2] = c.arr("nose.dark") as Vec3, [lined, over, behind] = c.arr("nose.lined") as Vec3, paint = c.arr("nose.paint") as number[], glass = (i: number, r: number) => front_(i, r) || aside(i, r);
  return {
    at, on,
    /** The wall in one paint, without its windows. */
    skin: (which: number) => plate([0, c.p("nose.painted")], (i, r) => paint[r] === which && !glass(i, r)),
    /** What the driver has round them of it: dark round the front window, or the light rest. */
    lining: (dark: boolean) => plate([c.p("nose.painted"), c.p("nose.skin")], (i, r) => r >= lined && r < over && cell(i).f < behind && !glass(i, r) && (cell(i).f < d2 && r >= d0 && r < d1) === dark),
    glass: () => [front_, aside].map((o) => plate(c.arr("window.pane") as Vec2, o)),
    /** What fits inside it across the car at the place `s`, from a height up, as a drawing [aside, up]. */
    across: (s: number, low: number): Vec2[] => {
      const t = c.p("nose.skin"), back = plan.map(([f, g]): Vec2 => [g, f]), aside = (z: number) => { const b = line(front, z); return line(back, Math.max(0, (s - b) / (end - b))); };
      const right = rows.filter(([z]) => line(front, z) < s).map(([z]) => at(aside(z), z, t)).filter((p) => p[2] > low).map((p): Vec2 => [p[1], p[2]]), foot = rows.findLast((r) => r[1] <= low)![0], all: Vec2[] = [[aside(foot) * w(low) - t, low], ...right];
      return [...all, ...all.map(([y, z]): Vec2 => [-y, z]).reverse()];
    },
    /** The flat piece on top, behind the last line. */
    lid: () => { const t = c.p("shell.roof"); return c.kit.translate(c.kit.extrude(F.map((f): Vec2 => { const p = at(f, top, 0); return [p[0], p[1]]; }), t), [0, 0, top - t]); },
  };
}
/** The paint a number stands for. */
export const PAINT = ["petrol_blue", "warm_white"] as const;
export const ring = (k: Kit, half: number, low: number, high: number, wall: number): [Vec2[], Vec2[]] => {
  const box = (h: number, a: number, b: number): Vec2[] => [[h, a], [h, b], [-h, b], [-h, a]]; return [box(half, low, high), box(half - wall, low + wall, high - wall)];
};
