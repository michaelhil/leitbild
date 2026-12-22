// The wheels: tyre, a plain rim of ten spokes, brake disc. Turned about Z with the outside up and then stood on the axle.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Part } from "../../../generator/kit.ts";
import { lattice, polar } from "../../../generator/lattice.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, turned } from "../../../generator/skin.ts";

function wheel(c: Ctx): Part[] {
  const { kit } = c, [R, half] = c.arr("wheels.tyre") as Vec2, wall = (c.arr("wheels.wall") as Vec2[]).map(([r, w]): Vec2 => [r * R, -w * half]), n = c.p("wheels.faces"), m = c.p("rim.faces"), dish = c.arr("rim.dish") as Vec2[], t = c.p("rim.thick"), each = m / c.p("rim.spokes"), small = c.p("fine.small");
  const tyre = turned(kit, [...wall, ...wall.slice(0, -1).reverse().map(([r, z]): Vec2 => [r, -z])], n), [bo, bi, z0, z1] = c.arr("rim.barrel") as [number, number, number, number], [dr, d0, d1, hr] = c.arr("rim.brake") as [number, number, number, number], [cr, c0, c1] = c.arr("rim.cap") as Vec3;
  // two of three facets between the spokes are open
  const face = lattice(m, dish.length - 1, (i, j, s) => polar(dish[j]![0], (i / m) * TAU, dish[j]![1] - (s ? 0 : t)), { wrap: true, open: (i, j) => i % each >= each / 3 && j >= 2 && j <= dish.length - 3 });
  return [kit.part("tyre", tyre), kit.part("alloy", face, ...(small ? [turned(kit, [[bi, z0], [bo, z0], [bo, z1], [bi, z1]], m / 2), kit.translate(kit.cylinder(cr, c1 - c0, { segments: 12 }), [0, 0, c0]), kit.translate(kit.cylinder(dr, d1 - d0, { segments: m / 2 }), [0, 0, d0])] : [])), kit.part("under_dark", kit.translate(kit.cylinder(small ? hr : bi, d0 - z0, { segments: m / 4 }), [0, 0, z0]))];
}
const left = (c: Ctx) => c.kit.mapParts(wheel(c), (m) => c.kit.rotate(m, [1, 0, 0], -TAU / 4)), right = (c: Ctx) => c.kit.mapParts(left(c), c.kit.mirrorY);
export const components: GroupModule["components"] = { C_wheel_front_left: left, C_wheel_front_right: right, C_wheel_rear_left: left, C_wheel_rear_right: right };
