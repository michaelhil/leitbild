// The two rods with their stems, and what they run in. Every rod's node stands on the axis of its own tube; tubes, throttles and coils stand in the model's frame.
// A rod is drawn where it hangs when it is out. Sizes: params/rods.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU } from "../../../generator/skin.ts";
import { aside, back, bar, behind, cutEdge, HAND, lathe, pins, ring, slab, SMALL, wall } from "./lib/shapes.ts";

/** The eighteen pins from height to height. */
const bundle = (c: Ctx, z0: number, z1: number, inset = 0): Mesh[] => { const [r, pitch] = c.arr("rod.pins") as Vec3; return pins(pitch!).map((at) => bar(c.kit, r!, z0 + inset, z1 - inset, at)); };
/** An end plate with its hole for the stem, its edge broken. */
const plate = (c: Ctx, z: number, hole: number): Mesh => { const [r, t] = c.arr("rod.plate") as number[]; return ring(c.kit, hole, r!, z, z + t!, c.p("look.edge")); };
/** The nose under a rod, hollow at the top for the stem, with the lower end plate. */
function nose(c: Ctx): Mesh {
  const [tip, thick, r, floor] = c.arr("rod.nose") as number[], [low] = c.arr("rod.absorber") as Vec2, [ro, t] = c.arr("rod.plate") as number[], hole = (c.arr("rod.pins") as Vec3)[2]!, e = c.p("look.edge");
  return c.kit.revolve([[0, tip!], [r! / 2, tip!], [r!, thick!], [r!, low - 2 * t!], [ro! - e, low - t!], [ro!, low - t! + e], [ro!, low], [hole, low], [hole, floor!], [0, floor!]], { segments: HAND });
}
/** The upper stem with its iron head: hidden in the closed tube below, held by the magnet above. */
function stem(c: Ctx) {
  const k = c.kit, r = c.p("stem.r"), [z0, z1] = c.arr("stem.high") as Vec2, [ro, groove, a, b, d, top] = c.arr("stem.head") as number[], e = c.p("look.edge");
  return [k.part("stem_steel", bar(k, r, z0, z1 - e, [0, 0], SMALL)), k.part("soft_iron", lathe(k, [[0, a!], [ro!, a!, e], [ro!, b!, e], [groove!, b!], [groove!, d!], [ro!, d!, e], [ro!, top!, e], [0, top!]]))];
}
const lowStem = (c: Ctx, i: 0 | 1) => c.kit.part("stem_steel", bar(c.kit, c.p("stem.r"), (c.arr("stem.low") as Vec2)[i], (c.arr("tube.upper") as Vec2)[1]));
const both = (c: Ctx, key: "place.low" | "place.high", make: () => Mesh[]): Mesh[] => (c.arr(key) as Vec2).flatMap((x) => aside(c.kit, x, ...make()));

export const components: GroupModule["components"] = {
  C_heavy_rod(c) {
    const k = c.kit, [z0, z1] = c.arr("rod.absorber") as Vec2, [, top] = c.arr("rod.ballast") as Vec2, [bore, out, over] = c.arr("rod.sleeve") as Vec3;
    return [k.part("absorber_dense", ...bundle(c, z0, z1)), k.part("rod_steel", nose(c), ring(k, bore, out, z1 - c.p("look.edge"), top + over, 0, SMALL))];
  },
  C_tungsten(c) {
    const k = c.kit, [z0, z1] = c.arr("rod.ballast") as Vec2, g = c.p("look.gap"), hole = (c.arr("rod.pins") as Vec3)[2];
    return [k.part("tungsten_gold", ...bundle(c, z0 + g, z1)), k.part("rod_steel", plate(c, z1, hole))];
  },
  C_light_rod(c) {
    const k = c.kit, [z0, z1] = c.arr("rod.absorber") as Vec2, [, t, r, high] = c.arr("rod.plate") as number[], hole = (c.arr("rod.pins") as Vec3)[2];
    return [k.part("absorber_light", ...bundle(c, z0, z1)), k.part("rod_steel", nose(c), plate(c, z1, hole), ring(k, hole, r!, z1 + t!, z1 + t! + high!, 0, SMALL))];
  },
  C_heavy_stem: stem, C_light_stem: stem,
  C_heavy_stem_low: (c) => lowStem(c, 0), C_light_stem_low: (c) => lowStem(c, 1),
  C_guide_tubes(c) {
    const k = c.kit, bore = c.p("tube.bore") / 2, [round, corner] = c.arr("tube.outer") as Vec2, [z0, z1] = c.arr("tube.channel") as Vec2, [z2, z3] = c.arr("tube.upper") as Vec2;
    const channel = k.translate(k.extrude(cutEdge(Array.from({ length: 4 }, (_, i): Vec2 => [corner * Math.cos(i * TAU / 6), corner * Math.sin(i * TAU / 6)]), [[0, bore]]), z1 - z0), [0, 0, z0]);
    // the opening in the lid; that of the light rod has a pocket for the latch
    const [open, pocket, low, p0, p1] = c.arr("tube.neck") as number[], [left, right] = c.arr("place.high") as Vec2, neck = (deep: boolean): Mesh => back(k, [[open!, low!], [round, low!], [round, 0], [open!, 0], ...(deep ? [[open!, p1!], [pocket!, p1!], [pocket!, p0!], [open!, p0!]] as Vec2[] : [])]);
    return k.part("tube_steel", ...behind(c, ...both(c, "place.low", () => [channel, wall(k, bore, round, z2, z3)]), ...aside(k, left, neck(false)), ...aside(k, right, neck(true))));
  },
  C_guide_tubes_closed(c) {
    const k = c.kit, bore = c.p("tube.bore") / 2, [round] = c.arr("tube.outer") as Vec2, [z0, z1] = c.arr("tube.closed") as Vec2, [hole, t] = c.arr("tube.bush") as Vec2;
    return k.part("tube_steel", ...both(c, "place.high", () => [k.revolve([[hole, z0], [round, z0], [round, z1], [hole, z1], [hole, z1 - t], [bore, z1 - t], [bore, z0 + t], [hole, z0 + t], [hole, z0]], { segments: HAND })]));
  },
  C_throttles: (c) => c.kit.part("foot_steel", ...behind(c, ...both(c, "place.low", () => [back(c.kit, c.arr("foot.profile") as Vec2[])]))),
  C_end_switches(c) {
    const k = c.kit, t = c.p("foot.can"), g = c.p("look.gap"), coils = [c.arr("foot.coil"), c.arr("foot.coil_high")] as number[][];
    return [k.part("copper", ...behind(c, ...both(c, "place.low", () => coils.map(([ri, ro, z0, z1]) => wall(k, ri!, ro!, z0!, z1!))))), k.part("can_steel", ...behind(c, ...both(c, "place.low", () => coils.flatMap(([ri, ro, z0, z1]) => [wall(k, ri!, ro! + t, z0! - t - g, z0! - g), wall(k, ri!, ro! + t, z1! + g, z1! + g + t)]))))];
  },
  C_latch(c) {
    const [r0, r1, half, z0, z1] = c.arr("latch.pawl") as number[];
    return c.kit.part("spring_red", slab(c.kit, [r0!, -half!, z0!], [r1!, half!, z1!], c.p("look.edge")));
  },
};
