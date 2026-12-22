// The cab as blocks with glass between them, and what the driver sees inside.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2 } from "../../../generator/math.ts";
import { ringOf } from "../../../generator/skin.ts";
import { block, pair, six, sixes, wide } from "./lib/plain.ts";

const DARK = "cab_dark";
export const components: GroupModule["components"] = {
  C_cab(c) {
    const k = c.kit, e = c.p("cab.edge"), n = c.p("cab.corners"), line = (key: string) => c.arr(key) as unknown as Vec2[], [from, to] = c.arr("cab.post_wide") as Vec2, half = c.p("cab.screen_wide"), [near, far] = c.arr("cab.side_glass_wide") as Vec2;
    const [x, y, z, r, t] = c.arr("inside.wheel") as unknown as [number, number, number, number, number], lean = c.p("inside.wheel_lean"), board = c.p("inside.board_wide"), ring = ringOf(k, r - t, r + t, -t, t, 2 * n, t / 2), spokes = [0, 1].map((q) => k.rotate(k.translate(k.box(2 * r - t, 2 * t, t), [0, 0, -t / 2]), [0, 0, 1], q * Math.PI / 2)), under = c.p("inside.column");
    const steering = [ring, ...spokes, k.translate(k.cylinder(under, r, { segments: n }), [0, 0, -r])].map((m) => k.translate(k.rotate(m, [0, 1, 0], -lean), [x, y, z]));
    const [sx, sy, sz, high, broad, deep] = six(c, "screen.main"), housing = k.translate(k.rotate(k.translate(k.box(deep, broad, high), [deep / 2, 0, -high / 2]), [0, 0, 1], -c.p("screen.turn")), [sx, sy, sz]), [bx, by, bz, br, bh] = c.arr("cab.beacon") as unknown as [number, number, number, number, number];
    return [k.part("cab_yellow", ...sixes(c, "cab.walls").map((b) => block(k, b, e)), ...pair(k, wide(k, line("cab.post"), from, to), block(k, six(c, "cab.rear_post")))),
      k.part(DARK, block(k, six(c, "cab.grille")), ...pair(k, ...sixes(c, "cab.mirror").map((b) => block(k, b))), wide(k, line("inside.board"), -board, board), ...sixes(c, "inside.seat").map((b) => block(k, b, e)), ...steering, housing),
      k.part("glass_clear", wide(k, line("cab.screen_glass"), -half, half), ...pair(k, wide(k, line("cab.side_glass"), near, far))),
      k.part("lamp_clear", ...pair(k, block(k, six(c, "cab.lamp")))), k.part("lamp_amber", k.translate(k.cylinder(br, bh, { segments: n }), [bx, by, bz]))];
  },
  S_main_screen(c) { const [, , , high, broad] = six(c, "screen.main"), rim = c.p("screen.frame"); return c.kit.part("screen_dark", c.kit.translate(c.kit.sheet(broad - 2 * rim, high - 2 * rim), [-c.p("screen.lift"), 0, 0])); },
};
