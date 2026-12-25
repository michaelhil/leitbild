// The hull: a shell with thickness in bands of colour, each a closed solid that meets the next face to face; the car deck's plate, the
// floor the machines stand on and the cross walls inside; the stem's nose with the shelf for the berth's bridge; skegs and rubbing ledges;
// the four posts on the car deck that carry the gates' pivots.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import { lattice } from "../../../generator/lattice.ts";
import { half, section, smooth, type Form, type Vec2 } from "./lib/form.ts";
import { alongY, block, bothWays, ends, formOf, sides, type Vec3 } from "./lib/plain.ts";

/** Top of the bottom paint at a place: its line, or a least height over a rising keel. */
const paint = (c: Ctx, f: Form, x: number) => Math.max(c.p("shell.paint"), section(f, x).keel + c.p("shell.least"));
const topOf = (c: Ctx, x: number) => smooth(c.arr("side.top") as unknown as Vec2[], Math.abs(x));
/** A section's outline [aside, up] from the boat side's edge at `top` down the flank, across the flat and up the other side. */
function girth(c: Ctx, f: Form, x: number, top: number, shares: number[]): Vec2[] {
  const s = section(f, x), up = shares.slice(1).map((t): Vec2 => { const z = s.keel + (top - s.keel) * t; return [half(f, s, z), z]; }), flat = (c.arr("form.flat") as number[]).map((u): Vec2 => [u * s.flat, s.keel]);
  return [...[...up].reverse(), ...flat, ...up.map(([y, z]): Vec2 => [-y, z])];
}
/** The same outline, the shell's thickness further in. */
function within(g: Vec2[], t: number): Vec2[] {
  return g.map(([y, z], j): Vec2 => { if (j === 0) return [y - t, z]; if (j === g.length - 1) return [y + t, z]; const [ay, az] = g[j - 1]!, [by, bz] = g[j + 1]!, l = Math.hypot(by - ay, bz - az); return [y + t * (bz - az) / l, z - t * (by - ay) / l]; });
}
/** The bottom, from the paint's line on one side round the keel to the other, with the openings for the thrusters' legs. */
function bottom(c: Ctx): Mesh {
  const f = formOf(c), xs = bothWays(c.arr("form.columns") as number[]), t = c.p("shell.thick"), flank = c.arr("form.flank") as number[], [a, b] = c.arr("opening.along") as Vec2, mid = flank.length - 1 + ((c.arr("form.flat") as number[]).length - 1) / 2;
  const out = xs.map((x) => girth(c, f, x, paint(c, f, x), flank)), inn = out.map((g) => within(g, t));
  return lattice(xs.length - 1, out[0]!.length - 1, (i, j, s): Vec3 => [xs[i]!, ...(s ? inn : out)[i]![j]!], { open: (i, j) => { const x = Math.abs(xs[i]! + xs[i + 1]!) / 2; return x > a && x < b && (j === mid - 1 || j === mid); } });
}
/** One side between two heights that each place has, in rows; `open` leaves cells out. */
function wall(c: Ctx, xs: number[], rows: (x: number) => number[], open?: (i: number, j: number) => boolean): Mesh {
  const f = formOf(c), t = c.p("shell.thick"), at = xs.map((x) => { const s = section(f, x); return rows(x).map((z): Vec2 => [half(f, s, z), z]); });
  return lattice(xs.length - 1, at[0]!.length - 1, (i, j, s): Vec3 => { const [y, z] = at[i]![j]!; return [xs[i]!, s ? y - t : y, z]; }, { open });
}
/** A plate across the ship between two heights, as wide as the shell leaves at its lower face. */
function plate(c: Ctx, xs: number[], top: number, thick: number): Mesh {
  const f = formOf(c), t = c.p("shell.thick"), wide = xs.map((x) => half(f, section(f, x), top - thick) - t);
  return lattice(xs.length - 1, 2, (i, j, s): Vec3 => [xs[i]!, (1 - j) * wide[i]!, s ? top - thick : top]);
}
/** A cross wall: the section inside the shell, under the car deck's plate. */
function cross(c: Ctx, x: number): Mesh {
  const f = formOf(c), k = c.kit, t = c.p("shell.thick"), w = c.p("walls.thick"), top = c.p("deck.high") - c.p("deck.plate"), ring = within(girth(c, f, x, top, c.arr("form.flank") as number[]), t);
  return k.loft([-w / 2, w / 2].map((d) => ring.map(([y, z]): Vec3 => [x + d, y, z])));
}
/** The stem's nose at end 1: solid, with the shelf for the berth's bridge on top. Its lines start at the heights where the shell's lines end. */
function nose(c: Ctx): Mesh {
  const f = formOf(c), end = c.p("deck.long") / 2, s = section(f, end), p = paint(c, f, end), shelf = (c.arr("nose.rings") as unknown as Vec2[])[0]![1];
  const heights = [...(c.arr("form.flank") as number[]).map((u) => s.keel + (p - s.keel) * u), ...(c.arr("form.side") as number[]).slice(1).map((u) => p + (s.full - p) * u), shelf], rows = heights.map((z) => (z - s.keel) / (shelf - s.keel)), rings = c.arr("nose.rings") as unknown as Vec2[], from = c.p("deck.long") / 2, each = (c.p("ship.length") / 2 - from) / rings.at(-1)![0];
  return c.kit.loft(rings.map(([d, top]) => { const x = from + d * each; return girth(c, f, x, top, rows).map(([y, z]): Vec3 => [x, y, z]); }));
}
/** The fin under the rising keel at end 1. */
function skeg(c: Ctx): Mesh {
  const f = formOf(c), w = c.p("skeg.thick") / 2, foot = c.arr("skeg.foot") as unknown as Vec2[];
  return c.kit.loft((c.arr("skeg.at") as number[]).map((x) => { const top = section(f, x).keel, low = smooth(foot, x); return [[x, -w, low], [x, w, low], [x, w, top], [x, -w, top]] as Vec3[]; }));
}
/** The beam under the car deck's end 1, the back wall of the shelf: it fills the shell between two heights. */
function endWall(c: Ctx): Mesh {
  const f = formOf(c), [thick, high] = c.arr("nose.wall") as Vec2, end = c.p("deck.long") / 2, top = c.p("deck.high") - c.p("deck.plate");
  return c.kit.loft([end - thick, end].map((x) => { const s = section(f, x), up = [top - high, s.full, top].map((z): Vec3 => [x, half(f, s, z) - c.p("shell.thick"), z]); return [...up, ...up.map(([a, y, z]): Vec3 => [a, -y, z]).reverse()]; }));
}
/** The cabinet with the charging sockets behind the boat side's hatch: [the cabinet], [its sockets]. */
function charging(c: Ctx): [Mesh, Mesh[]] {
  const k = c.kit, [a, b] = c.arr("hatch.along") as Vec2, [low, high] = c.arr("hatch.high") as Vec2, [clear, deep, r, proud] = c.arr("hatch.socket") as [number, number, number, number], n = c.p("hatch.sides");
  const face = half(formOf(c), section(formOf(c), a), high) - c.p("shell.thick") - c.p("hatch.thick") - clear - proud, mid = (a + b) / 2;
  return [block(k, [a, b, face - deep, face, low, high]), [-1, 1].map((s) => k.translate(alongY(k, k.cylinder(r, proud, { segments: n })), [mid + s * 2 * r, face, (low + high) / 2]))];
}
/** A rubbing ledge along the boat side, its top at one height: its back lies on the side, and it runs out into it at both ends. */
function ledge(c: Ctx, xs: number[], z: number): Mesh {
  const f = formOf(c), [most, high] = c.arr("ledge.size") as Vec2;
  return c.kit.loft(xs.map((x) => { const s = section(f, x), y = half(f, s, z), share = x === xs[0] || x === xs.at(-1) ? c.p("ledge.last") : 1, low = z - high * share; return [[x, half(f, s, low), low], [x, y + most * share, low], [x, y + most * share, z], [x, y, z]] as Vec3[]; }));
}

export const components: GroupModule["components"] = {
  C_hull: (c) => {
    const k = c.kit, f = formOf(c), xs = bothWays(c.arr("form.columns") as number[]), end = xs.at(-1)!, deck = c.p("deck.high"), side = c.arr("form.side") as number[], [h0, h1] = c.arr("hatch.high") as Vec2, [a, b] = c.arr("hatch.along") as Vec2;
    const blue = wall(c, xs, (x) => { const p = paint(c, f, x), full = section(f, x).full; return [...side.map((u) => p + (full - p) * u), deck]; });
    // the white side has an opening for the charging hatch: its lines are added to the shell's
    // and so are those of the freeing ports, through which water runs off the car deck
    const [long, sill, head] = c.arr("ports.size") as Vec3, ports = (c.arr("ports.at") as number[]).flatMap((x) => [x, -x]).map((x): Vec2 => [x - long / 2, x + long / 2]), spans = ([p, q]: Vec2, i: number) => ws[i]! >= p && ws[i + 1]! <= q;
    const ws = [...new Set([...xs, a, b, ...ports.flat()])].sort((p, q) => p - q), share = (z: number) => (z - deck) / (topOf(c, 0) - deck), rows = [0, share(sill), share(head), share(h0), share(h1), 1];
    const white = wall(c, ws, (x) => rows.map((u) => deck + (topOf(c, x) - deck) * u), (i, j) => (j === 3 && spans([a, b], i)) || (j === 1 && ports.some((p) => spans(p, i))));
    // the posts that carry the gates' pivots stand on the car deck's paint, outside the way on
    const [along, across] = c.arr("gate.post") as Vec2, pivot = end - c.p("gate.back"), from = (c.arr("gate.beam") as number[])[1]! / 2 - (c.arr("gate.arm") as number[])[2]! / 2 + (c.arr("gate.boss") as number[])[1]!;
    const posts = ends(k, ...sides(k, block(k, [pivot - along / 2, pivot + along / 2, from, from + across, deck + c.p("paint.high"), deck + c.p("gate.up") + (c.arr("gate.boss") as number[])[0]!], c.p("generator.bevel"))));
    const [set, lid] = c.arr("ports.lid") as Vec2, lids = ports.map(([p, q]) => { const y = half(f, section(f, p), sill) - set; return block(k, [p, q, y - lid, y, sill, head]); });
    const inner = xs.filter((x) => Math.abs(x) <= c.p("tank.ends")), far = c.arr("ledge.ends") as number[], [cabinet, sockets] = charging(c);
    return [
      k.part("bottom_red", bottom(c), ...ends(k, skeg(c))),
      k.part("hull_blue", ...sides(k, blue), ...ends(k, nose(c))),
      k.part("hull_white", ...sides(k, white), ...posts),
      k.part("ledge_dark", ...sides(k, cabinet, ...lids), ...(c.arr("ledge.high") as number[]).flatMap((z, i) => sides(k, ledge(c, xs.filter((x) => Math.abs(x) <= far[i]!), z)))),
      k.part("inside_grey", ...sides(k, ...sockets), plate(c, xs, deck, c.p("deck.plate")), plate(c, inner, c.p("tank.top"), c.p("tank.plate")), ...bothWays([0, ...(c.arr("walls.at") as number[])]).filter((x) => x).map((x) => cross(c, x)),
        ...ends(k, endWall(c))),
    ];
  },
};
