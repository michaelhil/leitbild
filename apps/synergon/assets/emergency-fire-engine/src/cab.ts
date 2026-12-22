// The cab: its skin in pieces with gaps between them, glass, mirrors, steps, yellow fields; what is in it stands in lib/cab-inside.ts, its lamps in lamps.ts.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../shared/math.ts";
import type { Corner } from "../../../generator/skin.ts";
import { badge, faced } from "../../wheel-loader/src/lib/badge.ts";
import { frame, panels, plate, roof, skin } from "./lib/cab-skin.ts";
import { inside, steering } from "./lib/cab-inside.ts";
import { arc, bars, blocks, pair, six, wide } from "./lib/plain.ts";

export const components: GroupModule["components"] = {
  C_cab(c: Ctx) {
    const k = c.kit, at = skin(c), e = c.p("cab.edge"), of = (key: string) => panels(c, at, key), all = (key: string) => c.arr(key) as unknown as Corner[][], [inner, outer, lined, lining] = c.arr("door.thick") as number[], rubber = c.arr("door.rubber") as Vec3, pane = c.arr("door.pane") as Vec3, windows = all("door.windows"), glazed = c.arr("door.glazed") as number[], close = c.p("cab.close");
    const grown = (w: Corner[], by: number): Corner[] => k.offsetOutline(w.map(([x, z]): Vec2 => [x, z]), by).map(([x, z], i): Corner => [x, z, w[i]![2]! + by]), side = (a: number, b: number, some: (i: number) => boolean) => all("door.panels").flatMap((o, i) => some(i) ? [plate(c, at, o, glazed.includes(i) ? [windows[glazed.indexOf(i)]!] : [], a, b)] : []);
    const flat = (o: Corner[], a: number, b: number) => plate(c, at, o, [], a, b), [mark0, mark1] = c.arr("cab.chequer") as Vec2, chequers = (c.arr("cab.chequers") as unknown as [number, number, number, number][]).map(([a, b, low, high]) => flat([[b, low], [a, low], [a, high], [b, high]], mark0, mark1));
    const [high, thick, level] = c.arr("cab.badge") as Vec3, b = close ? badge(c, high, thick) : { rim: [], enamel: [], stones: [], eyes: [] }, on = faced(c, at(0, level, 0), [1, 0, 0]), [ax, az, r0, r1, right, left] = c.arr("cab.arch") as number[], [a0, a1] = c.arr("cab.arch_turn") as Vec2, room = close ? inside(c) : { dark: [], light: [], bright: [] };
    const [l0, l1] = c.arr("cab.roof_line") as Vec2, line = [0, 1, 2].map((v): Vec3 => [v, l0, l1]), rear = c.p("skin.rear");
    return [
      k.part("fire_red", ...pair(k, ...of("cab.red"), ...side(inner!, outer!, () => true)), roof(c, at, "cab.roof")),
      k.part("mark_yellow", ...pair(k, ...of("cab.yellow"), ...chequers, ...panels({ ...c, arr: (key: string) => key === "line" ? [[[mark0, mark1, 1], ...line, [rear, l0, l1]]] : c.arr(key) } as unknown as Ctx, at, "line")), ...b.eyes.map(on)),
      k.part("trim_dark", ...pair(k, ...of("cab.dark"), ...windows.map((w) => frame(c, at, grown(w, rubber[2]), grown(w, -rubber[2]), rubber[0], rubber[1])), ...all("door.darker").map((o) => flat(o, 0, .004)), wide(k, arc([ax!, az!], r0!, r1!, a0, a1, c.p("cab.arch_steps")), right!, left!), ...blocks(c, "cab.dark_left", e), ...bars(c, "cab.dark_bars")), ...of("cab.slats"), ...blocks(c, "cab.dark_blocks", e), ...bars(c, "cab.wipers"), ...b.enamel.map(on), ...room.dark),
      ...(close ? [k.part("cab_light", ...pair(k, ...side(lined!, lining!, (i) => i < 4), ...of("cab.lined")), roof(c, at, "cab.ceiling"), ...room.light)] : []),
      k.part("glass_clear", ...pair(k, ...windows.map((w) => flat(grown(w, -pane[2]), pane[0], pane[1]))), ...of("cab.glass")),
      k.part("rim_grey", ...pair(k, ...blocks(c, "cab.mirror_glass"), ...bars(c, "cab.rails"), ...blocks(c, "cab.treads", e / 2)), ...[...b.rim, ...b.stones].map(on), ...room.bright),
    ];
  },
  C_steering_wheel: (c) => c.kit.part("trim_dark", ...steering(c)),
  S_main_screen(c) { const [, , , high, broad] = six(c, "screen.main"), rim = c.p("screen.frame"); return c.kit.part("screen_dark", c.kit.translate(c.kit.sheet(broad - 2 * rim, high - 2 * rim), [-c.p("screen.lift"), 0, 0])); },
};
