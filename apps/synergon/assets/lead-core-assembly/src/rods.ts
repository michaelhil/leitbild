// The 169 rods and the grids that keep them apart. Seven rods stand on the cut: those are drawn with tube, pellets, ceramic and spring; the others are plain round bars, which is all one sees
// of them. The tubes are cut into lengths, each a node of its own, so that a run can colour them by the lead beside them. Sizes: params/rods.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, pierced } from "../../../generator/skin.ts";
import { FINE, lathe, lengths, net, ROD, round, six, upright } from "./lib/shapes.ts";

const rods = (c: Ctx) => net(c.p("rod.pitch"), c.p("rod.rings")), onCut = (c: Ctx) => ([, y]: Vec2) => Math.abs(y) < c.arr("rod.r")[0]!;
const at = (c: Ctx, mesh: Mesh, places: Vec2[]) => places.map(([x, y]) => c.kit.translate(mesh, [x, y, 0]));
/** One length of all the tubes; the lowest and the highest have a solid end. */
function tubes(c: Ctx, i: number) {
  const k = c.kit, [ro, ri] = c.arr("rod.r") as Vec2, all = lengths(c), [z0, z1] = all[i]!, end = c.p("rod.plug"), places = rods(c), low = i === 0, high = i === all.length - 1, [tail, up] = c.arr("rod.tail") as Vec2;
  const cut = low ? lathe(k, [[0, z0], [tail, z0], [tail, up], [ro, up], [ro, z1], [ri, z1], [ri, z0 + end], [0, z0 + end]], FINE) : high ? lathe(k, [[0, z1], [0, z1 - end], [ri, z1 - end], [ri, z0], [ro, z0], [ro, z1]], FINE) : lathe(k, [[ri, z0], [ro, z0], [ro, z1], [ri, z1]], FINE);
  return k.part("rod_steel", ...at(c, cut, places.filter(onCut(c))), ...at(c, upright(k, round(ro, ROD), z0, z1), places.filter((p) => !onCut(c)(p))));
}

export const components: GroupModule["components"] = {
  C_rods(c) {
    const k = c.kit, r = c.p("pellet.r"), g = c.p("pellet.groove"), [z0, z1] = c.arr("rod.fuel") as Vec2, n = Math.round((z1 - z0) / c.p("pellet.high")), h = (z1 - z0) / n, places = rods(c).filter(onCut(c)), [low, top] = c.arr("rod.high") as Vec2, end = c.p("rod.plug");
    const column = lathe(k, [[0, z0], ...Array.from({ length: n }, (_, i): Vec2[] => [[r - g, z0 + i * h], [r, z0 + i * h + g], [r, z0 + (i + 1) * h - g]]).flat(), [r - g, z1], [0, z1]], FINE);
    const [rs, wire, turn] = c.arr("pellet.spring") as Vec3, room = top - end - z1, turns = Math.floor(room / turn), one = lathe(k, [[rs - wire, z1], [rs + wire, z1], [rs + wire, z1 + 2 * wire], [rs - wire, z1 + 2 * wire]], FINE), spring = Array.from({ length: turns }, (_, i) => k.translate(one, [0, 0, (i + 1 / 2) * room / turns]));
    return [k.part("fuel_dark", ...at(c, column, places)), k.part("spring_steel", ...spring.flatMap((s) => at(c, s, places)), ...at(c, upright(k, round(c.p("pellet.stay"), FINE), low + end + c.p("look.gap"), z0 - c.p("look.gap")), places))];
  },
  ...Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`C_rods_${i + 1}`, (c: Ctx) => tubes(c, i)])),
  C_grids(c) {
    const k = c.kit, [out, inn] = c.arr("grid.rim") as Vec2, h = c.p("grid.high"), [t, w] = c.arr("grid.wall") as Vec2, [y0, y1] = c.arr("grid.drawn") as Vec2, p = c.p("rod.pitch"), places = rods(c), rim = pierced(k, six(out), [six(inn)], h);
    // a strip stands across the line between two neighbours, half way
    const strips = places.flatMap(([x, y]) => [0, 1, 2].flatMap((i) => { const a = TAU / 12 + i * TAU / 6, to: Vec2 = [x + p * Math.cos(a), y + p * Math.sin(a)], m = (y + to[1]) / 2; return m > y0 && m < y1 && places.some(([u, v]) => Math.hypot(u - to[0], v - to[1]) < t) ? [k.translate(k.rotate(k.box(t, w, h), [0, 0, 1], a), [(x + to[0]) / 2, m, 0])] : []; }));
    return k.part("grid_steel", ...(c.arr("grid.at") as number[]).flatMap((z) => [rim, ...strips].map((m) => k.translate(m, [0, 0, z]))));
  },
};
