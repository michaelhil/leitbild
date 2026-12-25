// The core in outline, the barrel round it and the guide tubes above it. Sizes: params/core.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { HAND, SMALL, WIDE, eight, look, of, plain, put, rest, ring, six, steps, wall } from "./lib/shapes.ts";

const field = (r0: number, r1: number, z0: number, z1: number): Vec2[] => [[r0, z0], [r1, z0], [r1, z1], [r0, z1]];
export const components: GroupModule["components"] = {
  C_core_barrel(c) {
    const { k, gap } = look(c), [r0, r1, r2, r3] = c.arr("barrel.r") as number[], [z0, z1] = c.arr("barrel.z") as Vec2, [f0, f1, low] = c.arr("barrel.flange") as Vec3, [dw, d0, d1] = c.arr("barrel.duct") as Vec3, [gw, g0, g1] = c.arr("barrel.gas") as Vec3, half = c.p("places.half"), t = c.p("barrel.duct_wall");
    const windows = eight.flatMap((i) => [{ at: (2 * i + 1) * half, half: dw, z0: d0, z1: d1 }, { at: 2 * i * half, half: gw, z0: g0, z1: g1 }]);
    // the duct to a steam generator: floor, ceiling, two sides, from the barrel to its shell
    const G = (c.arr("places.generator") as Vec3)[0], shell = (c.arr("generator.shell") as Vec3)[0], from = (y: number) => Math.sqrt(r3! * r3! - y * y) + gap, to = (y: number) => G - Math.sqrt(shell * shell - y * y) - gap, w = dw + t;
    const ys = Array.from({ length: SMALL + 1 }, (_, i) => -w + 2 * w * i / SMALL), deck: Vec2[] = [...ys.map((y): Vec2 => [to(y), y]), ...ys.slice().reverse().map((y): Vec2 => [from(y), y])], side = (y: number): Vec2[] => { const a = Math.min(y, y + t), b = a + t; return [[from(b), a], [to(b) - t, a], [to(b) - t, b], [from(b), b]]; };
    const flat = (o: Vec2[], z: number, high: number) => k.translate(k.extrude(o, high), [0, 0, z]), duct = k.merge(flat(deck, d0 - t, t), flat(deck, d1, t), flat(side(dw), d0, d1 - d0), flat(side(-w), d0, d1 - d0));
    const ducts = eight.map((i) => k.rotate(duct, [0, 0, 1], (2 * i + 1) * half)), flange = ring(k, f0, f1, low, z1, 0, WIDE);
    // the light version: the hot lead is whole where the barrel is open, so that it is seen between the machines that stand there
    if (plain(c)) { const off = c.p("lead.off"), [, top] = c.arr("lead.levels") as Vec2, over = (c.arr("core.heights") as number[])[4]! + off, side = r0! - off; return [k.part("barrel_steel", rest(c, field(r0!, r3!, z0, low - gap)), flange, ...ducts), k.part("lead_hot", steps(k, over, [[side, top]], 0, WIDE))]; }
    return k.part("barrel_steel", wall(r0!, r1!, z0, low, windows), wall(r2!, r3!, z0, low, windows), flange, ring(k, r1!, r2!, z0, z0 + t * 4, 0, WIDE), ...ducts);
  },
  C_fuel(c) {
    const { k, gap } = look(c), [z0, z1, z2, z3, z4] = c.arr("core.heights") as number[], flats = c.p("core.assembly"), at = of(c, "fuel"), body = (a: number, b: number) => k.translate(k.extrude(six(flats), b - a - gap), [0, 0, a]), foot = k.translate(k.cylinder(c.p("core.foot"), z1! - z0! - gap, { segments: SMALL / 2 }), [0, 0, z0!]);
    const each = (m: ReturnType<typeof body>) => at.map((p) => put(k, m, p));
    if (plain(c)) return [k.part("fuel", ...each(body(z2!, z3!))), k.part("assembly_steel", ...each(k.merge(body(z0!, z2!), body(z3!, z4! + gap))), ...of(c, "heavy", "light", "control").map((p) => put(k, body(z0!, z4! + gap), p)))];
    return [k.part("fuel", ...each(body(z2!, z3!))), k.part("assembly_steel", ...each(k.merge(foot, body(z1!, z2!), body(z3!, z4!))))];
  },
  C_guide_tubes(c) { const { k } = look(c), [ro, ri, z0, z1] = c.arr("rods.guide") as number[], one = ring(k, ri!, ro!, z0!, z1!, 0, HAND); return k.part("guide_steel", ...of(c, "heavy", "light", "control").map((p) => put(k, one, p))); },
};
