// The skin of a car. A wall is a plate on lines that run along the car and up it, bent by the car's section, with the openings left out of it. The nose is
// such a plate too, its lines drawn round the front, so that its form and its colours are only numbers in params/cars.toml.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import { cellPlate } from "../../../../generator/skin.ts";
import { line, list, smooth, type Vec2, type Vec3 } from "./plain.ts";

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

/** Which cells of the nose something takes: from and to up, as heights in the middle, and from and to round it, as parts of the quarter turn from its tip to the straight wall. */
type Field = readonly [number, number, number, number];
/** The nose: `f` is how far aside, from -1 to 1 of half the width; `z` the height in the middle; `t` how deep under the outside. */
export function nose(c: Ctx, mid: number) {
  const w = half(c), front = list<Vec2>(c, "nose.line"), end = c.p("nose.ends"), sweep = c.p("nose.sweep"), flat = c.p("shell.roof_from"), n = c.p("nose.round"), given = list<Vec2>(c, "nose.rows"), top = given.at(-1)![0], tall = c.p("nose.tall");
  // from above it is an ellipse with fuller shoulders: how far back it is at a place aside, and the other way round
  const back = (f: number) => 1 - Math.pow(1 - Math.pow(Math.min(1, Math.abs(f)), n), 1 / n), aside = (g: number) => Math.pow(1 - Math.pow(1 - Math.min(1, g), n), 1 / n);
  const rows = given.flatMap((r, i): Vec2[] => { const q = given[i + 1], m = q ? Math.ceil((q[0] - r[0]) / tall) : 1; return Array.from({ length: m }, (_, j): Vec2 => (q ? [r[0] + (q[0] - r[0]) * j / m, r[1] + (q[1] - r[1]) * j / m] : r)); });
  const at = (f: number, z: number, t: number): Vec3 => {
    const g = back(f), side = line(rows, z), e = Math.min(1, g / sweep), h = z + (side - z) * e * e * (3 - 2 * e), s = smooth(front, z) * (1 - g) + end * g;
    return [mid - s - t * (1 - g), f * (w(h) - t), h - t * Math.max(0, (h - flat) / (top - flat))];
  };
  const quarter = c.arr("nose.columns") as number[], Q = [...quarter.slice(1).map((q) => -q).reverse(), ...quarter], wide = (q: number) => Math.sign(q) * Math.pow(Math.sin(Math.abs(q) * Math.PI / 2), 2 / n), F = Q.map(wide);
  const has = (i: number, r: number, [z0, z1, q0, q1]: Field, round = Q) => { const q = Math.abs(round[i]! + round[i + 1]!) / 2, z = (rows[r]![0] + rows[r + 1]![0]) / 2; return z > z0 && z < z1 && q > q0 && q < q1; };
  const field = (key: string) => c.arr(key) as unknown as Field, panes = [field("nose.glass"), field("nose.side_glass")], slot = field("nose.slot"), visor = field("nose.visor"), lined = field("nose.lined"), shade = field("nose.dark"), bands = list<Vec3>(c, "nose.bands");
  const open = (i: number, r: number) => [...panes, slot].some((o) => has(i, r, o)), plate = (t: Vec2, on: (i: number, r: number) => boolean) => cellPlate(c.kit, F.length - 1, rows.length - 1, on, (i, r, d) => at(F[i]!, rows[r]![0], t[d]!));
  /** What lies on the nose: a drawing of four corners [aside, height in the middle], round them once. */
  const on = (corners: Vec2[], [out, thick]: Vec2): Mesh => {
    const [n, m] = c.arr("nose.pieces") as Vec2, [p, q, r, s] = corners as [Vec2, Vec2, Vec2, Vec2], mix = (u: Vec2, v: Vec2, by: number): Vec2 => [u[0] + (v[0] - u[0]) * by, u[1] + (v[1] - u[1]) * by];
    return cellPlate(c.kit, n, m, () => true, (i, up, d) => { const [f, z] = mix(mix(p, q, i / n), mix(s, r, i / n), up / m); return at(f, z, d ? -out : -out - thick); });
  };
  const painted = c.p("nose.painted"), deep = c.p("nose.skin"), [recess, floor] = c.arr("nose.slot_floor") as Vec2;
  return {
    at, on,
    /** The wall in one paint, without windows, lamps and the dark field round the front window. */
    skin: (which: number) => plate([0, painted], (i, r) => !open(i, r) && !has(i, r, visor) && bands.some(([z0, z1, k]) => k === which && has(i, r, [z0, z1, 0, 1]))),
    /** What is dark on its outside: that field, and the floor of the recess the lamps stand in. */
    dark: () => [plate([0, painted], (i, r) => !open(i, r) && has(i, r, visor)), plate([recess, floor], (i, r) => has(i, r, slot))],
    /** A lamp in that recess. It ends at its own edges, also where the nose is drawn from fewer lines, as in the light version. */
    lamp: (key: string, t: Vec2) => { const own = field(key), some = lines(own[2], own[3], quarter), round = [...some.map((q) => -q).reverse(), ...some]; return cellPlate(c.kit, round.length - 1, rows.length - 1, (i, r) => has(i, r, own, round), (i, r, d) => at(wide(round[i]!), rows[r]![0], t[d]!)); },
    /** What the driver has round them of it: dark round the front window, or the light rest. */
    lining: (dark: boolean) => plate([painted, deep], (i, r) => has(i, r, lined) && !open(i, r) && has(i, r, shade) === dark),
    glass: () => panes.map((o) => plate(c.arr("window.pane") as Vec2, (i, r) => has(i, r, o))),
    /** What fits inside it across the car at the place `s`, from a height up, as a drawing [aside, up]. */
    across: (s: number, low: number): Vec2[] => {
      const where = (z: number) => { const b = smooth(front, z); return aside(Math.max(0, (s - b) / (end - b))); }, foot = rows.findLast((r) => r[1] <= low)![0];
      const right = rows.filter(([z]) => smooth(front, z) < s).map(([z]) => at(where(z), z, deep)).filter((p) => p[2] > low).map((p): Vec2 => [p[1], p[2]]), all: Vec2[] = [[where(foot) * w(low) - deep, low], ...right];
      return [...all, ...all.map(([y, z]): Vec2 => [-y, z]).reverse()];
    },
    /** The plough: a blade that goes on downward from the nose's lower edge, narrower and farther back at its foot. */
    plough: () => {
      const f1 = c.p("plough.wide"), pieces = c.p("plough.pieces"), [low, high] = c.arr("plough.high") as Vec2, [t0, t1] = c.arr("plough.deep") as Vec2, [narrow, lean] = c.arr("plough.foot") as Vec2, edge = given[0]![0];
      return cellPlate(c.kit, pieces, 1, () => true, (i, up, d) => { const [x, y] = at((2 * i / pieces - 1) * f1, edge, d ? t1 : t0); return up ? [x, y, high] : [x - lean, y * narrow, low]; });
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
