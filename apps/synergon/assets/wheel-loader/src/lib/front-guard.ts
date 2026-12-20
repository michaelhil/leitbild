// The front mudguard: a yellow sheet framed on three sides by a thick plastic lip, with a rubber flap hanging from its foot. The left one.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../shared/math.ts";
import { drawn } from "./plain.ts";
import { head, lattice, off } from "./front-shape.ts";

/** Each station of `line` is [ahead, height, the sheet's outer edge, the lip's outer edge, the lip's depth]; `open` says between which of them the sheet shows; before that the nose, which is deep straight down. */
function frame(c: Ctx) {
  const line = c.arr("mudguard_front.line") as number[][], way = drawn(c, "mudguard_front.line"), [from, to] = c.arr("mudguard_front.open") as Vec2, inner = c.p("mudguard_front.inner"), corner = drawn(c, "mudguard_front.corner")[0]!;
  return { line, way, side: off(way).map((n, i): Vec2 => (i < from ? [0, -1] : n)), from, to, inner, at: (i: number, j: number): Vec2 => (i === to && j === 0 ? corner : way[i]!) };
}
/** The lip: a shell of one thickness over the whole frame. Across the machine it runs flat, breaks over and goes down outside (`section`: [in from its outer edge, down]); where it is less deep, as at the nose, the section is smaller. */
export function lip(c: Ctx): Mesh {
  const { line, side, from, to, inner, at } = frame(c), t = c.p("mudguard_front.lip"), section = c.arr("mudguard_front.section") as Vec2[], deep = section.at(-1)![1], normal = off(section.map((p): Vec2 => [-p[0], -p[1]]));
  const face = (i: number, j: number, s: number): Vec3 => {
    const [, , win, edge, depth] = line[i]! as [number, number, number, number, number], n = side[i]!, p = at(i, j), size = depth / deep, q = section[j - 2], m = normal[j - 2];
    const [y, down] = q ? [edge - q[0] * size - (s ? 0 : t * Math.abs(m![0])), q[1] * size + (s ? 0 : t * Math.abs(m![1]))] : [j ? win : inner, s ? 0 : t]; return [p[0] + n[0] * down, y, p[1] + n[1] * down];
  };
  return lattice(line.length - 1, section.length + 1, face, { open: (i, j) => j === 0 && i >= from && i < to, crease: c.p("mudguard_front.crease") });
}
/** The sheet, let in under the lip, from the tower to below the lip's edge on all sides. Its lower edge runs slanting, so its inner side ends farther down. */
export function sheet(c: Ctx): Mesh {
  const { line, way, side, from, to, inner, at } = frame(c), [sunk, t, under] = c.arr("mudguard_front.sheet") as Vec3, a = at(to, 0), b = way[to]!, d = way[to + 1]!;
  const point = (i: number, j: number): Vec2 => (j || i < to ? way[i]! : i === to ? a : [a[0] + (d[0] - b[0]) / 3, a[1] + (d[1] - b[1]) / 3]);
  return lattice(to - from + 2, 1, (n, j, s) => { const i = n + from - 1, p = point(i, j), m = side[i]!, down = sunk + (s ? 0 : t); return [p[0] + m[0] * down, j ? line[i]![2]! + under : inner, p[1] + m[1] * down]; });
}
/** The flap: a thick rubber sheet whose line from the side runs close round the tyre; towards its foot it waves. */
export function flap(c: Ctx): Mesh {
  const [t, a, b] = c.arr("mudguard_front.flap_size") as Vec3, [n, wave, turn] = c.arr("mudguard_front.flap_wave") as Vec3, line = drawn(c, "mudguard_front.flap"), side = off(line), last = line.length - 1;
  return lattice(last, n, (i, j, s) => { const go = wave * (i / last) ** 2 * Math.sin((turn * j) / n) + (s ? 0 : t), p = line[i]!, m = side[i]!; return [p[0] + m[0] * go, a + ((b - a) * j) / n, p[1] + m[1] * go]; });
}
/** The bolts along the sheet's lower edge. */
export function bolts(c: Ctx): Mesh[] {
  const { line, side, to, at, inner } = frame(c), [count, flats, h, down] = c.arr("mudguard_front.bolts") as [number, number, number, number], a = at(to, 0), b = at(to, 1), n = side[to]!, l = Math.hypot(n[0], n[1]), u: Vec2 = [-n[1] / l, n[0] / l], y1 = line[to]![2]!;
  return Array.from({ length: count }, (_, i) => { const f = (i + 1) / (count + 1); return head(c, [a[0] + (b[0] - a[0]) * f - u[0] * down, inner + (y1 - inner) * f, a[1] + (b[1] - a[1]) * f - u[1] * down], [-n[0] / l, 0, -n[1] / l], flats, h); });
}
