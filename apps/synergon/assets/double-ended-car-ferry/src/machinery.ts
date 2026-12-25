// What stands inside the hull, for the cut. At each end: a battery room with four rows of cabinets, an engine room with two generator sets (a bed,
// an engine and a round generator each), and over the thruster its steering gear with a small motor on each side and the standing motor with its box.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import { alongX, block, ends, post, sides, type Six } from "./lib/plain.ts";

export const components: GroupModule["components"] = {
  C_machinery: (c) => {
    const k = c.kit, x = c.p("thruster.at"), n = c.p("motor.sides"), [low, high] = c.arr("gear.high") as number[], top = c.p("motor.top"), round = c.p("motor.round"), bevel = c.p("generator.bevel");
    const [sr, sh, sy] = c.arr("motor.steer") as number[], [deep, wide, tall, over] = c.arr("motor.box") as number[];
    const drive = [post(k, round, high!, top, n, [x, 0]), block(k, [x - round - deep!, x - round + bevel, -wide! / 2, wide! / 2, high! + over!, high! + over! + tall!], bevel)];
    const gear = [k.translate(k.cylinder(c.p("gear.round"), high! - low!, { segments: n, bevel }), [x, 0, low!]), ...sides(k, post(k, sr!, low!, low! + sh!, n, [x, sy!]))];
    // a generator set: its bed, the engine on it, the generator on the engine's shaft
    const bed = c.arr("generator.set") as unknown as Six, [e0, e1, ey0, ey1, etop] = c.arr("generator.engine") as number[], [g0, g1, gr, under] = c.arr("generator.dynamo") as number[];
    const set = [block(k, bed), block(k, [e0!, e1!, ey0!, ey1!, bed[5], etop!], bevel), k.translate(alongX(k, k.cylinder(gr!, g1! - g0!, { segments: n, bevel })), [g0!, (ey0! + ey1!) / 2, etop! - under! - gr!])];
    // a battery room: rows of cabinets, a gap between two
    const [r0, r1, y0, y1, z0, z1] = c.arr("battery.rack") as number[], [aside, count, gap] = c.arr("battery.rows") as number[], each = (r1! - r0!) / count!;
    const row = (y: number): Mesh[] => Array.from({ length: count! }, (_, i) => block(k, [r0! + i * each, r0! + (i + 1) * each - gap!, y, y + y1! - y0!, z0!, z1!]));
    return [k.part("steel_dark", ...ends(k, ...drive, ...sides(k, ...set))), k.part("deck_grey", ...ends(k, ...gear, ...sides(k, ...row(y0!), ...row(y0! + aside!))))];
  },
};
