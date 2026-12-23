// What the crew have round them: dashboard, five seats, steering wheel, screen, pedals.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../shared/math.ts";
import { ringOf, rounded, type Corner } from "../../../../generator/skin.ts";
import { block, blocks, six, wide } from "./plain.ts";

/** Drawings [ahead, up, rounding], each made solid between the two places across given first. */
const solids = (c: Ctx, key: string, edge: number, [x, y]: Vec2 = [0, 0]): Mesh[] => (c.arr(key) as unknown as [Vec2, ...Corner[]][]).map(([[a, b], ...o]) => c.kit.translate(wide(c.kit, rounded(o), a + y, b + y, edge), [x, 0, 0]));
/** The steering wheel round its own axle, which points up. */
export function steering(c: Ctx): Mesh[] {
  const k = c.kit, e = c.p("inside.edge"), n = c.p("inside.corners"), [r, t] = (c.arr("inside.wheel") as number[]).slice(3) as Vec2, [hub, high] = c.arr("inside.hub") as Vec2;
  return [ringOf(k, r - t, r + t, -t, t, 2 * n, t / 2), ...[0, 1, 2].map((q) => k.rotate(k.translate(k.box(r, 2 * t, t), [-r / 2, 0, -t]), [0, 0, 1], (q - 1) * Math.PI / 2)), k.translate(k.cylinder(hub, high, { segments: n, bevel: e }), [0, 0, -high / 2])];
}
export function inside(c: Ctx): { dark: Mesh[]; light: Mesh[]; bright: Mesh[] } {
  const k = c.kit, e = c.p("inside.edge"), n = c.p("inside.corners"), [x, y, z, r] = c.arr("inside.wheel") as unknown as [number, number, number, number], high = (c.arr("inside.hub") as number[])[1]!, column = k.translate(k.rotate(k.translate(k.cylinder(c.p("inside.column"), 1.6 * r, { segments: n }), [0, 0, -1.6 * r - high / 2 - e]), [0, 1, 0], -c.p("inside.wheel_lean")), [x, y, z]);
  const [sx, sy, sz, tall, broad, deep] = six(c, "screen.main"), housing = k.translate(k.rotate(k.translate(k.box(deep, broad, tall, { bevel: e }), [deep / 2, 0, -tall / 2]), [0, 0, 1], -c.p("screen.turn")), [sx, sy, sz]);
  const seats = (c.arr("inside.seats") as unknown as Vec2[]).flatMap((at) => solids(c, "inside.seat", c.p("inside.soft"), at)), dials = (c.arr("inside.dials") as unknown as Vec3[]).map((p) => k.translate(k.rotate(k.cylinder(p[2], e, { segments: 2 * n }), [0, 1, 0], -c.p("inside.dials_lean")), [c.p("inside.dials_at"), p[0], p[1]]));
  return { dark: [...solids(c, "inside.board", e), ...seats, column, housing, ...blocks(c, "inside.dark", e), block(k, six(c, "inside.floor"))], light: [...solids(c, "inside.board_low", e), ...blocks(c, "inside.light", e)], bright: dials };
}
