// What is bolted on or stowed. The things that stand on the gunwale are placed by the boat's form, so that they stand on it wherever it is drawn.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import { bar } from "../../../generator/lattice.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { softBox } from "../../../generator/panels.ts";
import { bends, turned, TAU } from "../../../generator/skin.ts";
import { form } from "./lib/form.ts";

export const components: GroupModule["components"] = {
  C_steering_wheel: (c) => {
    const { kit } = c, [R, r] = c.arr("helm.rim") as Vec2, [hr, hd, sw, st, column] = c.arr("helm.hub") as number[], [n, m] = c.arr("small.faces") as Vec2;
    const rim = turned(kit, Array.from({ length: m }, (_, i): Vec2 => [R + r * Math.cos((i / m) * TAU), r * Math.sin((i / m) * TAU)]), n), spoke = kit.translate(kit.box(R - hr! + r / 2, sw!, st!), [(R + hr!) / 2, 0, -hd! / 2]);
    // three spokes: to both sides and down; the wheel's own z points at the helmsman
    return [kit.part("steel_bright", rim, kit.translate(kit.cylinder(hr!, hd!, { segments: n, bevel: hd! / 6 }), [0, 0, -hd!]), kit.translate(bar(r * 2, column! - hd!, m), [0, 0, -column!]), ...[TAU / 4, TAU / 2, -TAU / 4].map((a) => kit.rotate(spoke, [0, 0, 1], a)))];
  },
  C_control_lever: (c) => {
    const { kit } = c, [w, t, long, gt, gw] = c.arr("helm.lever") as number[], [pr, pl] = c.arr("helm.lever_pin") as Vec2, e = c.p("small.round");
    return kit.part("steel_bright", kit.translate(softBox(w!, t!, long!, e / 2), [0, 0, -w!]), kit.translate(softBox(gt!, gw!, gt!, e), [0, 0, long! - w! - gt! / 2]), kit.rotate(kit.cylinder(pr, pl, { segments: (c.arr("small.faces") as Vec2)[1] }), [1, 0, 0], TAU / 4));
  },
  C_rails: (c) => {
    const f = form(c), { kit } = c, [x0, x1, inn, high, r, bend] = c.arr("rails.bow") as number[], step = c.p("rails.step"), seg = (c.arr("small.faces") as Vec2)[1], n = Math.round((x1! - x0!) / step);
    const at = (x: number, s: number, over: number) => f.on(x, s * (f.sheer(x)[0] - inn!), over), tube = (line: Vec3[]) => kit.tubePath(line, r!, { segments: seg });
    const [g0, g1, off, gz, gb] = c.arr("rails.console") as number[], side = c.p("console.half"), grab = (s: number) => tube(bends([[g0!, s * side, 0], [g0!, s * (side + off!), 0], [g1!, s * (side + off!), 0], [g1!, s * side, 0]].map(([x, y]): Vec3 => [x!, y!, c.p("deck.sole") + gz!]), gb!));
    const [f0, f1, stands, fz, fb] = c.arr("rails.foot") as number[], face = (c.arr("console.profile") as number[][])[0]![0]!, foot = tube(bends([[face, f0!], [face - stands!, f0!], [face - stands!, f1!], [face, f1!]].map(([x, y]): Vec3 => [x!, y!, c.p("deck.sole") + fz!]), fb!));
    return kit.part("steel_bright", grab(1), grab(-1), foot, ...[1, -1].flatMap((s): Mesh[] => {
      const run = Array.from({ length: n - 1 }, (_, i) => at(x0! + ((i + 1) * (x1! - x0!)) / n, s, high!));
      return [tube([...bends([at(x0!, s, 0), at(x0!, s, high!), run[0]!], bend!).slice(0, -1), ...run.slice(0, -1), ...bends([run.at(-1)!, at(x1!, s, high!), at(x1!, s, 0)], bend!)]), ...(c.arr("rails.posts") as number[]).map((x) => tube([at(x, s, 0), at(x, s, high!)]))];
    }));
  },
  C_cleat: (c) => {
    const f = form(c), { kit } = c, [inn, long, wide, high, post] = c.arr("cleats.size") as number[], e = c.p("small.round");
    const one = kit.merge(kit.translate(softBox(long!, wide!, high! / 2, e), [0, 0, high! / 2]), ...[1, -1].map((s) => kit.translate(kit.cylinder(post!, high! / 2 + e, { segments: (c.arr("small.faces") as Vec2)[1] }), [(s * long!) / 5, 0, 0])));
    return kit.part("steel_bright", ...(c.arr("cleats.along") as number[]).flatMap((x) => [1, -1].map((s) => f.stand(one, x, s * (f.sheer(x)[0] - inn!)))));
  },
  C_bathing_ladder: (c) => {
    const f = form(c), { kit } = c, [long, half, r, bend] = c.arr("ladder.frame") as number[], [inn, y] = c.arr("ladder.at") as Vec2, platform = c.arr("hull.platform") as number[], x = f.aft - platform[0]! - inn, z = platform[4]! + r!, seg = (c.arr("small.faces") as Vec2)[1];
    const at = (along: number, s: number) => f.rake([x + along, y + s * half!, z]), tube = (line: Vec3[]) => kit.tubePath(line, r!, { segments: seg });
    return kit.part("steel_bright", tube(bends([at(0, -1), at(long!, -1), at(long!, 1), at(0, 1)], bend!)), ...(c.arr("ladder.rungs") as number[]).map((d) => tube([at(d, -1), at(d, 1)])));
  },
  C_fuel_tank: (c) => { const { kit } = c, [long, wide, high] = c.arr("tank.size") as Vec3; return kit.part("tank_grey", kit.translate(softBox(long, wide, high, c.p("small.round")), [c.p("tank.at"), 0, c.p("deck.sole") - (c.arr("deck.shell") as number[])[1]! - high])); },
  C_battery: (c) => { const { kit } = c, [long, wide, high] = c.arr("battery.size") as Vec3, [x, y] = c.arr("battery.at") as Vec2; return kit.part("battery_dark", kit.translate(softBox(long, wide, high, c.p("small.round")), [x, y, c.p("deck.sole")])); },
};
