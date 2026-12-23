// The whole drive once more, one quarter as high, with the rod's way open to the front: a rod that comes out of its foot in four tubes, lines on a board, and
// the two pointers. Drawn about its own axis; what moves is drawn with the control rods all the way in.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { ringOf } from "../../../generator/skin.ts";
import { ROUND, bay, half, upright } from "./lib/shapes.ts";

/** One of the two pointers, on the side `side`: its lower edge points at its height. */
const pointer = (c: Ctx, side: 1 | -1) => { const [tip, end, high, y0, y1] = c.arr("small.pointer") as [number, number, number, number, number], p: Vec2[] = [[side * tip, 0], [side * end, 0], [side * end, high]]; return upright(c.kit, p, y0, y1 - y0); };
/** One of the four tubes of the rod, its upper end at the lowest line; the innermost comes out furthest. */
const tube = (i: number) => (c: Ctx) => { const d = c.arr("small.rods")[i]!, [wall, long] = c.arr("small.rod_wall") as Vec2; return [c.kit.part("rod_steel", ringOf(c.kit, d / 2 - wall, d / 2, -long, 0, ROUND))]; };

export const components: GroupModule["components"] = {
  C_small_drive(c) {
    const k = c.kit, [w, back, z0, z1] = c.arr("small.base") as [number, number, number, number], [o, i, top] = c.arr("small.tube") as Vec3, g = c.p("view.gap"), wide = c.arr("small.rods")[0]! / 2 + g, wall = o / 2 - i / 2, zero = c.p("small.zero"), shift: Vec3 = [0, c.p("view.back"), 0];
    const [bw, b0, b1, bz0, bz1] = c.arr("small.board") as [number, number, number, number, number], [m0, m1, m2, t] = c.arr("small.marks") as [number, number, number, number], n = c.p("small.mark_count"), lines = Array.from({ length: n }, (_, j) => [zero + (c.p("small.travel") * j) / (n - 1), j % (n - 1) ? m1 : m2] as const);
    const line = (z: number, to: number, side: number) => k.translate(k.box(to - m0, t, t), [side * (m0 + to) / 2, b0 - t / 2, z - t / 2]);
    return [
      k.part("coil_iron", k.translate(bay(k, w, back, 0, wide, z0, z1), shift)),
      k.part("small_tube", half(c, [[i / 2, z1 + g], [i / 2, top - wall], [g, top - wall], [g, top], [o / 2, top], [o / 2, z1 + g]])),
      k.part("board", k.translate(k.box(bw, b1 - b0, bz1 - bz0, { bevel: t / 2 }), [0, (b0 + b1) / 2, bz0])),
      k.part("mark", lines.flatMap(([z, to]) => [line(z, to, 1), line(z, to, -1)])),
    ];
  },
  C_small_rod_1: tube(3), C_small_rod_2: tube(2), C_small_rod_3: tube(1), C_small_rod_4: tube(0),
  C_counter_pointer: (c) => [c.kit.part("counter_blue", pointer(c, -1))],
  C_indicator_pointer: (c) => [c.kit.part("indicator_orange", pointer(c, 1))],
};
