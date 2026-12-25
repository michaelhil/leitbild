// The relief tank, its vent and its filter: what stands in the room beside the reactor. In the light version only this is drawn, closed. Sizes: params/tank.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, aim, pierced, polar, turned } from "../../../generator/skin.ts";
import { bends, pipe } from "../../../generator/lattice.ts";
import { lathe } from "./lib/shapes.ts";
import { domed, flange, inside, profile, rounds, tube } from "./lib/places.ts";
import { wall } from "./lib/shell.ts";

/** The height on the tank's outer or inner face from which a level pipe can start: moves a point straight out onto it. */
const onRound = (r: number) => (p: Vec3): Vec3 => { const a = Math.atan2(p[1], p[0]); return [r * Math.cos(a), r * Math.sin(a), p[2]]; };

export const components: GroupModule["components"] = {
  C_tank(c: Ctx) {
    const k = c.kit, [big, hand, small] = rounds(c), r = c.p("tank.across") / 2, t = c.p("tank.wall"), top = c.p("tank.top"), { ro, ri } = tube(c), [thick, wide] = c.arr("tank.nozzle") as Vec2, open = inside(c), places = [c.arr("tank.first"), c.arr("tank.second")] as Vec2[];
    const shell = wall(k, { outside: profile(c, t), inside: profile(c, 0), round: big, plain: c.arr("tank.rows")[0], holes: open ? [...places.map(([x, y]) => ({ x, y, r: ri, n: hand })), { at: 0, z: c.p("vent.z"), r: c.p("vent.bore") / 2, n: hand }, { at: Math.asin(c.arr("thermometer.sleeve")[3]! / r), z: c.p("thermometer.z"), r: c.p("thermometer.hole"), n: small }] : [] });
    const nozzles = places.flatMap(([x, y]) => [
      // from the domed end, a hair inside its wall, up to the flange
      pipe([[x, y, domed(c, t, x, y, 1)], [x, y, top - thick]], ro, open ? ri : 0, hand, { start: (p) => [p[0], p[1], domed(c, t / 2, p[0], p[1], 1)] }),
      k.translate(flange(c, k, open ? ri : 0, wide, thick, -1, hand), [x, y, top - thick]),
    ]);
    const [circle, leg] = c.arr("tank.legs") as Vec2, [foot, sole] = c.arr("tank.foot") as Vec2, count = c.p("tank.leg_count");
    const legs = Array.from({ length: count }, (_, i) => { const a = c.p("tank.legs_at") + i / count * TAU, [x, y] = polar(circle, a, 0); return [pipe([[x, y, sole], [x, y, domed(c, t, x, y, -1)]], leg, 0, small, { end: (p) => [p[0], p[1], domed(c, t / 2, p[0], p[1], -1)] }), k.translate(k.cylinder(foot, sole, { segments: small }), [x, y, 0])]; }).flat();
    const [mz, mr, cover, far, plate] = c.arr("tank.manhole") as number[], ma = c.p("tank.manhole_at"), at = (q: number, z: number): Vec3 => polar(q, ma, z), out: Vec3 = [Math.cos(ma), Math.sin(ma), 0];
    const manhole = [pipe([at(r, mz!), at(r + t + far!, mz!)], mr!, 0, hand, { start: onRound(r + t / 2) }), aim(k, flange(c, k, 0, cover!, plate!, 1, hand), at(r + t + far!, mz!), out)];
    const [bz, bo, , bf, bl] = c.arr("tank.blowdown") as number[], ba = c.p("tank.blowdown_at"), from: Vec3 = polar(r, ba, bz!), to: Vec3 = polar(r + t + bl!, ba, bz!);
    const blowdown = [pipe([from, to], bo!, 0, small * 2, { start: onRound(r + t / 2) }), aim(k, turned(k, [[0, 0], [bf!, 0], [bf!, thick], [0, thick]], small * 2), to, [Math.cos(ba), Math.sin(ba), 0])];
    return k.part("tank_steel", shell, ...nozzles, ...legs, ...manhole, ...blowdown);
  },
  C_tank_vent(c) {
    const k = c.kit, [, hand] = rounds(c), { ro, bend, steps } = tube(c), ri = c.p("vent.bore") / 2, r = c.p("tank.across") / 2 + c.p("tank.wall"), g = c.p("look.gap"), z = c.p("vent.z"), x = c.p("filter.at"), [, top] = c.arr("filter.z") as Vec2, [plate, thick] = c.arr("vent.collar") as Vec2;
    const line = bends([[r, 0, z], [x, 0, z], [x, 0, top + g]], bend, steps), start = (by: number) => (p: Vec3): Vec3 => [Math.sqrt((r + by) ** 2 - p[1] ** 2), p[1], p[2]], collar = pipe([[r, 0, z], [r + thick, 0, z]], plate, ro, hand, { start: start(g), end: start(g + thick) });
    return k.part("pipe_steel", pipe(line, ro, inside(c) ? ri : 0, hand, { start: start(g) }), collar);
  },
  C_vent_filter(c) {
    const k = c.kit, [big, hand, small] = rounds(c), g = c.p("look.gap"), x = c.p("filter.at"), r = c.p("filter.across") / 2, [low, high] = c.arr("filter.z") as Vec2, t = c.p("filter.wall"), { ro } = tube(c), neck = inside(c) ? ro + g : 0, [oz, oo, oi, of, ol] = c.arr("filter.outlet") as number[], [lid, half, at] = c.arr("filter.lid") as Vec3, [lc, lr] = c.arr("filter.legs") as Vec2, open = inside(c), move = (m: ReturnType<typeof k.box>) => k.translate(m, [x, 0, 0]);
    const line = (by: number): Vec2[] => { const q = r - by, a = high - by, b = low + by; return [[neck, a], [(neck + q) / 2, a], [q, a], [q, a - (a - b) / 3], [q, (a + b) / 2], [q, b + (a - b) / 5], [q, b], [q / 2, b], [0, b]]; };
    const body = open ? wall(k, { outside: line(0), inside: line(t), round: big, plain: 2, holes: [{ at: 0, z: oz!, r: oi!, n: hand }] }) : turned(k, [[0, low], [r, low], [r, high], [0, high]], big);
    const edge = turned(k, [[r + g, at - half], [lid, at - half], [lid, at + half], [r + g, at + half]], big), legs = Array.from({ length: 4 }, (_, i) => k.translate(k.cylinder(lr, low, { segments: small }), polar(lc, (i + 1 / 2) / 4 * TAU, 0)));
    const outlet = [pipe([[r, 0, oz!], [ol!, 0, oz!]], oo!, open ? oi! : 0, hand, { start: (p) => [Math.sqrt((r - t / 2) ** 2 - p[1] ** 2), p[1], p[2]] }), aim(k, turned(k, [[open ? oi! : 0, 0], [of!, 0], [of!, t * 4], [open ? oi! : 0, t * 4]], hand), [ol! - t * 4, 0, oz!], [1, 0, 0])];
    const steel = k.part("tank_steel", ...[body, edge, ...legs, ...outlet].map(move)); if (!open) return steel;
    const [pz, pt] = c.arr("filter.plate") as Vec2, [cc, co, ci, foot] = c.arr("filter.cartridge") as number[], n = c.p("filter.cartridge_count"), spots = Array.from({ length: n }, (_, i) => polar(cc!, i / n * TAU, 0));
    const circle = (q: number, m: number, cx = 0, cy = 0): Vec2[] => Array.from({ length: m }, (_, i) => [cx + q * Math.cos(i / m * TAU), cy + q * Math.sin(i / m * TAU)]);
    const plate = k.translate(pierced(k, circle(r - t - g, big), spots.map(([a, b]) => circle(ci!, small * 2, a, b)), pt), [0, 0, pz]), one = lathe(k, [[0, foot!], [co!, foot!], [co!, pz - g], [ci!, pz - g], [ci!, foot! + pt], [0, foot! + pt]], hand);
    return [steel, k.part("guide_steel", move(plate)), k.part("filter_media", ...spots.map((p) => move(k.translate(one, p))))];
  },
};
