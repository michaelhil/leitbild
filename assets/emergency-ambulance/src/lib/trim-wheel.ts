// A wheel with its brake, turned about Z with the outside up; the caller stands it on its axle.
// The tyre is drawn round, not pressed flat where it stands: it turns, and the flat would turn with it. What the load presses flat lies in the ground instead.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Part } from "../../../../generator/kit.ts";
import { bar, lattice, polar } from "../../../../generator/lattice.ts";
import type { Vec2 } from "../../../../generator/math.ts";
import { TAU, around, turned } from "../../../../generator/skin.ts";
import { of } from "./trim-fit.ts";

/** Tyre and brake, rim. */
export function wheel(c: Ctx): Part[] {
  const k = c.kit, { n, a, l } = of(c, "wheel"), dish = l("dish"), seg = n("rim_faces"), [windows, w0, w1] = a("windows") as [number, number, number], t = n("rim_thickness"), each = seg / windows, [bolts, pitch, flats, high, face] = a("nuts") as [number, number, number, number, number];
  const [R, half] = a("tyre") as [number, number], section = l("tyre_wall").map(([r, y]): Vec2 => [r! * R, y! * half]);
  const tyre = turned(k, [...section, ...a("tyre_back").map((i) => section[i]!).map(([r, y]): Vec2 => [r, -y])], n("tyre_faces"), { crease: (n("tyre_crease") * 360) / TAU });
  const rim = lattice(seg, dish.length - 1, (i, j, s) => polar(dish[j]![0]! - (s ? 0 : dish[j]![2]! * t), (i / seg) * TAU, dish[j]![1]! - (s ? 0 : t)), { wrap: true, open: (i, j) => i % each < each / 2 && j >= w0 && j < w1, coarse: n("rim_inside"), ...(c.p("body.hidden") ? {} : { face: 1 as const }) });
  const drum = k.cylinder(a("brake")[0]!, a("brake")[1]!, { segments: seg / 4 });
  return [
    k.part("tyre", tyre, k.translate(drum, [0, 0, a("brake")[2]!])),
    k.part("alloy", rim, ...(c.p("trim.small_trim") ? [around(k, k.translate(bar(flats / Math.sqrt(3), high, 6), [pitch, 0, face]), bolts)] : []), k.translate(k.cylinder(a("cap")[0]!, a("cap")[1]!, { segments: n("cap_faces"), radiusTop: a("cap")[0]! - a("cap")[2]! }), [0, 0, a("cap")[3]!])),
  ];
}
