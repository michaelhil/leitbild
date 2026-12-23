// The cab's skin as one surface, and what is cut from it. A place on it is told by one number: 0 in the middle of the front, 1 where the corner begins, 2 where it
// ends, and from there back the metres ahead at which it lies; minus on the right. With it a height, and how far outward of the skin.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import { lattice } from "../../../../generator/lattice.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { Skin, pierced, rounded, type Corner } from "../../../../generator/skin.ts";

/** What a line of [height, value] says at a height. */
const upAt = (line: Vec2[], z: number) => { const i = Math.max(1, line.findIndex((p) => p[0] >= z)), j = line.at(-1)![0] < z ? line.length - 1 : i, [a, b] = [line[j - 1]!, line[j]!]; return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0]))); };
export type At = (v: number, z: number, d: number) => Vec3;
export function skin(c: Ctx): At {
  const front = c.arr("skin.front") as Vec2[], wide = c.arr("skin.wide") as Vec2[], r = c.p("skin.corner"), bow = c.p("skin.bow");
  return (v, z, d) => {
    const s = v < 0 ? -1 : 1, a = Math.abs(v), F = upAt(front, z), W = upAt(wide, z), w = W - r;
    if (a <= 1) { const n = 2 * bow * a / w, l = Math.hypot(1, n); return [F - bow * a * a + d / l, s * (w * a + d * n / l), z]; }
    if (a <= 2) { const q = (a - 1) * Math.PI / 2; return [F - bow - r + (r + d) * Math.cos(q), s * (w + (r + d) * Math.sin(q)), z]; }
    return [a, s * (W + d), z];
  };
}
/** The places between those given, close enough for the curve. */
function places(c: Ctx, cols: Vec3[]): Vec3[] {
  const [bow, corner] = c.arr("skin.steps") as Vec2, curved = (v: number) => Math.abs(v) <= 2;
  return cols.flatMap((p, i): Vec3[] => { const q = cols[i + 1]; if (!q || !curved(p[0]) || !curved(q[0])) return [p]; const n = Math.max(1, Math.ceil(Math.abs(q[0] - p[0]) * (Math.max(Math.abs(p[0]), Math.abs(q[0])) > 1 ? corner : bow) - 1 / 64)); return Array.from({ length: n }, (_, j) => p.map((a, m) => a + (q[m]! - a) * j / n) as unknown as Vec3); });
}
/** Pieces of the skin. Each is a list: first [inner side, outer side, rows], then at each place [place, lowest, highest]. */
export const panels = (c: Ctx, at: At, key: string): Mesh[] => (c.arr(key) as unknown as Vec3[][]).map(([[inner, outer, rows], ...cols]) => { const p = places(c, cols); return lattice(p.length - 1, rows, (i, j, side) => { const [v, low, high] = p[i]!; return at(v, low + (high - low) * j / rows, side ? outer : inner); }); });
/** A flat piece of the left side with holes in it, outlines as [ahead, up, rounding], from one distance outward to another; bent where the side bends. */
export function plate(c: Ctx, at: At, outline: Corner[], holes: Corner[][], inner: number, outer: number): Mesh {
  const m = pierced(c.kit, rounded(outline), holes.map((h) => rounded(h)), outer - inner), p = m.positions.slice();
  for (let i = 0; i < p.length; i += 3) p.splice(i, 3, ...at(p[i]!, p[i + 1]!, inner + p[i + 2]!));
  // a drawing [ahead, up] laid on the left side is seen from behind: each triangle is turned round, so that its outside stays outside
  const turned = m.indices.slice(); for (let i = 0; i < turned.length; i += 3) [turned[i + 1], turned[i + 2]] = [turned[i + 2]!, turned[i + 1]!];
  return c.kit.recomputeNormals({ ...m, positions: p, indices: turned });
}
/** A frame on the left side between two outlines of equally many corners. */
export function frame(c: Ctx, at: At, outside: Corner[], within: Corner[], inner: number, outer: number): Mesh {
  const s = new Skin(), loops = ([[outside, inner], [outside, outer], [within, outer], [within, inner]] as const).map(([o, d]) => s.loop(rounded(o).map(([x, z]) => at(x, z, d))));
  loops.forEach((l, i) => s.strip(l, loops[(i + 1) % loops.length]!)); return s.solid(c.kit);
}
/** The roof: rings of the skin one above the other, each [height, how far outward], closed on top. */
export function roof(c: Ctx, at: At, key: string): Mesh {
  const rear = c.p("skin.rear"), half = places(c, [[0, 0, 0], [1, 0, 0], [2, 0, 0]]).map((p) => p[0]), way = [...half.slice(1).reverse().map((v) => -v), ...half];
  return c.kit.loft((c.arr(key) as Vec2[]).map(([z, d]) => [...[-rear, ...way, rear].map((v): Vec3 => Math.abs(v) === rear ? [rear - d, at(v, z, d)[1], z] : at(v, z, d))]));
}
