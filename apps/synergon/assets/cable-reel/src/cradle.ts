// What stands still: two skids along X under the flanges, tied by beams, with a saddle before and behind the lowest point of each rim.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";

export const components: GroupModule["components"] = {
  C_cradle: (c) => {
    const { kit } = c, z = c.p("reel.axis"), r = c.p("reel.flange") / 2, y = (c.p("reel.between") + c.p("reel.thick")) / 2, [long, wide, high] = c.arr("skid.size") as Vec3, [flat, web] = c.arr("skid.section") as Vec2, [from, to, thick, gap] = c.arr("saddle.size") as number[], ties = c.arr("skid.ties") as number[], n = c.p("fine.arc"), shoe = c.p("saddle.shoe");
    const beam = (length: number) => [kit.box(length, wide!, flat!), kit.translate(kit.box(length, web!, high! - 2 * flat!), [0, 0, flat!]), kit.translate(kit.box(length, wide!, flat!), [0, 0, high! - flat!])];
    const under = (x: number, more: number) => z - Math.sqrt((r + gap! + more) ** 2 - x * x), xs = Array.from({ length: n + 1 }, (_, i) => from! + ((to! - from!) * i) / n);
    const plate = (lines: Vec2[], t: number) => kit.translate(kit.rotate(kit.extrude(lines, t), [1, 0, 0], Math.PI / 2), [0, t / 2, 0]);
    const saddle = [-1, 1].map((s) => kit.translate(plate([[from!, high!], [to! + high!, high!], ...xs.slice().reverse().map((x) => [x, under(x, shoe)] as Vec2)], flat!), [0, s * (thick! / 2 - flat!), 0]));
    const pad = plate([...xs.map((x) => [x, under(x, shoe)] as Vec2), ...xs.slice().reverse().map((x) => [x, under(x, 0)] as Vec2)], thick!), one = [...saddle, pad];
    const sides = [-1, 1].flatMap((s) => [...beam(long!), ...one, ...one.map((m) => kit.rotate(m, [0, 0, 1], Math.PI))].map((m) => kit.translate(m, [0, s * y, 0])));
    const stub = c.p("skid.over") / 2 - y - web! / 2, across = (x: number, at: number, long: number) => beam(long).map((m) => kit.translate(kit.rotate(m, [0, 0, 1], Math.PI / 2), [x, at, 0]));
    const tie = ties.flatMap((x) => [...across(x, 0, 2 * y - web!), ...[-1, 1].flatMap((s) => across(x, s * (y + (web! + stub) / 2), stub))]);
    return kit.part("steel_grey", ...sides, ...tie);
  },
};
