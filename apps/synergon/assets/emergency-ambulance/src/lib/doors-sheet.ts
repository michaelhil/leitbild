// What a door is made of, laid on the body's skin: sheets with an outline, the squares of the stripe, handles.
// A drawing is in (a, b): a along the door, b its height above the ground. Everything breaks at the same heights (`levels`), so that
// pieces lying on each other bend alike. No sizes in here.
import { loft, type Mesh } from "../../../../generator/kit.ts";
import { lattice } from "../../../../generator/lattice.ts";
import type { Surface } from "../../../../generator/panels.ts";
import type { Vec2 } from "../../../../generator/math.ts";

/** The part of an outline that lies beyond a = from. */
export const beyond = (o: Vec2[], from: number): Vec2[] => o.flatMap((p, i) => {
  const q = o[(i + 1) % o.length]!, here = p[0] >= from, there = q[0] >= from, cut: Vec2 = [from, p[1] + ((q[1] - p[1]) * (from - p[0])) / (q[0] - p[0])];
  return [...(here ? [p] : []), ...(here !== there ? [cut] : [])];
});
/** From where to where an outline without hollows reaches at a height. */
export const reach = (o: Vec2[], b: number): Vec2 => {
  const at = o.flatMap((p, i) => { const q = o[(i + 1) % o.length]!; return (p[1] - b) * (q[1] - b) > 0 ? [] : p[1] === q[1] ? [p[0], q[0]] : [p[0] + ((q[0] - p[0]) * (b - p[1])) / (q[1] - p[1])]; });
  return [Math.min(...at), Math.max(...at)];
};
/** An outline with a point wherever it passes one of the levels. */
export const levelled = (o: Vec2[], levels: number[]): Vec2[] => o.flatMap((p, i) => {
  const q = o[(i + 1) % o.length]!, way = Math.sign(q[1] - p[1]), on = levels.filter((b) => (b - p[1]) * (b - q[1]) < 0).sort((x, y) => way * (x - y));
  return [p, ...on.map((b): Vec2 => [p[0] + ((q[0] - p[0]) * (b - p[1])) / (q[1] - p[1]), b])];
});

/** An outline without hollows as a solid sheet on a surface, from depth d0 to d1 (the side that is seen), that side's edge broken by `bevel`.
 *  It is a grid with a row at each level and columns at most `step` apart. `only` may keep only the seen side (lattice's face). */
export function plate(o: Vec2[], at: Surface, d0: number, d1: number, levels: number[], step: number, bevel: number, only: { face?: 1 } = {}): Mesh {
  const heights = o.map((p) => p[1]), low = Math.min(...heights), high = Math.max(...heights), inner = [...heights, ...levels].filter((b) => b > low + bevel * 2 && b < high - bevel * 2);
  const rows = [low, low + bevel, ...inner, high - bevel, high].sort((x, y) => x - y).filter((b, i, all) => !i || b - all[i - 1]! > bevel / 2), last = rows.length - 1;
  const n = Math.ceil(Math.max(...rows.map((b) => { const [p, q] = reach(o, b); return q - p; })) / step);
  return lattice(n + 2, last, (i, j, s) => {
    const [p, q] = reach(o, rows[j]!), rim = i === 0 || j === 0 || i === n + 2 || j === last, t = (i - 1) / n;
    return at(i === 0 ? p : i === n + 2 ? q : p + bevel + (q - p - 2 * bevel) * t, rows[j]!, s ? (rim ? d1 + Math.sign(d0 - d1) * bevel : d1) : d0);
  }, only);
}

/** The stripe's squares between two places along: every second one green, counted from a = 0 so that they run on from part to part. */
export function squares(at: Surface, from: number, to: number, [low, high, long]: number[], thick: number, only: { face?: 1 } = {}): { green: Mesh[]; white: Mesh[] } {
  const out = { green: [] as Mesh[], white: [] as Mesh[] };
  for (let n = Math.floor(from / long!); n * long! < to; n++) {
    const a = Math.max(from, n * long!), b = Math.min(to, (n + 1) * long!); if (b - a < thick) continue;
    (n % 2 ? out.white : out.green).push(lattice(1, 1, (i, j, s) => at(a + (b - a) * i, low! + high! * j, s ? thick : -thick), only));
  }
  return out;
}

/** A handle: a bar from one place to another, flat and rounded, whose ends bend down to the surface. `rise` metres out (inward when below 0). */
export function handle(at: Surface, from: Vec2, to: Vec2, [wide, thick, rise, bend]: number[], facets: number): Mesh {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]), u: Vec2 = [(to[0] - from[0]) / long, (to[1] - from[1]) / long], way = Math.sign(rise!), turn = Array.from({ length: facets + 1 }, (_, i) => (i * Math.PI) / 2 / facets);
  // along the bar: up the bend at one end, straight, down the other; [metres along, part of the rise]
  const line = [...turn.map((t): Vec2 => [bend! * (1 - Math.cos(t)), Math.sin(t)]), ...turn.map((t): Vec2 => [long - bend! * (1 - Math.sin(t)), Math.cos(t)])];
  return loft(line.map(([s, h], k) => {
    const p = line[Math.max(0, k - 1)]!, q = line[Math.min(line.length - 1, k + 1)]!, run = q[0] - p[0], up = (q[1] - p[1]) * Math.abs(rise!), l = Math.hypot(run, up);
    return Array.from({ length: 2 * facets }, (_, i) => {
      const t = ((i + 1 / 2) * Math.PI) / facets, side = (wide! / 2) * Math.cos(t), out = (thick! / 2) * Math.sin(t), along = s - (out * up) / l;
      return at(from[0] + u[0] * along - u[1] * side, from[1] + u[1] * along + u[0] * side, way * (Math.abs(rise!) * h + (out * run) / l));
    });
  }));
}
