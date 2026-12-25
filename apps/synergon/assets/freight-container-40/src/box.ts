// The steel box without its floor and doors: corner fittings, posts and rails, corrugated side walls and front, ribbed roof. Both sizes of box are drawn here
// (assets/freight-container-20 hands this file on); what differs is in their params/. The doors are at -x, the closed front at +x.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import { lattice } from "../../../generator/lattice.ts";
import type { Vec3 } from "../../../generator/math.ts";

/** A box from its least to its greatest corner. */
export const block = (c: Ctx, [x0, y0, z0]: Vec3, [x1, y1, z1]: Vec3, bevel = 0): Mesh => c.kit.translate(c.kit.box(x1 - x0, y1 - y0, z1 - z0, { bevel }), [(x0 + x1) / 2, (y0 + y1) / 2, z0]);
/** What every part of the box fits into: half length and width, height, and how far the steel stands back from the fittings' faces. */
export function outline(c: Ctx) {
  const [long, wide, high] = c.arr("box.size") as Vec3, [fl, fw, fh] = c.arr("box.fitting") as Vec3, [side, over, under] = c.arr("box.back") as Vec3;
  return { hx: long / 2, hy: wide / 2, high, fl, fw, fh, side, over, under };
}
/** A trapezoid wave along a line: [how far along, how deep], from `from` to `to`, beginning and ending on the outer flat. With two points a wave it is a plain zigzag. */
export function wave(from: number, to: number, [depth, pitch, flat, slope]: number[], points: number): [number, number][] {
  const n = Math.max(1, Math.round((to - from) / pitch!)), step = (to - from) / n, k = step / pitch!, a = (flat! * k) / 2, s = slope! * k, out: [number, number][] = [[from, 0]];
  for (let i = 0; i < n; i++) { const x = from + i * step; if (points > 2) out.push([x + a, 0], [x + a + s, depth!], [x + step - a - s, depth!], [x + step - a, 0]); else out.push([x + step / 2, depth!]); }
  if (points > 2) out.push([to, 0]); else for (let i = 1; i <= n; i++) out.splice(2 * i, 0, [from + i * step, 0]);
  return out;
}
/** A ribbed sheet: `at` puts a point of the wave, on its outer or inner face, at the start or the end of the rib. */
export function sheet(c: Ctx, line: [number, number][], thick: number, at: (along: number, deep: number, end: number) => Vec3): Mesh {
  return lattice(line.length - 1, 1, (i, j, s) => at(line[i]![0], line[i]![1] + (s ? 0 : thick), j), { crease: c.p("fine.crease"), ...(c.p("fine.inside") ? {} : { face: 1 as const }) });
}

export const components: GroupModule["components"] = {
  C_body: (c) => {
    const { hx, hy, high, fl, fw, fh, side, over, under } = outline(c), { kit } = c, e = c.p("box.edge") * c.p("fine.inside"), both = (m: Mesh) => kit.merge(m, kit.mirrorY(m)), out: Mesh[] = [], y = hy - side;
    const [px, py, pd] = c.arr("box.post") as number[], [lw, lh] = c.arr("box.bottom_rail") as number[], [tw, th] = c.arr("box.top_rail") as number[], [ew, sill, header] = c.arr("box.end_rail") as number[], top = high - over;
    for (const s of [-1, 1]) {
      const x = s * hx, inward = (d: number) => x - s * d, span = (a: number, b: number): [number, number] => [Math.min(inward(a), inward(b)), Math.max(inward(a), inward(b))];
      if (c.p("fine.fittings")) { const [a, b] = span(0, fl); out.push(both(block(c, [a, hy - fw, 0], [b, hy, fh], e)), both(block(c, [a, hy - fw, high - fh], [b, hy, high], e))); }
      const [a, b] = span(side, side + px!), low = c.p("fine.fittings") ? fh : under, up = c.p("fine.fittings") ? high - fh : top; out.push(both(block(c, [a, y - (s < 0 ? pd! : py!), low], [b, y, up], e)));
      // without fittings the rails run into the posts
      const [f, g] = span(side, side + ew!), q = c.p("fine.fittings") ? hy - fw : y; out.push(block(c, [f, -q, under], [g, q, sill!], e), block(c, [f, -q, top - header!], [g, q, top], e));
    }
    // side rails between the fittings; where a fork pocket is, the rail goes on above and below it
    const end = c.p("fine.fittings") ? hx - fl : hx - side, pockets = c.p("pocket.count") * c.p("fine.pockets"), [apart, wide, tall, from] = c.arr("pocket.size") as number[], cuts = pockets ? [-1, 1].map((s) => (s * apart!) / 2) : [];
    const rail = (x0: number, x1: number, z0: number, z1: number) => out.push(both(block(c, [x0, y - lw!, z0], [x1, y, z1], e)));
    let x0 = -end; for (const m of cuts) { rail(x0, m - wide! / 2, under, lh!); rail(m - wide! / 2, m + wide! / 2, under, from!); rail(m - wide! / 2, m + wide! / 2, from! + tall!, lh!); x0 = m + wide! / 2; } rail(x0, end, under, lh!);
    out.push(both(block(c, [-end, y - tw!, top - th!], [end, y, top], e)));
    // walls and roof stand between the posts and rails, a little behind their faces
    const t = c.p("box.sheet"), set = c.p("box.set_back"), points = c.p("fine.points"), wx = hx - side - px!, wy = hy - side - py!, z = (j: number) => j ? top - th! : lh!, zf = (j: number) => j ? top - header! : sill!;
    const wall = sheet(c, wave(-wx, wx, c.arr("wall.side") as number[], points), t, (x, d, j) => [x, y - set - d, z(j)]); out.push(both(wall));
    out.push(sheet(c, wave(-wy, wy, c.arr("wall.front") as number[], points), t, (q, d, j) => [hx - side - set - d, q, zf(j)]));
    const rx = hx - side - ew!, ry = y - tw!, roof: [number, number][] = c.p("fine.roof") ? wave(-rx, rx, c.arr("wall.roof") as number[], points) : [[-rx, 0], [rx, 0]];
    out.push(sheet(c, roof, t, (x, d, j) => [x, j ? ry : -ry, top - set / 2 - d]));
    return kit.part("paint", ...out);
  },
};
