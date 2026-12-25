// What sits in and on the tank: its water, the spreaders under it, the flaps that let gas back into the pipes, the gauge and the thermometer. Sizes: params/fittings.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, aim, cellPlate, polar, turned } from "../../../generator/skin.ts";
import { pipe } from "../../../generator/lattice.ts";
import { slab } from "./lib/shapes.ts";
import { domed, rounds, tube } from "./lib/places.ts";
import { wall } from "./lib/shell.ts";

const spots = (c: Ctx) => [c.arr("tank.first"), c.arr("tank.second")] as Vec2[];

/** The housing of a flap, its axis along x, with its mouth towards the pipe on the left. */
export function housing(c: Ctx) {
  const k = c.kit, [, hand] = rounds(c), [x0, x1, ro, ri] = c.arr("breaker.housing") as number[], t = c.p("breaker.seat"), bore = c.p("breaker.bore") / 2;
  return k.rotate(turned(k, [[bore, x0!], [ro!, x0!], [ro!, x1!], [bore, x1!], [bore, x1! - t], [ri!, x1! - t], [ri!, x0! + t], [bore, x0! + t]], hand), [0, 1, 0], TAU / 4);
}
/** The flap, hanging from its hinge: the origin is on the hinge. */
export function flap(c: Ctx) {
  const k = c.kit, [, hand] = rounds(c), [r, t, , up] = c.arr("breaker.flap") as number[], disc = k.translate(k.rotate(k.cylinder(r!, t!, { segments: hand }), [0, 1, 0], -TAU / 4), [0, 0, -up!]);
  return k.merge([disc, slab(k, [-t! * 2, -t!, -up!], [-t!, t!, t!])]);
}

export const components: GroupModule["components"] = {
  C_tank_water(c) {
    const k = c.kit, g = c.p("water.gap"), level = c.p("water.level"), [y0, y1] = c.arr("water.sheet") as Vec2, { ro } = tube(c), n = c.p("water.steps"), r = c.p("tank.across") / 2 - g, [low] = c.arr("tank.straight") as Vec2, [x] = c.arr("tank.first") as Vec2, [foot] = c.arr("spreader.z") as Vec2, [tr, tx] = c.arr("thermometer.sleeve") as Vec2, tz = c.p("thermometer.z"), [half] = c.arr("climb.plate") as Vec2, back = c.p("water.core");
    // what stands in the pipe below the sheets that climb is a sheet of its own; the outline of the water in the cut, round the pipe that stands in it and the thermometer
    const bottom = Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = Math.PI + i / n * Math.PI, q = r * Math.cos(a); return [q, domed(c, -g, q, 0, -1)]; }), sleeve = tr + g, outline: Vec2[] = [...bottom, [r, low], [r, tz - sleeve], [tx - sleeve, tz - sleeve], [tx - sleeve, tz + sleeve], [r, tz + sleeve], [r, level], [x + ro + g, level], [x + ro + g, foot - g], [x - ro - g, foot - g], [x - ro - g, level], [-r, level], [-r, low]];
    return k.part("tank_water", k.translate(k.rotate(k.extrude(outline.filter((p, i) => i === 0 || Math.hypot(p[0] - outline[i - 1]![0], p[1] - outline[i - 1]![1]) > g / 9), y1 - y0), [1, 0, 0], TAU / 4), [0, y1, 0]), slab(k, [x - half, back, foot + c.p("spreader.end") + g], [x + half, back + g, c.p("climb.rest")]));
  },
  C_spreaders(c) {
    const k = c.kit, [, hand] = rounds(c), { ro, ri } = tube(c), g = c.p("look.gap"), [foot, first] = c.arr("spreader.z") as Vec2, [count, rows] = c.arr("spreader.rows") as Vec2, hole = c.p("spreader.hole"), pitch = c.p("spreader.pitch"), end = c.p("spreader.end"), clear = c.p("spreader.clear"), t = c.p("tank.wall"), z = c.p("breaker.z"), r = c.p("breaker.bore") / 2;
    // the sleeve with holes: a grid of cells round the pipe, two for each hole and its neighbour, and as many upwards
    const low = first - pitch * (rows - 1) - hole, half = hole / 2 / ro, cols = count * 2, heights = [foot + end, ...Array.from({ length: rows }, (_, i) => first - pitch * (rows - 1 - i)).flatMap((q) => [q - hole / 2, q + hole / 2]), first + pitch], angle = (i: number) => { const q = (i >> 1) / count * TAU; return i % 2 ? q + half : q - half; };
    if (low < foot + end) throw new Error("spreader: its lowest holes lie in the plate that closes it");
    const sieve = cellPlate(k, cols, heights.length - 1, (i, j) => !(i % 2 === 0 && j % 2 === 1), (i, j, side) => polar(side ? ro : ri, angle(i), heights[j]!), true), above = first + pitch, mid = [z - pitch * 4, z + pitch * 4] as Vec2;
    const at = ([x, y]: Vec2) => {
      const upper = pipe([[x, y, mid[1]], [x, y, domed(c, -clear, x, y, 1)]], ro, ri, hand, { end: (p) => [p[0], p[1], domed(c, -clear, p[0], p[1], 1)] });
      const rows = [mid[1], z + r * 2, z, z - r * 2, mid[0]], piece = wall(k, { outside: rows.map((q): Vec2 => [ro, q]), inside: rows.map((q): Vec2 => [ri, q]), round: hand, holes: [{ at: 0, z, r, n: hand / 2 }] });
      return [upper, ...[sieve, turned(k, [[0, foot], [ro, foot], [ro, foot + end], [0, foot + end]], hand), turned(k, [[ri, above], [ro, above], [ro, mid[0]], [ri, mid[0]]], hand), piece].map((m) => k.translate(m, [x, y, 0]))];
    };
    return k.part("pipe_steel", ...spots(c).flatMap(at));
  },
  C_breaker(c) {
    const k = c.kit, [, hand] = rounds(c), { ro } = tube(c), g = c.p("look.gap"), z = c.p("breaker.z"), [no, nx] = c.arr("breaker.neck") as Vec2, r = c.p("breaker.bore") / 2, neck = pipe([[ro, 0, 0], [nx, 0, 0]], no, r, hand / 2, { start: (p) => [Math.sqrt((ro + g) ** 2 - p[1] ** 2), p[1], p[2]] }), [, , out, up] = c.arr("breaker.flap") as number[], second = c.arr("tank.second") as Vec2;
    const whole = [housing(c), neck], still = k.translate(flap(c), [out! + second[0], second[1], z + up!]);
    return [k.part("valve_steel", ...spots(c).flatMap(([x, y]) => whole.map((m) => k.translate(m, [x, y, z])))), k.part("flap_yellow", still)];
  },
  C_flap: (c) => c.kit.part("flap_yellow", flap(c)),
  C_level_gauge(c) {
    const k = c.kit, [, , small] = rounds(c), a = c.p("gauge.at"), [r, z0, z1, ro, bore] = c.arr("gauge.pipe") as number[], [low, high, arm] = c.arr("gauge.arms") as Vec3, [f0, f1, half, out] = c.arr("gauge.flags") as number[], from = c.p("tank.across") / 2 + c.p("tank.wall") + c.p("look.gap"), put = (m: ReturnType<typeof k.box>) => k.rotate(m, [0, 0, 1], a), level = c.p("water.level");
    const flags = (z: number, to: number) => put(slab(k, [r! + ro!, -half!, z], [r! + out! + half!, half!, to]));
    return [k.part("gauge_steel", put(k.translate(turned(k, [[bore!, z0!], [ro!, z0!], [ro!, z1!], [bore!, z1!]], small), [r!, 0, 0])), ...[low, high].map((z) => put(pipe([[from, 0, z], [r!, 0, z]], arm, 0, small, { start: (p) => [Math.sqrt(from ** 2 - p[1] ** 2), p[1], p[2]] })))), k.part("flag_blue", flags(f0!, level)), k.part("flag_white", flags(level + c.p("look.gap"), f1!))];
  },
  C_tank_thermometer(c) {
    const k = c.kit, [, , small] = rounds(c), z = c.p("thermometer.z"), [r, x0, x1, y] = c.arr("thermometer.sleeve") as number[], [hr, h0, h1] = c.arr("thermometer.head") as Vec3, along = (m: ReturnType<typeof k.box>, x: number) => aim(k, m, [x, y!, z], [1, 0, 0]);
    return [k.part("gauge_steel", along(k.cylinder(r!, x1! - x0!, { segments: small }), x0!)), k.part("gauge_blue", along(k.cylinder(hr, h1 - h0, { segments: small }), h0))];
  },
};
