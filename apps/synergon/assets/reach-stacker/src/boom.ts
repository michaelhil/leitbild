// What moves: the outer boom on its rear pivot, the inner boom that slides in it, the two lift cylinders, and the spreader that hangs level at the head.
// Each is drawn in the frame of its joint: the booms with the pivot at nought and x along the boom, the spreader with the head's pin at nought.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { turned } from "../../../generator/skin.ts";
import { across, block, both, edge, side } from "./machine.ts";

export const components: GroupModule["components"] = {
  C_boom: (c) => {
    const { kit } = c, [x0, x1, half, z0, z1] = c.arr("boom.outer") as number[], t = c.p("boom.plate"), e = edge(c), [r, reach] = c.arr("boom.pin") as Vec2, n = c.p("fine.round"), out: Mesh[] = [];
    // a tube of four plates, open in front where the inner boom comes out, shut behind
    out.push(both(c, block(c, [x0!, half! - t, z0!], [x1!, half!, z1!], 0)), block(c, [x0!, t - half!, z0!], [x1!, half! - t, z0! + t]), block(c, [x0!, t - half!, z1! - t], [x1!, half! - t, z1!]), block(c, [x0!, t - half!, z0! + t], [x0! + t, half! - t, z1! - t]));
    const [cx, cw, ct] = c.arr("boom.collar") as Vec3; for (const x of [x1! - cw, cx]) out.push(both(c, block(c, [x, half!, z0! - ct], [x + cw, half! + ct, z1! + ct], e)), block(c, [x, -half!, z1!], [x + cw, half!, z1! + ct]), block(c, [x, -half!, z0! - ct], [x + cw, half!, z0!]));
    out.push(both(c, side(c, c.arr("boom.root") as Vec2[], half!, half! + ct, e)), across(c, [0, 0], r, -reach, reach, n), both(c, side(c, c.arr("boom.ear") as Vec2[], half!, half! + ct, e)));
    return kit.part("boom_dark", ...out);
  },
  // the heads of the two pins, outside the rods' eyes; drawn in the frame of the pins, which the linkage is solved from
  C_lift_pins: (c) => {
    const { kit } = c, [, , y] = c.arr("lift.barrel") as Vec3, out = y + (c.arr("lift.eye_out") as Vec2)[1], [r, thick] = c.arr("lift.pin_head") as Vec2;
    return kit.part("boom_dark", both(c, across(c, [0, 0], r, out, out + thick, c.p("fine.round"))));
  },
  C_inner_boom: (c) => {
    const { kit } = c, [x0, x1, half, z0, z1] = c.arr("boom.inner") as number[], e = edge(c), [hx, hz] = c.arr("boom.head") as Vec2, [r, reach] = c.arr("boom.head_pin") as Vec2;
    return kit.part("boom_dark", block(c, [x0!, -half!, z0!], [x1!, half!, z1!], e), side(c, c.arr("boom.nose") as Vec2[], -half!, half!, e), across(c, [hx, hz], r, -reach, reach, c.p("fine.round")));
  },
  C_lift_cylinders: (c) => {
    const { kit } = c, [r, long, y] = c.arr("lift.barrel") as Vec3, n = c.p("fine.round"), [eye, wide] = c.arr("lift.eye") as Vec2, [bore, from] = c.arr("lift.bore") as Vec2;
    return kit.part("machine_dark", both(c, kit.merge(kit.translate(kit.rotate(turned(kit, [[0, eye], [r, eye], [r, long], [bore, long], [bore, from], [0, from]], n), [0, 1, 0], Math.PI / 2), [0, y, 0]), across(c, [0, 0], eye, y - wide, y + wide, n))));
  },
  C_lift_rods: (c) => {
    const { kit } = c, [, , y] = c.arr("lift.barrel") as Vec3, [r, long] = c.arr("lift.rod") as Vec2, n = c.p("fine.round"), [eye] = c.arr("lift.eye") as Vec2, [inward, outward] = c.arr("lift.eye_out") as Vec2;
    return kit.part("rod_bright", both(c, kit.merge(kit.translate(kit.rotate(kit.cylinder(r, long - eye, { segments: n }), [0, 1, 0], Math.PI / 2), [-long, y, 0]), across(c, [0, 0], eye, y - inward, y + outward, n))));
  },
  C_spreader: (c) => {
    const { kit } = c, e = edge(c), n = c.p("fine.round"), dark: Mesh[] = [], paint: Mesh[] = [], low = c.p("spreader.level");
    // from the head down: the fork that hangs on the pin, the turntable, the main frame, the two telescopic beams, the end beams with their twist locks
    const [fork, foreaft, down] = c.arr("spreader.fork") as Vec3, inside = c.p("spreader.fork_at"); dark.push(both(c, block(c, [-foreaft, inside!, -down], [foreaft, inside! + fork, fork], e)), block(c, [-foreaft, -inside! - fork, -down - fork], [foreaft, inside! + fork, -down], e));
    const [pr, pt] = c.arr("spreader.fork_pin") as Vec2; dark.push(both(c, across(c, [0, 0], pr, inside! + fork, inside! + fork + pt, n)));
    const [tr, th] = c.arr("spreader.turntable") as Vec2, z1 = -down - fork; dark.push(kit.translate(kit.cylinder(tr, th, { segments: n }), [0, 0, z1 - th]));
    const [fx, fy, fh] = c.arr("spreader.frame") as Vec3, z2 = z1 - th; paint.push(block(c, [-fx, -fy, z2 - fh], [fx, fy, z2], e));
    const [bx, bw, bh] = c.arr("spreader.beam") as Vec3, [ex, ew, eh] = c.arr("spreader.end") as Vec3, y1 = c.p("spreader.reach") - ew; if (Math.abs(z2 - fh / 2 - bh / 2 + bh - low! - eh) > fh) throw new Error("reach stacker: the spreader's beams do not meet its end beams");
    for (const x of [-bx, bx]) paint.push(both(c, block(c, [x - bw / 2, fy, z2 - fh / 2 - bh / 2], [x + bw / 2, y1 + ew / 2, z2 - fh / 2 + bh / 2], e)));
    paint.push(both(c, block(c, [-ex, y1, low!], [ex, y1 + ew, low! + eh], e)));
    const [lr, lh] = c.arr("spreader.lock") as Vec2, [lx, ly] = c.arr("spreader.lock_at") as Vec2; for (const x of [-lx, lx]) dark.push(both(c, kit.translate(kit.cylinder(lr, lh, { segments: n }), [x, ly, low! - lh])));
    return [kit.part("spreader_yellow", ...paint), kit.part("machine_dark", ...dark)];
  },
};
