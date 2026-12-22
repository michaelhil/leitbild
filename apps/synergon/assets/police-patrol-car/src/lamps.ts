// What lights up. Each group that lights together is one part, so that a page can switch it on by its word; the blue lights are two, so that they can flash in turn.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { dense, panel, softRect, type Surface } from "../../../generator/panels.ts";
import { rounded, type Corner } from "../../../generator/skin.ts";
import { shape } from "./lib/shape.ts";

type Four = [number, number, number, number];
function on(c: Ctx) {
  const k = shape(c), { kit } = c, depth = c.arr("lamp.depth") as Vec3, step = c.p("fine.line"), turn = c.p("fine.turn"), nose: Surface = (s, z, d) => k.wall(s, z, d), back: Surface = (s, z, d) => k.wall(k.whole - s, z, d);
  const glass = (key: number[], at: Surface, d0 = depth[0], d1 = depth[1]) => { const [a, b, z0, z1] = key as Four; return panel(dense(softRect(a, z0, b, z1, (z1 - z0) / 5, turn), step), at, d0, d1, { rings: 3, bevel: (d1 - d0) / 3 }); };
  const pan = (key: string, at: Surface) => panel(dense(rounded(c.arr(key) as Corner[], true, 0.0101, 1.6 / turn), step), at, -depth[1], depth[0], { rings: 5 }), both = (...m: Mesh[]) => m.flatMap((q) => [q, kit.mirrorY(q)]);
  return { k, kit, depth, step, turn, nose, back, glass, pan, both };
}
/** The blue lights' left half: roof, grille, under the rear window. */
function blue(c: Ctx) {
  const o = on(c), { kit } = c, [x, half, deep, high, round] = c.arr("blue.bar") as [number, number, number, number, number], [air, tray] = c.arr("blue.stands") as Vec2, low = o.k.roof(0, 0.75, 0)[2] + air, dark = c.p("blue.dark"), [d0, d1] = c.arr("blue.small") as Vec2;
  const hood = kit.translate(kit.extrude(softRect(-deep / 2, dark, deep / 2, half, [0, 0, round, round], o.turn), high, { bevelTop: c.p("blue.edge") }), [x, 0, low + tray]);
  const small = (key: string, at: Surface, d0: number, d1: number, more: number) => { const [s, z, w, h] = c.arr(key) as Four; return panel(softRect(s - w / 2 - more, z - h / 2 - more, s + w / 2 + more, z + h / 2 + more, h / 4, 2), at, d0, d1, { bevel: (d1 - Math.max(0, d0)) / 3 }); }, lift = c.p("blue.edge") / 2;
  return { lit: [hood, small("blue.front", o.nose, d0, d1, 0), small("blue.back", o.back, d0, d1, 0)], housing: [small("blue.front", o.nose, 0, d0, lift), small("blue.back", o.back, 0, d0, lift)], low, tray, x, half, deep, high, round, dark };
}
const turnLamp = (c: Ctx) => { const o = on(c); return [o.glass(c.arr("lamp.front_turn"), o.nose), o.glass(c.arr("lamp.rear_turn"), o.back)]; }, flip = (c: Ctx, m: Mesh[]) => m.map((q) => c.kit.mirrorY(q));

export const components: GroupModule["components"] = {
  C_lamp_head: (c) => { const o = on(c); return [c.kit.part("trim_dark", ...o.both(o.pan("lamp.front_pan", o.nose))), c.kit.part("lamp_clear", ...o.both(...(c.arr("lamp.head") as number[][]).map((q) => o.glass(q, o.nose))))]; },
  C_lamp_tail: (c) => { const o = on(c); return [c.kit.part("lamp_red", ...o.both(o.pan("lamp.rear_pan", o.back), o.glass(c.arr("lamp.tail"), o.back)))]; },
  C_lamp_brake: (c) => { const o = on(c), [half, v0, v1] = c.arr("lamp.high_brake") as Vec3, k = o.k, n = k.half, middle = k.house(n, v0, 0), top = k.house(n, v1, 0), at: Surface = (y, t, d) => [middle[0] + (top[0] - middle[0]) * t - d, y, middle[2] + (top[2] - middle[2]) * t]; return [c.kit.part("lamp_red", ...o.both(o.glass(c.arr("lamp.brake"), o.back)), panel(softRect(-half, 0, half, 1, 0), at, -o.depth[1], o.depth[2]))]; },
  C_lamp_reverse: (c) => { const o = on(c); return [c.kit.part("lamp_clear", ...o.both(o.glass(c.arr("lamp.reverse"), o.back)))]; },
  C_lamp_indicator_left: (c) => [c.kit.part("lamp_clear", ...turnLamp(c))],
  C_lamp_indicator_right: (c) => [c.kit.part("lamp_clear", ...flip(c, turnLamp(c)))],
  C_warning_lights: (c) => {
    const b = blue(c), { kit } = c, k = shape(c), [, , fy, fl, fw] = c.arr("blue.stands") as [number, number, number, number, number], g = c.p("blue.edge") / 2, core = kit.translate(kit.box(b.deep - 2 * g, 2 * (b.dark - g / 2), b.high - g), [b.x, 0, b.low + b.tray]);
    const tray = kit.translate(kit.extrude(softRect(-b.deep / 2 + g, -b.half + g, b.deep / 2 - g, b.half - g, b.round, c.p("fine.turn")), b.tray - g / 4), [b.x, 0, b.low]), foot = kit.translate(kit.box(fl, fw, b.low - 1.4), [b.x, fy, 1.4]);
    return [kit.part("trim_dark", core, tray, foot, kit.mirrorY(foot), ...b.housing, ...flip(c, b.housing))];
  },
  C_blue_left: (c) => [c.kit.part("lamp_blue", ...blue(c).lit)],
  C_blue_right: (c) => [c.kit.part("lamp_blue", ...flip(c, blue(c).lit))],
};
