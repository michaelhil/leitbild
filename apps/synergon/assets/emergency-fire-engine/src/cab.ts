// The cab: its skin in pieces with gaps between them, grilles, glass, mirrors, steps, yellow fields. How a cab is drawn stands in generator/lorry-cab.ts; its lamps in lamps.ts.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { arc, badge, bars, blocks, frame, headRounds, inside, looks, louvres, mirrors, pair, panels, piece, plate, roof, skin, wide } from "../../../generator/lorry-cab.ts";
import { faced } from "../../../generator/road-fittings.ts";
import type { Vec2, Vec3 } from "../../../shared/math.ts";
import type { Corner } from "../../../generator/skin.ts";

export const components: GroupModule["components"] = {
  C_cab(c: Ctx) {
    const k = c.kit, at = skin(c), e = c.p("cab.edge"), of = (key: string) => panels(c, at, key), all = (key: string) => c.arr(key) as unknown as Corner[][], [inner, outer, lined, lining] = c.arr("door.thick") as number[], rubber = c.arr("door.rubber") as Vec3, pane = c.arr("door.pane") as Vec3, windows = all("door.windows"), glazed = c.arr("door.glazed") as number[], steps = all("door.steps"), stepped = c.arr("door.stepped") as number[], [step0, step1, wider] = c.arr("door.step_back") as Vec3, close = c.p("cab.close");
    const grown = (w: Corner[], by: number): Corner[] => k.offsetOutline(w.map(([x, z]): Vec2 => [x, z]), by).map(([x, z], i): Corner => [x, z, w[i]![2]! + by]), side = (a: number, b: number, some: (i: number) => boolean) => all("door.panels").flatMap((o, i) => some(i) ? [plate(c, at, o, glazed.includes(i) ? [windows[glazed.indexOf(i)]!] : stepped.includes(i) ? [steps[stepped.indexOf(i)]!] : [], a, b)] : []);
    const flat = (o: Corner[], a: number, b: number) => plate(c, at, o, [], a, b), [mark0, mark1] = c.arr("cab.chequer") as Vec2, chequers = (c.arr("cab.chequers") as unknown as [number, number, number, number][]).map(([a, b, low, high]) => flat([[b, low], [a, low], [a, high], [b, high]], mark0, mark1));
    const [high, thick, level, stands] = c.arr("cab.badge") as unknown as [number, number, number, number], b = close ? badge(c, high, thick, c.p("badge.corners")) : { rim: [], enamel: [], stones: [], eyes: [] }, on = faced(k, at(0, level, stands), looks(at, 0, level, high)), [ax, az, r0, r1, right, left] = c.arr("cab.arch") as number[], [a0, a1] = c.arr("cab.arch_turn") as Vec2, room = close ? inside(c, at) : { dark: [], light: [], bright: [] };
    const [l0, l1] = c.arr("cab.roof_line") as Vec2, line = [0, 1, 2, c.p("skin.rear")].map((v): Vec3 => [v, l0, l1]), looking = mirrors(c), [dark0, dark1] = c.arr("door.darker_out") as Vec2;
    return [
      k.part("fire_red", ...pair(k, ...of("cab.red"), ...side(inner!, outer!, () => true)), roof(c, at, "cab.roof")),
      k.part("mark_yellow", ...pair(k, ...of("cab.yellow"), ...chequers, piece(c, at, [[mark0, mark1, 1], ...line])), ...b.eyes.map(on)),
      k.part("trim_dark", ...pair(k, ...of("cab.dark"), ...windows.map((w) => frame(c, at, grown(w, rubber[2]), grown(w, -rubber[2]), rubber[0], rubber[1])), ...all("door.darker").map((o) => flat(o, dark0, dark1)), ...steps.map((o) => flat(k.offsetOutline(o.map(([x, z]): Vec2 => [x, z]), wider).map(([x, z]): Corner => [x, z]), step0, step1)), wide(k, arc([ax!, az!], r0!, r1!, a0, a1, c.p("cab.arch_steps")), right!, left!), ...blocks(c, "cab.dark_left", e), ...looking.shells, ...bars(c, "cab.dark_bars")), ...(close ? louvres(c, at, "cab.louvres", c.arr("cab.louvre") as Vec2) : []), ...blocks(c, "cab.dark_blocks", e), ...bars(c, "cab.wipers"), ...b.enamel.map(on), ...room.dark),
      ...(close ? [k.part("cab_light", ...pair(k, ...side(lined!, lining!, (i) => i < 4), ...of("cab.lined")), roof(c, at, "cab.ceiling"), ...room.light)] : []),
      k.part("glass_clear", ...pair(k, ...windows.map((w) => flat(grown(w, -pane[2]), pane[0], pane[1]))), ...of("cab.glass")),
      k.part("rim_grey", ...pair(k, ...looking.glasses, ...(close ? headRounds(c, at).bowls : []), ...bars(c, "cab.rails"), ...blocks(c, "cab.treads", e / 2)), ...[...b.rim, ...b.stones].map(on), ...room.bright),
    ];
  },
};
