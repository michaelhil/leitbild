// What belongs to the building, only behind the cut: the pit, the ring that carries the vessels, a slice of the ground. Sizes: params/around.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, polar } from "../../../generator/skin.ts";
import { arcBlock } from "../../../generator/lattice.ts";
import { pierced } from "../../../generator/skin.ts";
import { BIG, type Row, type Window, look, wall } from "./lib/shapes.ts";

export const components: GroupModule["components"] = {
  C_pit(c) {
    const { k, gap } = look(c), end = c.p("look.ends"), arc: Vec2 = [end, TAU / 2 - end], [ri, rs, ro] = c.arr("pit.r") as Vec3, floor = c.p("pit.floor"), seat = c.p("pit.seat"), top = c.p("pit.top"), spare = c.p("pit.spare"), t = c.p("ducts.thick"), tw = c.p("warm_duct.thick");
    const [a0, a1] = c.arr("pit.slot") as Vec2, slot: Window = { at: (a0 + a1) / 2, half: (a1 - a0) / 2, z0: c.p("pit.slot_low"), z1: top };
    const [, low, , high, half] = (c.arr("ducts.lower") as unknown as Row[])[0]!, [, wl, , wh, wide] = (c.arr("warm_duct.rows") as unknown as Row[])[0]!, seen = (h: number) => Math.asin(h / ri);
    const holes = (c.arr("ducts.at") as number[]).slice(1).map((at): Window => ({ at, half: seen(half + t + spare), z0: low - t - spare, z1: high + t + spare }));
    return k.part("concrete",
      arcBlock(gap, ro, 0, floor, arc[0], arc[1], BIG), wall(ri, ro, floor, seat, [slot, ...holes, { at: TAU / 2, half: seen(wide + tw + spare), z0: wl - tw - spare, z1: wh + tw + spare }], { arc }),
      wall(rs, ro, seat, top, [slot], { arc }));
  },
  C_support_ring(c) {
    const { k } = look(c), end = c.p("look.ends"), [ri, ro] = c.arr("support.r") as Vec2, [z0, z1] = c.arr("support.z") as Vec2, t = c.p("support.plate"), piece = (r0: number, r1: number, a: number, b: number) => arcBlock(r0, r1, a, b, end, TAU / 2 - end, BIG);
    return k.part("support_steel", piece(ri, ro, z0, z0 + t), piece(ri, ro, z1 - t, z1), piece(ri + t, ri + 2 * t, z0 + t, z1 - t), piece(ro - 2 * t, ro - t, z0 + t, z1 - t));
  },
  C_ground(c) {
    const { k, gap } = look(c), [left, right, back] = c.arr("ground.box") as Vec3, [z0, z1] = c.arr("ground.z") as Vec2, r = c.p("ground.hole"), spare = c.p("ground.spare"), xs = c.p("stack.x"), rs = (c.arr("stack.r") as number[])[3]! + spare, t = c.p("ducts.thick");
    const half = (x: number, q: number, n: number): Vec2[] => Array.from({ length: n + 1 }, (_, i) => { const a = TAU / 2 * (1 - i / n); return [x + q * Math.cos(a), gap + q * Math.sin(a)]; });
    const [, , , , wide] = (c.arr("ducts.lower") as unknown as Row[])[1]!, at = c.p("ducts.hole"), h = wide + t + spare;
    const holes = (c.arr("ducts.at") as number[]).filter((a) => a < TAU / 2).map((a) => ([[at - h, -h], [at + h, -h], [at + h, h], [at - h, h]] as Vec2[]).map(([x, y]): Vec2 => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]));
    return k.part("ground", k.translate(pierced(k, [[left, gap], ...half(xs, rs, BIG / 2), ...half(0, r, BIG), [right, gap], [right, back], [left, back]], holes, z1 - z0), [0, 0, z0]));
  },
};
