// The bridge: five girders on their bearings, the plate deck, the front beam with its nose, the rear cross beam with the apron, the lifting beam and the railings.
// Everything is drawn where it lies with the bridge level and then told from the bearing axis, about which the bridge turns.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { along, bar, block, from, moved, post, rail, section, six, sixes, spaced, wide, type Six } from "./lib/plain.ts";

/** Where the five girders stand across the bridge. */
const lines = (c: Ctx) => { const count = c.p("bridge.girders"), gap = c.p("bridge.gap"); return Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * gap); };
/** Told from the bearing axis. */
const hung = (c: Ctx, meshes: Mesh[]) => from(c.kit, [c.p("bridge.reach"), 0, c.p("bridge.axis")], meshes);
/** What stands on the left edge, and the same on the right. */
const both = (c: Ctx, left: Mesh[]) => [...left, ...left.map((m) => c.kit.mirrorY(m))];
const close = (c: Ctx) => c.p("bridge.close") > 0, n = (c: Ctx) => c.p("bridge.round");

export const components: GroupModule["components"] = {
  C_main_girders(c) {
    const k = c.kit, [depth, flange, web, thick] = c.arr("bridge.girder") as number[], [a, b] = c.arr("bridge.girder_span") as Vec2, t = c.p("bridge.stiffener"), [r, inner, outer, edge] = c.arr("bridge.bearing") as number[], at: Vec2 = [c.p("bridge.reach"), c.p("bridge.axis")];
    const girders = lines(c).map((y) => along(k, moved(section([depth!, flange!, web!, thick!]), y, 0), a, b));
    const plates = close(c) ? lines(c).flatMap((y) => (c.arr("bridge.stiffeners") as number[]).map((x) => block(k, [x - t / 2, x + t / 2, y - flange! / 2, y + flange! / 2, thick! - depth!, -thick!]))) : [];
    const [fa, fb, f0, f1, flow, fhigh] = six(c, "bridge.front_plate"), fronts = lines(c).map((y) => block(k, [fa, fb, y + f0, y + f1, flow, fhigh]));
    const bearings = [...lines(c).slice(1, -1).map((y) => bar(k, at, r!, y - inner!, y + inner!, n(c))), ...[-1, 1].map((s) => bar(k, at, r!, s * edge! - outer!, s * edge! + outer!, n(c)))];
    return k.part("zinc_grey", ...hung(c, [...girders, ...plates, ...fronts, ...bearings]));
  },
  C_plate_deck(c) {
    const k = c.kit, [a, b, t] = c.arr("bridge.deck") as Vec3, seam = c.p("bridge.deck_seam") / 2, ys = lines(c), [first, last] = c.arr("bridge.troughs") as Vec2, count = c.p("bridge.trough_count"), ends = c.p("bridge.trough_ends");
    const panels = ys.slice(1).map((y, i) => block(k, [a, b, ys[i]! + (i ? seam : 0), y - (i < ys.length - 2 ? seam : 0), 0, t]));
    const troughs = spaced(first, last, count).flatMap((x) => ys.slice(1).map((y, i) => wide(k, moved(c.arr("bridge.trough") as Vec2[], x, 0), ys[i]! + ends, y - ends)));
    return [k.part("deck_coat", ...hung(c, panels)), k.part("zinc_grey", ...hung(c, troughs))];
  },
  C_front_beam(c) {
    const k = c.kit, [x, z, r, half] = c.arr("nose.tube") as number[], [from0, to0, floor] = c.arr("nose.slot") as Vec3, [strip, flush, sunk] = c.arr("nose.covers") as Vec3, top = (c.arr("nose.box") as Vec2[])[0]![1], [low, high] = c.arr("nose.bar_high") as Vec2, [wx, wz, wr] = c.arr("nose.wear") as Vec3, [et, eh, ew] = c.arr("nose.ends") as Vec3;
    const covers = lines(c).map((y, i, all) => i === 0 || i === all.length - 1 ? block(k, [from0, to0, y - strip, y + strip, top - flush, top]) : block(k, [from0, to0, y - strip, y + strip, high, high + sunk]));
    const bars = close(c) ? (c.arr("nose.bars") as Vec2[]).map(([a, b]) => block(k, [a, b, -half!, half!, low, high])) : [];
    const ends = [-1, 1].map((s) => block(k, [x! - ew / 2, x! + ew / 2, s * half! - et / 2, s * half! + et / 2, z! - eh / 2, z! + eh / 2]));
    return k.part("zinc_grey", ...hung(c, [bar(k, [x!, z!], r!, -half!, half!, c.p("nose.corners")), wide(k, c.arr("nose.box") as Vec2[], -half!, half!), ...covers, ...bars, ...ends, bar(k, [wx, wz], wr, -half!, half!, n(c)), block(k, six(c, "nose.switch"))]));
  },
  C_rear_cross_beam(c) {
    const k = c.kit, [a, b, y0, y1, low, high] = six(c, "bridge.fender_seats");
    return k.part("zinc_grey", ...hung(c, [block(k, six(c, "bridge.rear_plate")), ...lines(c).map((y) => block(k, [a, b, y + y0, y + y1, low, high]))]));
  },
  C_apron(c) {
    // told from its hinge rod
    const k = c.kit, [a, b, t, seam, half] = c.arr("bridge.apron") as number[], [hx, hz, r] = c.arr("bridge.apron_hinge") as Vec3, ys = lines(c), under = c.p("bridge.apron_rests");
    const plates = ys.slice(1).map((y, i) => block(k, [a! - hx, b! - hx, i ? ys[i]! + seam! : -half!, i < ys.length - 2 ? y - seam! : half!, under - hz, under - hz + t!]));
    return k.part("zinc_grey", ...plates, bar(k, [0, 0], r, -half!, half!, n(c)));
  },
  C_lifting_beam(c) {
    const k = c.kit, x = c.p("beam.at"), half = c.p("beam.half"), under = -(c.arr("bridge.girder") as number[])[0]!, [px, pz, pr, p0, p1] = c.arr("beam.pin") as number[];
    // told from the cylinders' lower pins
    return k.part("zinc_grey", ...from(k, [px!, 0, pz!], [wide(k, moved(section(c.arr("beam.section") as number[]), x, under), -half, half), ...both(c, [...sixes(c, "beam.lugs").map((b) => block(k, b, c.p("bridge.edge"))), ...sixes(c, "beam.shoe").map((b) => block(k, b)), bar(k, [px!, pz!], pr!, p0!, p1!, n(c))])]));
  },
  C_bridge_railing(c) {
    const k = c.kit, [first, last] = c.arr("railing.posts") as Vec2, count = c.p("railing.post_count"), [y0, y1, low, high, w] = c.arr("railing.post") as number[], [a, b, y, r] = c.arr("railing.rail") as number[], [t, b0, b1, bl, bh] = c.arr("railing.bracket") as number[];
    const posts = spaced(first, last, count).flatMap((x) => [block(k, [x - w! / 2, x + w! / 2, y0!, y1!, low!, high!], c.p("bridge.edge")), ...(close(c) ? [block(k, [x - t! / 2, x + t! / 2, b0!, b1!, bl!, bh!])] : [])]);
    return k.part("zinc_grey", ...hung(c, both(c, [...posts, ...(c.arr("railing.rails") as number[]).map((z) => rail(k, [y!, z], r!, a!, b!, n(c)))])));
  },
  C_walkway_railing(c) {
    const k = c.kit, y = c.p("walkway.side") * c.p("walkway.at"), [a, b, w, low, high] = c.arr("walkway.base") as number[], [first, last, r, top] = c.arr("walkway.posts") as number[], count = c.p("walkway.post_count"), [rz, rr] = c.arr("walkway.top") as Vec2, [m0, m1, mt] = c.arr("walkway.mesh") as Vec3, [eh, er] = c.arr("walkway.ends") as Vec2;
    return [k.part("zinc_grey", ...hung(c, [...spaced(first!, last!, count!).map((x) => post(k, [x, y], r!, high!, top!, n(c))), rail(k, [y, rz], rr, a!, b!, n(c))])),
      k.part("mesh_zinc", ...hung(c, [block(k, [a!, b!, y - mt / 2, y + mt / 2, m0, m1])])),
      k.part("signal_yellow", ...hung(c, [block(k, [a!, b!, y - w!, y + w!, low!, high!]), ...[a!, b!].map((x) => post(k, [x, y], er, high!, eh, n(c)))]))];
  },
  // the cones are bolted to the bridge's rear and bear on the abutment's wall
  C_bridge_fender(c) {
    const k = c.kit, [x, z] = c.arr("fender.at") as Vec2, cone = k.rotate(k.revolve(c.arr("fender.cone") as Vec2[], { segments: c.p("fender.corners") }), [0, 1, 0], Math.PI / 2);
    return k.part("rubber_black", ...hung(c, lines(c).map((y) => k.translate(cone, [x, y, z]))));
  },
  // two gates, parked along the edge railings; each is told from the foot of its hinge post
  C_roll_gate(c) {
    const k = c.kit, [x, y] = c.arr("gate.at") as Vec2, [long, low, high, r] = c.arr("gate.size") as number[], [step, br] = c.arr("gate.bars") as Vec2, [pr, ph] = c.arr("gate.post") as Vec2, [wr, ww] = c.arr("gate.wheel") as Vec2, top = (c.arr("bridge.deck") as Vec3)[2];
    const one = [post(k, [x, y], pr, top, top + ph, n(c)), rail(k, [y, top + low!], r!, x, x + long!, n(c)), rail(k, [y, top + high!], r!, x, x + long!, n(c)),
      ...spaced(x + step, x + long! - step, Math.round(long! / step) - 1).map((bx) => post(k, [bx, y], br, top + low!, top + high!, n(c))), post(k, [x + long!, y], r!, top + wr * 2, top + high!, n(c)), bar(k, [x + long!, top + wr], wr, y - ww / 2, y + ww / 2, n(c))];
    return k.part("zinc_grey", ...hung(c, both(c, one)));
  },
};
export type { Six };
