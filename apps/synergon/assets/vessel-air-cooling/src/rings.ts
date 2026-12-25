// What stands in the gap between the guard vessel and the wall of the pit; the light version is this group. Sizes: params/rings.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU } from "../../../generator/skin.ts";
import { arcBlock } from "../../../generator/lattice.ts";
import { look, ring, wall } from "./lib/shapes.ts";

/** The light version is open for good over one sector: what is left of a ring with a square section, and whether a piece stands clear of the opening.
 *  `mark`: a block of a few millimetres at the ring's outermost point along +Y, which the opening takes away; it only keeps the part's box as large as in the full model (tools/check.ts). */
function opened(c: Ctx) {
  const [a, b] = c.arr("scene.open") as Vec2; if (b <= a) return undefined;
  const far = a + TAU, steps = (from: number, to: number) => Math.ceil((to - from) / TAU * c.p("round.of")), part = (r0: number, r1: number, z0: number, z1: number, from: number, to: number): Mesh => arcBlock(r0, r1, z0, z1, from, to, steps(from, to));
  return { left: [b, far] as Vec2, rest: (r0: number, r1: number, z0: number, z1: number) => part(r0, r1, z0, z1, b, far), mark: (r: number, z: number, t: number) => arcBlock(r - t, r, z, z + t, TAU / 4 - t / r / 2, TAU / 4 + t / r / 2, 1), clear: (from: number, to: number) => to < a || from > b };
}

export const components: GroupModule["components"] = {
  C_baffle(c) {
    const { k, gap } = look(c), n = c.p("round.of"), [ri, ro] = c.arr("baffle.r") as Vec2, t = c.p("baffle.sheet"), low = c.p("baffle.low"), [rs, s0, s1] = c.arr("baffle.shelf") as Vec3;
    const count = c.p("baffle.brackets"), half = c.p("baffle.bracket_half"), [b0, b1] = c.arr("baffle.bracket") as Vec2;
    const o = opened(c);
    if (o) {
      const { rest } = o, at = Array.from({ length: count }, (_, i) => (i + 1 / 2) / count * TAU).filter((a) => o.clear(a - half, a + half));
      return [
        k.part("sheet_steel", rest(ri, ri + t, low, s1), rest(ro - t, ro, low, s0 + t), rest(ri + t, ro - t, low, low + t), rest(ro, rs, s0, s0 + t), rest(ri + t, rs, s1 - t, s1), rest(rs - t, rs, s0 + t, s1 - t),
          o.mark(rs, s0, t), ...at.map((a) => arcBlock(b0, b1, s0, s1, a - half, a + half, 1))),
        k.part("wool", rest(ri + t + gap, ro - t - gap, low + t + gap, s0 + t), rest(ri + t + gap, rs - t - gap, s0 + t + gap, s1 - t - gap)),
      ];
    }
    // one closed skin of sheet, insulation inside: up the outer side, out along the shelf, and back over its top
    const skin = k.merge(
      ring(k, ri, ri + t, low, s1, 0, n), ring(k, ro - t, ro, low, s0 + t, 0, n), ring(k, ri + t, ro - t, low, low + t, 0, n),
      ring(k, ro, rs, s0, s0 + t, 0, n), ring(k, ri + t, rs, s1 - t, s1, 0, n), ring(k, rs - t, rs, s0 + t, s1 - t, 0, n));
    const brackets = Array.from({ length: count }, (_, i) => { const a = (i + 1 / 2) / count * TAU; return arcBlock(b0, b1, s0, s1, a - half, a + half, 1); });
    return [
      k.part("sheet_steel", skin, ...brackets),
      k.part("wool", ring(k, ri + t + gap, ro - t - gap, low + t + gap, s0 + t, 0, n), ring(k, ri + t + gap, rs - t - gap, s0 + t + gap, s1 - t - gap, 0, n)),
    ];
  },
  C_hole_ring(c) {
    const { k } = look(c), [r0, r1] = c.arr("throttle.r") as Vec2, [z0, z1] = c.arr("throttle.z") as Vec2, [h0, h1] = c.arr("throttle.hole") as Vec2, holes = c.p("throttle.holes"), step = TAU / holes;
    const o = opened(c);
    if (o) return k.part("sheet_steel", o.rest(r0, h0, z0, z1), o.rest(h1, r1, z0, z1), o.mark(r1, z0, c.p("baffle.sheet")), ...Array.from({ length: holes }, (_, i): Vec2 => [i * step, (i + 1 / 4) * step]).filter(([from, to]) => o.clear(from, to)).map(([from, to]) => arcBlock(h0, h1, z0, z1, from, to, 1)));
    // two plain rings, and between them a bridge from hole to hole
    return k.part("sheet_steel", ring(k, r0, h0, z0, z1, 0, c.p("round.of")), ring(k, h1, r1, z0, z1, 0, c.p("round.of")), ...Array.from({ length: holes }, (_, i) => arcBlock(h0, h1, z0, z1, i * step, (i + 1 / 4) * step, 1)));
  },
  C_concrete_shield(c) {
    const { k, gap } = look(c), seg = c.p("round.of"), [ri, ro] = c.arr("screen.r") as Vec2, [z0, z1] = c.arr("screen.z") as Vec2, t = c.p("screen.sheet"), [half, top] = c.arr("screen.window") as Vec2;
    const window = [{ at: TAU / 2, half: Math.asin(half / ri), z0, z1: top }], o = opened(c);
    if (o) { const s = { seg, arc: o.left }; return [k.part("sheet_steel", wall(ri, ri + t, z0, z1, window, s), wall(ro - t, ro, z0, z1, window, s), o.mark(ro, z0, t)), k.part("wool", wall(ri + t + gap, ro - t - gap, z0, z1, window, s))]; }
    return [k.part("sheet_steel", wall(ri, ri + t, z0, z1, window, { seg }), wall(ro - t, ro, z0, z1, window, { seg })), k.part("wool", wall(ri + t + gap, ro - t - gap, z0, z1, window, { seg }))];
  },
};
