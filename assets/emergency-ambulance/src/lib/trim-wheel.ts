// A wheel with its brake, turned about Z with the outside up; the caller stands it on its axle.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../../generator/kit.ts";
import { bar, lattice, polar } from "../../../../generator/lattice.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { TAU, around, turned } from "../../../../generator/skin.ts";
import { of } from "./trim-fit.ts";

/** The tyre standing on the ground `hub` below its middle: what would be lower is pressed flat, and the wall bulges. */
function tyre(c: Ctx, hub: number): Mesh {
  const { n, a, l } = of(c, "wheel"), [R, half] = a("tyre") as [number, number], seg = n("tyre_faces"), half0 = l("tyre_wall").map(([r, y]): Vec2 => [r! * R, y! * half]);
  const m = c.kit.rotate(turned(c.kit, [...half0, ...a("tyre_back").map((i) => half0[i]!).map(([r, y]): Vec2 => [r, -y])], seg), [0, 1, 0], TAU / 4), bulge = n("bulge"), low = R * n("bulge_from");
  for (let i = 0; i < m.positions.length; i += 3) {   // the axle now lies along x, the ground is at z = -hub
    const [x, y, z] = m.positions.slice(i, i + 3) as Vec3, floor = Math.hypot(y, z) - (R - hub); if (Math.hypot(y, z) < low || z > -low) continue;
    m.positions[i] = x * (1 + (bulge * (-z - low)) / (R - low)); m.positions[i + 2] = Math.max(z, -floor);
  }
  return c.kit.recomputeNormals(c.kit.rotate(m, [0, 1, 0], -TAU / 4), (n("tyre_crease") * 360) / TAU);
}

/** Tyre and brake, rim; the tyre's flat side looks to +x, which the caller turns down. */
export function wheel(c: Ctx, hub: number): Part[] {
  const k = c.kit, { n, a, l } = of(c, "wheel"), dish = l("dish"), [seg, windows, w0, w1] = a("windows") as [number, number, number, number], t = n("rim_thickness"), each = seg / windows, [bolts, pitch, flats, high, face] = a("nuts") as [number, number, number, number, number];
  const rim = lattice(seg, dish.length - 1, (i, j, s) => polar(dish[j]![0]! - (s ? 0 : dish[j]![2]! * t), (i / seg) * TAU, dish[j]![1]! - (s ? 0 : t)), { wrap: true, open: (i, j) => i % each < each / 2 && j >= w0 && j < w1, coarse: n("rim_inside") });
  const drum = k.cylinder(a("brake")[0]!, a("brake")[1]!, { segments: seg / 4 });
  return [
    k.part("tyre", tyre(c, hub)),
    k.part("alloy", rim, around(k, k.translate(bar(flats / Math.sqrt(3), high, 6), [pitch, 0, face]), bolts), k.translate(k.cylinder(a("cap")[0]!, a("cap")[1]!, { segments: n("cap_faces"), radiusTop: a("cap")[0]! - a("cap")[2]! }), [0, 0, a("cap")[3]!])),
    k.part("tyre", k.translate(drum, [0, 0, a("brake")[2]!])),
  ];
}
