// The lid, the centre plug with the drives of the rods on it, the small places. Sizes and every place: params/lid.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU } from "../../../generator/skin.ts";
import { HAND, SMALL, WIDE, eight, heads, holed, look, openings, place, plain, put, ring, rods, slab, steps } from "./lib/shapes.ts";

const several = (c: Ctx, key: string) => [c.arr(`places.${key}`)].flat() as number[];
export const components: GroupModule["components"] = {
  C_lid(c) {
    const { k, e, gap } = look(c), R = c.p("lid.r"), deep = c.p("lid.deep"), t = c.p("lid.plate"), s = c.p("lid.sleeve"), rib = c.p("lid.rib"), [open] = c.arr("plug.r") as Vec2, holes = openings(c), low = t - deep + gap, high = -t - gap;
    if (plain(c)) return k.part("lid_steel", k.translate(holed(k, R, [{ at: [0, 0], r: open, n: WIDE }, ...holes], 0, t), [0, 0, -t]), ring(k, R - t, R, -deep, -t - gap, 0, WIDE));
    const plate = holed(k, R, [{ at: [0, 0], r: open, n: WIDE }, ...holes], 0, t);
    const ribs = eight.flatMap((i) => [-1, 1].map((side) => put(k, slab(k, [open + t + gap, -rib / 2, low], [R - t - gap, rib / 2, high]), [0, 0], (2 * i + 1) * c.p("places.half") + side * c.p("lid.rib_at"))));
    return k.part("lid_steel", k.translate(plate, [0, 0, -t]), k.translate(plate, [0, 0, -deep]), ring(k, R - t, R, low, high, 0, WIDE), ring(k, open, open + t, low, high, 0, WIDE), ...holes.map((h) => put(k, ring(k, h.r, h.r + s, low, high, 0, h.n), h.at)), ...ribs);
  },
  C_centre_plug(c) {
    const { k, e, gap } = look(c), deep = c.p("lid.deep"), [, r] = c.arr("plug.r") as Vec2, [far, high] = c.arr("plug.flange") as Vec2, t = c.p("plug.plate"), low = c.p("lid.insulation"), [thick, up] = c.arr("plug.shield") as Vec2, [hole, wall] = c.arr("plug.hole") as Vec2, [br, flats, bh] = c.arr("plug.bolt") as Vec3, at = rods(c).map((p) => ({ at: p, r: hole, n: SMALL }));
    if (plain(c)) return k.part("plug_steel", steps(k, -deep - low, [[r, 0], [far, high - gap]], 0, WIDE), heads(k, c.p("plug.bolts"), br, flats, bh, high, TAU / c.p("plug.bolts") / 2));
    const wide = at.map((h) => ({ ...h, r: hole + wall + gap * 9 }));
    return [k.part("plug_steel", holed(k, r - t - gap, wide, up - deep, thick), holed(k, far, at, gap, high - gap), holed(k, r, at, -t, t), holed(k, r, at, -deep, t), ring(k, r - t, r, t - deep + gap, -t - gap, 0, WIDE), ...at.map((h) => put(k, ring(k, hole, hole + wall, t - deep + gap, -t - gap, 0, SMALL), h.at))),
      k.part("fastener", heads(k, c.p("plug.bolts"), br, flats, bh, high + gap, TAU / c.p("plug.bolts") / 2)), k.part("foil", holed(k, r, at, -deep - low, low - gap))];
  },
  C_small_places(c) {
    const { k, e, gap } = look(c), f = c.p("small.flange"), flange = (c.arr("places.outer") as Vec3)[2], low = c.p("small.low"), stand = (kind: "inner" | "outer", key: string, ...m: ReturnType<typeof ring>[]) => several(c, key).map((i) => put(k, k.merge(m), place(c, kind, i)));
    const oxygen = c.arr("small.oxygen") as Vec2, argon = c.arr("small.argon") as Vec2, gauge = c.arr("small.gauge") as Vec2, [doser, end] = c.arr("lance.doser") as Vec2, [ro, ri, holder, h0, h1] = c.arr("small.relief") as number[], open = c.p("places.relief_hole") - gap * 3, t = f / 2;
    return [k.part("pipe_steel", ...stand("outer", "oxygen", steps(k, gap, [[flange, f], oxygen], e), steps(k, end, [[doser, -gap]], e)), ...stand("inner", "gauges", steps(k, gap, [[flange, f], gauge], e)), ...stand("inner", "argon", steps(k, gap, [[flange, f], argon], e), ring(k, argon[0] * 0.5, argon[0], low, 0, 0, HAND)), ...stand("inner", "spare", steps(k, gap, [[flange, f]], e))),
      k.part("relief_paint", ...stand("inner", "relief", ring(k, ri!, flange, gap, f, 0, HAND), ring(k, ri!, ro!, f + gap, h0!, 0, HAND), ring(k, ri!, holder!, h0! + gap, h1!, e, HAND), ring(k, open - t, open, low, 0, 0, HAND)))];
  },
  C_rod_drives(c) {
    const { k, e } = look(c), [r, motor] = c.arr("drives.r") as Vec2, [z0, z1, z2] = c.arr("drives.z") as Vec3, [foot, t] = c.arr("drives.foot") as Vec2;
    if (plain(c)) { const one = steps(k, z0, [[r, z0 + t], [foot, z1], [motor, z2]], 0, SMALL); return k.part("drive_paint", ...rods(c).map((p) => put(k, one, p))); }
    const body = steps(k, z0, [[r, z0 + t], [foot, z1]], e), top = steps(k, z1 + c.p("look.gap"), [[motor, z2]], e);
    return [k.part("drive_paint", ...rods(c).map((p) => put(k, body, p))), k.part("motor_paint", ...rods(c).map((p) => put(k, top, p)))];
  },
};
