// What turns outside the box: the shaft with its cams, the fork, the arm and the leg at its tip.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import { hex, pierced } from "../../../generator/skin.ts";
import { block, profile, QUARTER, rect, ring, rod, sheet, upright } from "./lib/shapes.ts";

export const components: GroupModule["components"] = {
  // The shaft through both side walls, with two cams on the door's side: one has its nose down with the arm down, the other with the arm up.
  C_main_shaft(c) {
    const k = c.kit, r = c.p("shaft.d") / 2, half = c.p("shaft.half"), [y0, y1, disc, nose, wide, thick] = c.arr("shaft.cams") as [number, number, number, number, number, number], big = c.p("round.big"), w = wide / 2;
    return k.part("bright_steel", rod(k, r, -half, half, 0, 0, big), rod(k, disc, y0, y0 + thick, 0, 0, big), rod(k, disc, y1 - thick, y1, 0, 0, big), block(k, [-w, w, y0, y0 + thick, -nose, 0]), block(k, [-nose, 0, y1 - thick, y1, -w, w]));
  },
  // A flat bar on a hub at each end of the shaft, a closed cross tube between them before the box, and the sleeve that holds the arm with four bolts on washers, stiffened to the tube by a plate on each side. Two set screws in each hub; two plates shut the sleeve behind the arm.
  C_fork(c) {
    const k = c.kit, [y0, y1, half, begin] = c.arr("fork.plate") as [number, number, number, number], [hub, h0, h1] = c.arr("fork.hub") as [number, number, number], [deep, high, skin] = c.arr("fork.bar") as [number, number, number], [long, wall] = c.arr("fork.sleeve") as [number, number];
    const start = c.p("arm.reach") - c.p("arm.length"), [wide, tall] = c.arr("arm.section") as [number, number], r = c.p("shaft.d") / 2, big = c.p("round.big");
    const side = (s: number): Mesh[] => [block(k, [begin, start, Math.min(s * y0, s * y1), Math.max(s * y0, s * y1), -half, half], (y1 - y0) / 6), ring(k, hub, r, Math.min(s * h0, s * h1), Math.max(s * h0, s * h1), 0, 0, big)];
    const sleeve = profile(k, rect(-wide / 2 - wall, wide / 2 + wall, -tall / 2 - wall, tall / 2 + wall), [rect(-wide / 2, wide / 2, -tall / 2, tall / 2)], start, start + long);
    const cross = sheet(k, rect(start - deep, start, -high, high), [rect(start - deep + skin, start - skin, -high + skin, high - skin)], -y0, y0);
    const [b0, b1, flats, tall1, off, washer] = c.arr("fork.bolts") as [number, number, number, number, number, number], [gl, gw, gt] = c.arr("fork.gusset") as [number, number, number], face = wide / 2 + wall, head = (s: number) => k.rotate(k.merge(k.cylinder(flats * 3 / 4, washer, { segments: c.p("round.small") }), k.translate(hex(k, flats, tall1), [0, 0, washer])), [1, 0, 0], -s * QUARTER);
    const gussets = [1, -1].map((s) => { const o: [number, number][] = [[start, s * face], [start + gl, s * face], [start, s * (face + gw)]]; return k.translate(pierced(k, s > 0 ? o : o.reverse(), [], gt), [0, 0, -gt / 2]); });
    const bolts = [b0, b1].flatMap((x) => [1, -1].flatMap((s) => [off, -off].map((z) => k.translate(head(s), [start + x, s * face, z]))));
    const [apart, cf, ch, sunk] = c.arr("fork.screws") as [number, number, number, number], screws = [1, -1].flatMap((s) => [(h0 + h1) / 2 - apart / 2, (h0 + h1) / 2 + apart / 2].map((y) => k.translate(k.rotate(hex(k, cf, ch), [1, 0, 0], 2 * QUARTER), [0, s * y, sunk - hub])));
    const shut = c.p("fork.close"), closing = [1, -1].map((s) => block(k, [start - shut, start, -face, face, Math.min(s * high, s * (tall / 2 + wall)), Math.max(s * high, s * (tall / 2 + wall))]));
    return [k.part("galvanized", side(1), side(-1), cross, sleeve, gussets, closing), k.part("fastener", bolts, screws)];
  },
  // A hollow bar in red and white fields, the outermost red, with a cap in its tip and two lugs under it for the leg.
  C_arm(c) {
    const k = c.kit, reach = c.p("arm.reach"), start = reach - c.p("arm.length"), [wide, tall, wall] = c.arr("arm.section") as [number, number, number], field = c.p("arm.field"), cap = c.p("arm.cap"), end = reach - cap;
    const piece = (from: number, to: number) => profile(k, rect(-wide / 2, wide / 2, -tall / 2, tall / 2), [rect(-wide / 2 + wall, wide / 2 - wall, -tall / 2 + wall, tall / 2 - wall)], from, to);
    const n = Math.floor((reach - start) / field + Number.EPSILON * 64), first = reach - n * field, red: Mesh[] = [], white: Mesh[] = first > start ? [piece(start, first)] : [];
    for (let i = 0; i < n; i++) ((n - i) % 2 ? red : white).push(piece(first + i * field, Math.min(first + (i + 1) * field, end)));
    const [px, pz] = c.arr("arm.pivot") as [number, number], [thick, off, half] = c.arr("arm.lug") as [number, number, number], below = pz - half;
    const lugs = [1, -1].map((s) => block(k, [px - half, px + half, Math.min(s * off, s * (off + thick)), Math.max(s * off, s * (off + thick)), below, -tall / 2]));
    const [flats, high] = c.arr("arm.pin") as [number, number], pins = [1, -1].map((s) => k.translate(k.rotate(hex(k, flats, high), [1, 0, 0], -s * QUARTER), [px, s * (off + thick), pz]));
    return [k.part("arm_white", white), k.part("reflector_red", red), k.part("handle_black", block(k, [end, reach, -wide / 2, wide / 2, -tall / 2, tall / 2], cap / 3)), k.part("galvanized", lugs), k.part("fastener", pins)];
  },
  // A tube that hangs from a pin between the lugs, with a rubber foot. It stays plumb while the arm rises.
  C_support_leg(c) {
    const k = c.kit, [px, pz] = c.arr("arm.pivot") as [number, number], [eye, half] = c.arr("leg.eye") as [number, number], [across, thick, above] = c.arr("leg.foot") as [number, number, number], low = -c.p("arm.height") + above, small = c.p("round.small");
    return [k.part("arm_white", rod(k, eye, -half, half, px, pz, small), k.translate(k.tube(c.p("leg.d") / 2, c.p("leg.d") / 2 - c.p("leg.wall"), pz - low - thick, { segments: small }), [px, 0, low + thick])), k.part("handle_black", upright(k, across / 2, px, 0, low, low + thick, small))];
  },
};
