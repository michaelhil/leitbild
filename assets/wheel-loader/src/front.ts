// Front frame with its mudguards and lamps, the joint between the frames, the steering cylinders, the lock bar.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Part } from "../../../generator/kit.ts";
import { pierced } from "../../../generator/skin.ts";
import type { Vec2, Vec3 } from "../../../shared/math.ts";
import { ahead, along, bar, barrel, block, both, drawn, eye, guard, pin, plate, round, slab } from "./lib/plain.ts";

const BODY = "body_yellow", DARK = "arm_dark", TRIM = "trim_black";
/** A steering cylinder lies flat: its eyes turn about upright pins. */
const steering = (c: Ctx): Part[] => { const [outer, length] = c.arr("steer.barrel") as Vec2, [r, half] = c.arr("steer.eye") as Vec2; return [c.kit.part(DARK, ...barrel(c, length, outer, c.p("steer.bore") / 2, c.p("steer.rod"), c.kit.rotate(eye(c, 0, r, half), [1, 0, 0], Math.PI / 2), c.p("steer.foot"), half, 32))]; };
const steeringRod = (c: Ctx): Part[] => { const k = c.kit, [r, half] = c.arr("steer.eye") as Vec2, end = c.p("steer.closed"), wall = (c.arr("steer.barrel") as Vec2)[0] - c.p("steer.bore") / 2; return [k.part("rod_bright", along(c, c.p("steer.foot") + 2 * wall, end - r * 0.5, c.p("steer.rod"), 24), k.translate(k.cylinder(r, 2 * half, { segments: 32 }), [end, 0, -half]))]; };
/** The two plates round a steering cylinder's eye, with an arm back to the frame. */
export const lugs = (c: Ctx, at: Vec2, from: Vec2[]): ReturnType<typeof slab>[] => { const [a, b, r] = c.arr("steer.lug") as Vec3, z = c.p("pins.steer_height"), o = round([[at[0], at[1], r], ...from.map((p): Vec3 => [p[0], p[1], r * 0.5])]); return both(c, slab(c, o, z + a, z + b), slab(c, o, z - b, z - a)); };

export const components: GroupModule["components"] = {
  C_front_frame(c) {
    const k = c.kit, o = drawn(c, "tower.outline"), [y0, y1, y2, y3] = c.arr("lanes.tower") as number[], [wx, wz, wr] = c.arr("tower.window") as Vec3, w = c.arr("layout.drawn") as Vec2, [r, h] = c.arr("tower.boss") as Vec2, pivot = pin(c, "boom_pivot"), foot = pin(c, "lift_foot"), tilt = pin(c, "tilt_foot"), [p0, p1] = c.arr("lanes.pair") as Vec2;
    const holed = (from: number, to: number) => k.translate(k.rotate(pierced(k, o, [round([[wx + w[0], wz + w[1], wr]])], to - from), [1, 0, 0], Math.PI / 2), [0, to, 0]), eyes = c.arr("lanes.lift_eye") as Vec2, gap = (y0! - eyes[1]) / 20;
    const web = c.arr("tower.web") as number[], belly = c.arr("tower.belly") as number[], seat = c.arr("tower.axle_seat") as number[], ear = c.arr("hitch.front_ear") as Vec2[], mud = c.arr("mudguard_front.width") as Vec2, top = c.arr("mudguard_front.top") as number[], post = c.arr("lamps.post") as number[], head = c.arr("lamps.head") as Vec3, px = ahead(c, post[0]!);
    const body = [...both(c, holed(y0!, y1!), holed(y2!, y3!), plate(c, round([[pivot[0], pivot[1], r]]), y3!, y3! + h), plate(c, round([[foot[0], foot[1], c.p("lift.eye")]]), eyes[1] + gap, y0!),
      plate(c, round([[tilt[0], tilt[1], c.p("tilt.eye")], [web[1]!, tilt[1], c.p("tilt.eye")]]), p0, p1), slab(c, [[ahead(c, top[0]!), mud[0]], [ahead(c, top[1]!), mud[0]], [ahead(c, top[1]!), mud[1]], [ahead(c, top[0]!), mud[1]]], top[2]!, top[2]! + top[3]!)),
      block(c, web[0]!, web[1]!, -y0!, y0!, web[2]!, web[3]!), block(c, belly[0]!, belly[1]!, -y0!, y0!, belly[2]!, belly[3]!), block(c, seat[0]!, seat[1]!, -y0!, y0!, seat[2]!, seat[3]!), ...(c.arr("hitch.front_levels") as Vec2[]).map(([a, b]) => slab(c, ear, a, b)),
      ...lugs(c, c.arr("pins.steer_ear") as Vec2, [[belly[0]!, y0!]]), ...both(c, plate(c, drawn(c, "tower.gusset"), ...(c.arr("tower.gusset_lane") as Vec2)))];
    return [k.part(BODY, ...body), k.part(TRIM, ...both(c, ...guard(c, "mudguard_front", ...mud), bar(c, [px, post[1]!, post[2]!], [px, post[1]!, post[3]!], post[4]!, 12), block(c, px - head[0] / 2, px + head[0] / 2, post[1]! - head[1] / 2, post[1]! + head[1] / 2, post[3]!, post[3]! + head[2], head[0] / 10))),
      k.part("lamp_clear", ...both(c, block(c, px + head[0] / 2, px + head[0] * 0.6, post[1]! - head[1] * 0.4, post[1]! + head[1] * 0.4, post[3]! + head[2] * 0.1, post[3]! + head[2] * 0.9)))];
  },
  // the two upright pins, as caps over the rear frame's ears and their shanks between them
  C_hitch(c) {
    const k = c.kit, [r, cap] = c.arr("hitch.pin") as Vec2, rear = c.arr("hitch.rear_levels") as Vec2[], lid = (cap - r); const caps = [[rear[1]![1], 1], [rear[0]![0], -1], [rear[3]![1], 1], [rear[2]![0], -1]].map(([z, way]) => k.translate(k.cylinder(cap, lid, { segments: 32 }), [0, 0, way! > 0 ? z! : z! - lid]));
    return k.part("steel_dark", ...caps);
  },
  // the bar, and the stub on the rear frame's side plate that it turns on
  C_frame_lock_bar(c) { const k = c.kit, [l, w, t] = c.arr("lock_bar.size") as Vec3, down = (c.arr("lock_bar.place") as Vec3)[2] - drawn(c, "rear_frame.outline")[0]![1]; return k.part("signal_red", slab(c, round([[0, 0, w], [-l, 0, w]]), 0, t), k.translate(k.cylinder(w / 2, down, { segments: 24 }), [0, 0, -down])); },
  C_steering_cylinder_left: steering, C_steering_cylinder_right: steering, C_steering_cylinder_left_rod: steeringRod, C_steering_cylinder_right_rod: steeringRod,
};
