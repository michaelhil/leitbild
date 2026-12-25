// The cab: its skin in pieces with gaps between them, grilles, glass, mirrors and steps, and what is in it. How a cab is drawn stands in generator/lorry-cab.ts.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { arc, badge, bars, blocks, frame, headRounds, inside, looks, louvres, mirrors, pair, panels, plate, roof, six, skin, wide } from "../../../generator/lorry-cab.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { faced } from "../../../generator/road-fittings.ts";
import type { Corner } from "../../../generator/skin.ts";

export const components: GroupModule["components"] = {
  C_cab(c: Ctx) {
    const k = c.kit, at = skin(c), e = c.p("cab.edge"), of = (key: string) => panels(c, at, key), corners = (key: string) => c.arr(key) as unknown as Corner[];
    const [inner, outer, lined, lining] = c.arr("door.thick") as number[], window = corners("door.window"), door = corners("door.outline"), quarter = corners("door.quarter"), rubber = c.arr("door.rubber") as Vec3, pane = c.arr("door.pane") as Vec3;
    const grown = (by: number): Corner[] => { const o = k.offsetOutline(window.map(([x, z]): Vec2 => [x, z]), by); return o.map(([x, z], i): Corner => [x, z, window[i]![2]! + by]); };
    const [high, thick, level, stands] = c.arr("cab.badge") as unknown as [number, number, number, number], close = c.p("cab.close"), b = close ? badge(c, high, thick, c.p("badge.corners")) : { rim: [], enamel: [], stones: [], eyes: [] }, on = faced(k, at(0, level, stands), looks(at, 0, level, high));
    const [ax, az, r0, r1, right, left] = c.arr("cab.arch") as number[], [a0, a1] = c.arr("cab.arch_turn") as Vec2, steps = c.p("cab.arch_steps"), room = close ? inside(c, at) : { dark: [], light: [], bright: [] }, looking = mirrors(c);
    return [
      k.part("cab_yellow", ...pair(k, ...of("cab.yellow"), plate(c, at, door, [window], inner!, outer!), plate(c, at, quarter, [], inner!, outer!)), roof(c, at, "cab.roof"), ...b.eyes.map(on)),
      k.part("cab_dark", ...pair(k, ...of("cab.dark"), frame(c, at, grown(rubber[2]), grown(-rubber[2]), rubber[0], rubber[1]), wide(k, arc([ax!, az!], r0!, r1!, a0, a1, steps), right!, left!), ...blocks(c, "cab.dark_left", e), ...looking.shells, ...bars(c, "cab.dark_bars")), ...of("cab.dark_middle"), ...of("cab.black"), ...(close ? louvres(c, at, "cab.louvres", c.arr("cab.louvre") as Vec2) : []), ...blocks(c, "cab.dark_blocks", e), ...bars(c, "cab.wipers"), ...b.enamel.map(on), ...room.dark),
      k.part("cab_light", ...pair(k, plate(c, at, corners("door.lining"), [window], lined!, lining!), plate(c, at, quarter, [], lined!, lining!), ...of("cab.lined")), roof(c, at, "cab.ceiling"), ...room.light),
      k.part("glass_clear", ...pair(k, plate(c, at, grown(-pane[2]), [], pane[0], pane[1])), ...of("cab.glass")),
      k.part("lamp_amber", ...pair(k, ...of("cab.amber"))),
      k.part("rim_grey", ...pair(k, ...looking.glasses, ...(close ? headRounds(c, at).bowls : []), ...blocks(c, "cab.treads", e / 2)), ...[...b.rim, ...b.stones].map(on), ...room.bright),
      k.part("rail_orange", ...pair(k, ...bars(c, "cab.rails"))),
    ];
  },
  S_main_screen(c) { const [, , , high, broad] = six(c, "screen.main"), rim = c.p("screen.frame"); return c.kit.part("screen_dark", c.kit.translate(c.kit.sheet(broad - 2 * rim, high - 2 * rim), [-c.p("screen.lift"), 0, 0])); },
};
