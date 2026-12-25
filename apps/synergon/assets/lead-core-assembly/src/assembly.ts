// The can of the assembly with foot, strainer and head, each drawn whole, and the latch that holds the foot in the plate under the core. Sizes: params/assembly.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { around, pierced } from "../../../generator/skin.ts";
import { bands, BIG, FINE, holes, lathe, net, ROD, round, six, slab } from "./lib/shapes.ts";

export const components: GroupModule["components"] = {
  C_can(c) {
    const k = c.kit, [out, inn] = c.arr("can.flats") as Vec2, [z0, z1] = c.arr("can.high") as Vec2;
    return k.part("can_steel", k.translate(pierced(k, six(out), [six(inn)], z1 - z0), [0, 0, z0]));
  },
  C_foot(c) {
    const k = c.kit, [flats, bore, z0, z1] = c.arr("foot.neck") as number[], [w, r, b0, b1] = c.arr("foot.bars") as number[], row = c.p("rod.pitch") * Math.sqrt(3) / 2, n = c.p("rod.rings"), bars = Array.from({ length: 2 * n + 1 }, (_, i) => (i - n) * row).filter((x) => Math.abs(x) + w! < r!);
    return k.part("foot_steel", lathe(k, [...c.arr("foot.outer") as Vec2[], ...c.arr("foot.inner") as Vec2[]]), k.translate(pierced(k, six(flats!), [round(bore!, BIG)], z1! - z0!), [0, 0, z0!]),
      ...net(c.p("rod.pitch"), n).filter(([, y]) => Math.abs(y) < c.arr("rod.r")[0]!).map(([x]) => { const [ro, ri, s0, s1] = c.arr("foot.socket") as number[]; return k.translate(lathe(k, [[ri!, s0!], [ro!, s0!], [ro!, s1!], [ri!, s1!]], FINE), [x, 0, 0]); }),
      ...bars.map((x) => { const y = Math.sqrt(r! * r! - (Math.abs(x) + w! / 2) ** 2); return slab(k, [x - w! / 2, -y, b0!], [x + w! / 2, y, b1!]); }));
  },
  C_strainer(c) {
    // the row of holes on the cut in small pieces with a hole each, the rows before and behind it in bands
    const k = c.kit, [r, z0, z1] = c.arr("strainer.disc") as Vec3, [hole, pitch] = c.arr("strainer.hole") as Vec3, h = pitch * Math.sqrt(3) / 4, [first, ...rest] = holes(c, c.arr("strainer.drawn")[0]!), x1 = first!.xs.at(-1)! + pitch / 2, x2 = Math.sqrt(r * r - h * h);
    const cells = first!.xs.map((x) => pierced(k, [[x - pitch / 2, -h], [x + pitch / 2, -h], [x + pitch / 2, h], [x - pitch / 2, h]], [round(hole, ROD, [x, 0])], z1 - z0)), ends = [-1, 1].map((s): Vec2[] => [[s * x1, -h], [s * x2, -h], [s * r, 0], [s * x2, h], [s * x1, h]]);
    const back = bands(c, [{ y: h, xs: [] }, ...rest]), front = back.map((o) => o.map(([x, y]): Vec2 => [x, -y]));
    return k.part("strainer_steel", ...[...cells, ...[...ends, ...back, ...front].map((o) => k.extrude(o, z1 - z0))].map((m) => k.translate(m, [0, 0, z0])));
  },
  C_head(c) {
    const k = c.kit, [bore, z0, z1] = c.arr("head.block") as Vec3;
    return k.part("head_steel", k.translate(pierced(k, six((c.arr("can.flats") as Vec2)[0]), [round(bore, BIG)], z1 - z0, c.p("look.edge")), [0, 0, z0]), lathe(k, c.arr("head.collar") as Vec2[]));
  },
  C_latch(c) {
    const k = c.kit, [nose, end, wide, z0, z1] = c.arr("latch.claw") as number[], h = (z1! - z0!) / 3;
    const claw = k.loft([-wide! / 2, wide! / 2].map((y) => ([[end!, z0!], [end!, z1!], [nose! + h, z1!], [nose!, z1! - h], [nose!, z0! + h], [nose! + h, z0!]] as Vec2[]).map(([x, z]): Vec3 => [x, y, z])));
    return k.part("latch_bronze", around(k, claw, c.p("latch.count")));
  },
};
