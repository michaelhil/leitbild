// The cab: its skin in pieces with gaps between them, glass, lamps, mirrors and steps; what is in it stands in lib/cab-inside.ts.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import type { Corner } from "../../../generator/skin.ts";
import { badge, faced } from "../../wheel-loader/src/lib/badge.ts";
import { frame, panels, plate, roof, skin } from "./lib/cab-skin.ts";
import { inside } from "./lib/cab-inside.ts";
import { arc, bars, blocks, pair, six, wide } from "./lib/plain.ts";

export const components: GroupModule["components"] = {
  C_cab(c: Ctx) {
    const k = c.kit, at = skin(c), e = c.p("cab.edge"), of = (key: string) => panels(c, at, key), corners = (key: string) => c.arr(key) as unknown as Corner[];
    const [inner, outer, lined, lining] = c.arr("door.thick") as number[], window = corners("door.window"), door = corners("door.outline"), quarter = corners("door.quarter"), rubber = c.arr("door.rubber") as Vec3, pane = c.arr("door.pane") as Vec3;
    const grown = (by: number): Corner[] => { const o = k.offsetOutline(window.map(([x, z]): Vec2 => [x, z]), by); return o.map(([x, z], i): Corner => [x, z, window[i]![2]! + by]); };
    const [high, thick, level] = c.arr("cab.badge") as Vec3, b = c.p("cab.close") ? badge(c, high, thick) : { rim: [], enamel: [], stones: [], eyes: [] }, on = faced(c, at(0, level, 0), [1, 0, 0]);
    const [ax, az, r0, r1, right, left] = c.arr("cab.arch") as number[], [a0, a1] = c.arr("cab.arch_turn") as Vec2, steps = c.p("cab.arch_steps");
    const lamp = (key: string) => (c.arr(key) as unknown as [number, number, number, number, number][]).map(([x, y, z, r, h]): Mesh => k.translate(k.cylinder(r, h, { segments: c.p("cab.corners"), bevel: e }), [x, y, z]));
    const rounds = (c.arr("cab.lamp_rounds") as unknown as Vec3[]).map(([v, z, r]) => { const p = at(v, z, 0), q = at(v, z, 1), l = k.cylinder(r, c.p("cab.lamp_out"), { segments: c.p("cab.corners") }); return k.translate(k.rotate(k.rotate(l, [0, 1, 0], Math.PI / 2), [0, 0, 1], Math.atan2(q[1] - p[1], q[0] - p[0])), at(v, z, c.p("cab.lamp_out"))); });
    const close = c.p("cab.close"), room = close ? inside(c) : { dark: [], light: [], bright: [] };
    return [
      k.part("cab_yellow", ...pair(k, ...of("cab.yellow"), plate(c, at, door, [window], inner!, outer!), plate(c, at, quarter, [], inner!, outer!)), roof(c, at, "cab.roof"), ...b.eyes.map(on)),
      k.part("cab_dark", ...pair(k, ...of("cab.dark"), frame(c, at, grown(rubber[2]), grown(-rubber[2]), rubber[0], rubber[1]), wide(k, arc([ax!, az!], r0!, r1!, a0, a1, steps), right!, left!), ...blocks(c, "cab.dark_left", e), ...bars(c, "cab.dark_bars")), ...of("cab.dark_middle"), ...blocks(c, "cab.dark_blocks", e), ...bars(c, "cab.wipers"), ...b.enamel.map(on), ...room.dark),
      k.part("tyre_black", ...of("cab.black")),
      k.part("cab_light", ...pair(k, plate(c, at, corners("door.lining"), [window], lined!, lining!), plate(c, at, quarter, [], lined!, lining!), ...of("cab.lined")), roof(c, at, "cab.ceiling"), ...room.light),
      k.part("glass_clear", ...pair(k, plate(c, at, grown(-pane[2]), [], pane[0], pane[1])), ...of("cab.glass")),
      k.part("lamp_clear", ...pair(k, ...of("cab.lamps"), ...rounds)),
      k.part("lamp_amber", ...pair(k, ...of("cab.amber")), ...lamp("cab.beacons")),
      k.part("rim_grey", ...pair(k, ...blocks(c, "cab.mirror_glass")), ...[...b.rim, ...b.stones].map(on), ...room.bright),
      k.part("rail_orange", ...pair(k, ...bars(c, "cab.rails"), ...blocks(c, "cab.treads", e))),
    ];
  },
  S_main_screen(c) { const [, , , high, broad] = six(c, "screen.main"), rim = c.p("screen.frame"); return c.kit.part("screen_dark", c.kit.translate(c.kit.sheet(broad - 2 * rim, high - 2 * rim), [-c.p("screen.lift"), 0, 0])); },
};
