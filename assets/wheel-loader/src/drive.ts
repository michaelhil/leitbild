// Wheels, axles, shafts, gearbox with converter, pumps, engine.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../shared/math.ts";
import { ahead, along, block, eye } from "./lib/plain.ts";

const GREY = "engine_grey", CAST = "steel_dark";
/** A wheel round its hub, its outside to the left (a wheel on the right is turned over). */
const wheel = (c: Ctx): Part[] => {
  const k = c.kit, side = c.id.endsWith("right") ? 1 : -1, up = (key: string, segments: number) => k.rotate(k.revolve((c.arr(key) as Vec2[]).map((p): Vec2 => [p[0], p[1]]), { segments }), [1, 0, 0], side * Math.PI / 2);
  return [k.part("tyre_black", k.rotate(k.revolve([...(c.arr("wheel.tyre") as Vec2[]), (c.arr("wheel.tyre") as Vec2[])[0]!], { segments: 56 }), [1, 0, 0], side * Math.PI / 2)), k.part("body_yellow", up("wheel.rim", 48))];
};
const axle = (c: Ctx): Part[] => {
  const [r, reach] = c.arr("axle.tube") as Vec2, [mr, mh] = c.arr("axle.middle") as Vec2, [nr, nl] = c.arr("axle.nose") as Vec2, way = c.id.includes("front") ? -1 : 1;
  return [c.kit.part(CAST, eye(c, 0, r, reach), eye(c, 0, mr, mh, 40), along(c, way > 0 ? 0 : -nl, way > 0 ? nl : 0, nr))];
};
export const components: GroupModule["components"] = {
  C_wheel_front_left: wheel, C_wheel_front_right: wheel, C_wheel_rear_left: wheel, C_wheel_rear_right: wheel, C_front_axle: axle, C_rear_axle: axle,
  C_drive_shafts(c) {
    const k = c.kit, [high, low] = c.arr("shaft.level") as Vec2, [r, f] = c.arr("shaft.radius") as Vec2, [a, b] = c.arr("shaft.middle") as Vec2, [d, e] = c.arr("shaft.rear") as Vec2, at = (x0: number, x1: number, z: number) => [along(c, x0, x1, r, 24), along(c, x0, x0 + r / 2, f, 24), along(c, x1 - r / 2, x1, f, 24)].map((m) => k.translate(m, [0, 0, z]));
    return k.part(CAST, ...at(a, b, high), ...at(d, e, low), k.translate(k.sphere(f * 0.75, { segments: 16 }), [0, 0, high]));   // the ball: the joint in the shaft, where the frames bend
  },
  C_drive_shaft_front(c) {
    const k = c.kit, [a, b] = c.arr("shaft.front") as Vec2, [high, low] = c.arr("shaft.level") as Vec2, [r, f] = c.arr("shaft.radius") as Vec2, fall = Math.atan2(high - low, b - a), l = Math.hypot(high - low, b - a);
    return k.part(CAST, ...[along(c, 0, l, r, 24), along(c, 0, r / 2, f, 24), along(c, l - r / 2, l, f, 24)].map((m) => k.translate(k.rotate(m, [0, 1, 0], fall), [a, 0, high])));
  },
  C_transmission(c) { const k = c.kit, [x0, x1, y, z0, z1] = c.arr("gearbox.room") as number[], [r, d, z] = c.arr("gearbox.converter") as Vec3; return k.part(GREY, block(c, ahead(c, x0!), ahead(c, x1!), -y!, y!, z0!, z1!, c.p("gearbox.corner")), k.translate(along(c, -d, 0, r, 40), [ahead(c, x0!), 0, z])); },
  C_hydraulic_pumps(c) { const [l, r] = c.arr("pumps.size") as Vec2, x = ahead(c, (c.arr("gearbox.room") as number[])[1]!), z = c.p("pumps.level"); return c.kit.part(CAST, ...(c.arr("pumps.aside") as number[]).map((y) => c.kit.translate(along(c, 0, l, r, 24), [x, y, z]))); },
  C_engine(c) {
    const k = c.kit, [x0, x1, y, z0, z1] = c.arr("engine.block") as number[], h = c.arr("engine.head") as number[], [cx, cy, cz, cr, cl] = c.arr("engine.cleaner") as number[];
    return [k.part(GREY, block(c, ahead(c, x0!), ahead(c, x1!), -y!, y!, z0!, z1!, c.p("gearbox.corner") / 2), block(c, ahead(c, h[0]!), ahead(c, h[1]!), -h[2]!, h[2]!, h[3]!, h[4]!, c.p("gearbox.corner") / 2), k.translate(along(c, 0, cl!, cr!), [ahead(c, cx!), cy!, cz!]))];
  },
};
