// Front frame with its towers, mudguards, lamps, steps and hoses, the joint between the frames, the steering cylinders, the lock bar.
// What each piece is and how it is drawn stands in lib/front-*.ts; every number, and how it is known, in params/front.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../shared/math.ts";
import { along, barrel, block, both, eye, round, slab } from "./lib/plain.ts";
import { arches, crossing, hold, lamp, loops, pipes, steps } from "./lib/front-fittings.ts";
import { bolts, flap, lip, sheet } from "./lib/front-guard.ts";
import { head } from "./lib/front-shape.ts";
import { barSeat, drops, joint, lugs, middle, seat, towers } from "./lib/front-tower.ts";

export { lugs };   // the rear frame holds the other ends of the steering cylinders with the same plates
const BODY = "body_yellow", DARK = "arm_dark", GREY = "panel_grey", BLACK = "tyre_black";
/** A steering cylinder lies flat: its eyes turn about upright pins. Round the barrel a gland, a collar at the foot and two ports. */
const steering = (c: Ctx): Part[] => {
  const [outer, length] = c.arr("steer.barrel") as Vec2, [r, half] = c.arr("steer.eye") as Vec2, [more, gland] = c.arr("steer.gland") as Vec2, [px, w, high] = c.arr("steer.port") as Vec3, foot = c.p("steer.foot");
  return [c.kit.part(DARK, ...barrel(c, length, outer, c.p("steer.bore") / 2, c.p("steer.rod"), c.kit.rotate(eye(c, 0, r, half), [1, 0, 0], Math.PI / 2), foot, half, 24),
    c.kit.translate(c.kit.rotate(c.kit.tube(outer + more, outer - more, gland, { segments: 24 }), [0, 1, 0], Math.PI / 2), [length - 2 * gland, 0, 0]), along(c, foot, foot + gland, outer + more, 24), ...[foot + px, length - px].map((x) => block(c, x - w / 2, x + w / 2, -w / 2, w / 2, outer - more, outer + high, more / 3)))];
};
const steeringRod = (c: Ctx): Part[] => {
  const k = c.kit, [r, half] = c.arr("steer.eye") as Vec2, end = c.p("steer.closed"), wall = (c.arr("steer.barrel") as Vec2)[0] - c.p("steer.bore") / 2;
  return [k.part("rod_bright", along(c, c.p("steer.foot") + 2 * wall, end - r / 2, c.p("steer.rod"), 24), k.translate(k.cylinder(r, 2 * half, { segments: 32 }), [end, 0, -half]))];
};

export const components: GroupModule["components"] = {
  C_front_frame(c) {
    const k = c.kit, light = lamp(c), over = arches(c), cross = crossing(c), over_pins = drops(c), right = (m: ReturnType<typeof k.mirrorY>[]) => m.map((x) => k.mirrorY(x));
    return [k.part(BODY, ...towers(c), ...middle(c), ...seat(c), ...joint(c), ...lugs(c, c.arr("pins.steer_ear") as Vec2, c.arr("steer.lug_foot") as Vec2[]), ...barSeat(c), ...both(c, sheet(c)), ...right(steps(c))),
      k.part(GREY, ...both(c, lip(c), ...light.housing, ...bolts(c), ...over.steel, ...over_pins.bolts), ...cross.steel),
      k.part(BLACK, ...both(c, ...over_pins.plates, flap(c), ...light.arm, ...over.black, ...loops(c)), ...cross.black),
      k.part("rail_orange", ...right(hold(c)))];
  },
  // each lamp that lights by itself is a part of its own: the lenses of both headlamps, and the orange block under each
  C_lamp_head: (c) => c.kit.part("lamp_clear", ...both(c, ...lamp(c).lens)),
  C_lamp_indicator_left: (c) => c.kit.part("rail_orange", ...lamp(c).amber),
  C_lamp_indicator_right: (c) => c.kit.part("rail_orange", ...lamp(c).amber.map((m) => c.kit.mirrorY(m))),
  // the two upright pins as caps over the rear frame's ears, bolted except the uppermost, whose bolts nobody sees under the cab's floor; and the rear frame's half of the hoses across the joint
  C_hitch(c) {
    const k = c.kit, [cap, lid, out] = c.arr("hitch.cap") as Vec3, [n, pitch, flats] = c.arr("hitch.cap_bolts") as Vec3, rear = c.arr("hitch.rear_levels") as Vec2[];
    const caps = [[rear[1]![1], 1], [rear[0]![0], -1], [rear[3]![1], 1], [rear[2]![0], -1]].flatMap(([z, way], nth) => [k.translate(k.cylinder(cap, lid, { segments: 24 }), [0, 0, way! > 0 ? z! : z! - lid]), ...Array.from({ length: nth ? n : 0 }, (_, i) => { const a = (i / n) * 2 * Math.PI; return head(c, [pitch * Math.cos(a), pitch * Math.sin(a), z! + way! * lid], [0, 0, way!], flats, out); })]);
    return k.part("steel_dark", ...caps, ...pipes(c));
  },
  // two plates with a block at each end between them, stowed forward along the front frame; it turns about the pin in its rear block
  C_frame_lock_bar(c) {
    const k = c.kit, [l, w, high] = c.arr("lock_bar.size") as Vec3, [t, near, far] = c.arr("lock_bar.make") as Vec3, down = (c.arr("lock_bar.place") as Vec3)[2] - (c.arr("lock_bar.lug") as Vec3)[2], o = round([[0, 0, w], [l, 0, w]], 12), pinned = [0, l].map((x) => k.translate(k.cylinder(w / 2, high + down + t, { segments: 12 }), [x, 0, -down]));
    return k.part("signal_red", slab(c, o, 0, t), slab(c, o, high - t, high), slab(c, round([[0, 0, w], [near, 0, w]], 12), t, high - t), slab(c, round([[l - far, 0, w], [l, 0, w]], 12), t, high - t), ...pinned);
  },
  C_steering_cylinder_left: steering, C_steering_cylinder_right: steering, C_steering_cylinder_left_rod: steeringRod, C_steering_cylinder_right_rod: steeringRod,
};
