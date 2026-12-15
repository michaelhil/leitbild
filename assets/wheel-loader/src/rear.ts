// Rear frame, counterweight, hood with stack and grille, ladders with decks and mudguards, tanks, coolers, camera.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../shared/math.ts";
import { ahead, along, bar, block, both, drawn, guard, plate, slab, strip } from "./lib/plain.ts";
import { lugs } from "./front.ts";

const BODY = "body_yellow", GREY = "panel_grey", MESH = "tyre_black";
export const components: GroupModule["components"] = {
  C_rear_frame(c) {
    const [y0, y1] = c.arr("rear_frame.plates") as Vec2, web = c.arr("rear_frame.front_web") as number[], pads = c.arr("rear_frame.axle_pads") as Vec2[], [z0, z1] = c.arr("rear_frame.axle_pad_levels") as Vec2, ear = c.arr("hitch.rear_ear") as Vec2[];
    return c.kit.part(BODY, ...both(c, plate(c, drawn(c, "rear_frame.outline"), y0, y1)), block(c, web[0]!, web[1]!, -y0, y0, web[2]!, web[3]!), ...pads.map(([a, b]) => block(c, a, b, -y0, y0, z0, z1)), ...(c.arr("hitch.rear_levels") as Vec2[]).map(([a, b]) => slab(c, ear, a, b)),
      ...lugs(c, c.arr("pins.steer_foot") as Vec2, [[web[1]!, y0]]));
  },
  C_counterweight(c) {
    const k = c.kit, plan = (c.arr("counterweight.plan") as Vec2[]).map((p): Vec2 => [ahead(c, p[0]), p[1]]), z = c.arr("counterweight.levels") as number[], [foot, top] = c.arr("counterweight.draw_in") as Vec2, front = plan[0]![0], ring = (h: number, s: number) => plan.map((p): Vec3 => [front + (p[0] - front) * s, p[1], h]);
    const [x, y, h, d, w, t] = c.arr("counterweight.tail_lamp") as number[];
    return [k.part(BODY, k.loft([ring(z[0]!, foot), ring(z[1]!, 1), ring(z[2]!, 1), ring(z[3]!, top)])), k.part("signal_red", ...both(c, block(c, ahead(c, x!) - d! / 2, ahead(c, x!) + d! / 2, y! - w! / 2, y! + w! / 2, h!, h! + t!)))];
  },
  C_hood(c) {
    const k = c.kit, [dark, flank, t] = c.arr("hood.half_width") as Vec3, g = c.arr("hood.grille") as number[], gx = ahead(c, g[0]!), [s, st, sz] = c.arr("hood.plate") as Vec3, [s0, s1] = c.arr("hood.stack_lane") as Vec2, side = drawn(c, "hood.flank");
    // the roof follows the upper side, back to where the outline turns down at the tail
    const roof = side.slice(1, side.findIndex((p, i) => i > 1 && p[0] >= side[i - 1]![0])), top = drawn(c, "hood.top");
    return [k.part(BODY, ...both(c, plate(c, side, flank - t, flank)), plate(c, strip(roof, t), t - flank, flank - t), ...both(c, plate(c, drawn(c, "hood.inner"), ...(c.arr("hood.inner_lane") as Vec2)))), k.part(MESH, block(c, gx, ahead(c, g[1]!), -g[4]!, g[4]!, g[2]!, g[3]!), ...both(c, plate(c, drawn(c, "hood.door"), flank, flank + t / 2))), k.part(GREY, plate(c, top, -dark, dark, t), plate(c, drawn(c, "hood.stack"), s0, s1, t / 2), block(c, gx - st, gx, -s / 2, s / 2, sz - s / 2, sz + s / 2, st / 3))];
  },
  C_rear_camera(c) { const [x, y, z] = c.arr("rear_camera.size") as Vec3; return c.kit.part(MESH, block(c, -x, 0, -y / 2, y / 2, -z / 2, z / 2, x / 10)); },
  C_ladders_and_decks(c) {
    const k = c.kit, mud = c.arr("mudguard_rear.width") as Vec2, deck = c.arr("deck.plate") as number[], r = c.p("deck.tube"), [x0, x1, mid, top, y] = c.arr("deck.rail") as number[], X = (x: number) => ahead(c, x), foot = deck[3]!;
    const [a, b, y0, y1] = c.arr("ladder.place") as number[], t = c.p("ladder.thickness"), treads = c.arr("ladder.treads") as number[], [st, sd] = c.arr("ladder.stringer") as Vec2, [d0, d1, dy0, dy1] = c.arr("ladder.door_deck") as number[], floor = treads.at(-1)!;
    const steps = treads.slice(0, -1).map((z) => block(c, X(a!), X(b!), y0!, y1!, z - t, z)), sides = [X(a!) - st, X(b!)].map((x) => block(c, x, x + st, y1! - 2 * sd, y1! - sd, treads[0]! - t, floor - t));
    return [k.part(GREY, ...both(c, ...guard(c, "mudguard_rear", ...mud))), k.part(BODY, ...both(c, block(c, X(deck[0]!), X(deck[1]!), mud[0], mud[1], deck[2]!, foot), ...steps.slice(1), ...sides, block(c, X(d0!), X(d1!), dy0!, dy1!, floor - t, floor))),
      k.part("rail_orange", ...both(c, steps[0]!, bar(c, [X(x0!), y!, foot], [X(x0!), y!, top! - r], r, 12), bar(c, [X(x1!), y!, foot], [X(x1!), y!, top! - r], r, 12), bar(c, [X(x0!) - r, y!, top!], [X(x1!) + r, y!, top!], r, 12), bar(c, [X(x0!) + r, y!, mid!], [X(x1!) - r, y!, mid!], r, 12)))];
  },
  C_fuel_tank(c) { const k = c.kit, [x0, x1, y0, y1, z0, z1] = c.arr("fuel_tank.room") as number[], [fx, fy, r, h] = c.arr("fuel_tank.filler") as number[]; return k.part(BODY, block(c, ahead(c, x0!), ahead(c, x1!), y0!, y1!, z0!, z1!, c.p("fuel_tank.corner")), k.translate(k.cylinder(r!, h!, { segments: 24 }), [ahead(c, fx!), fy!, z1!])); },
  C_hydraulic_tank(c) { const [x0, x1, y0, y1, z0, z1] = c.arr("hydraulic_tank.room") as number[]; return c.kit.part(BODY, block(c, ahead(c, x0!), ahead(c, x1!), -y1!, -y0!, z0!, z1!, c.p("fuel_tank.corner"))); },
  C_cooler(c) {
    const k = c.kit, [x0, x1, y, z0, z1] = c.arr("cooler.room") as number[], [r, d, hub] = c.arr("cooler.fan") as Vec3, at: Vec3 = [ahead(c, x1!), 0, (z0! + z1!) / 2];
    return [k.part("engine_grey", block(c, ahead(c, x0!), at[0], -y!, y!, z0!, z1!, hub / 5), k.translate(k.rotate(k.tube(r, r * 0.9, d, { segments: 40 }), [0, 1, 0], Math.PI / 2), at), k.translate(along(c, 0, d, hub, 24), at))];
  },
};
