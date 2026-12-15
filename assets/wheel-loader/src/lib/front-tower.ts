// The front frame's steel: two plates a side with a closed back, the ears and the drum of the joint, the cave between them, the deck over the axle, the towing eyes.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import { pierced } from "../../../../generator/skin.ts";
import type { Vec2, Vec3 } from "../../../../shared/math.ts";
import { ahead, block, both, drawn, pin, plate, round, slab } from "./plain.ts";
import { bent, cover, head, holed, ringed, shaped, stud, tread } from "./front-shape.ts";

/** The two plates round a steering cylinder's eye, with an arm back to the frame. */
export const lugs = (c: Ctx, at: Vec2, from: Vec2[]): Mesh[] => { const [a, b, r] = c.arr("steer.lug") as Vec3, z = c.p("pins.steer_height"), o = round([[at[0], at[1], r], ...from.map((p): Vec3 => [p[0], p[1], r / 2])], 20); return both(c, slab(c, o, z + a, z + b), slab(c, o, z - b, z - a)); };

/** Both towers: an outer and an inner plate with the window through them, the hubs round the pins, and the wall that closes them behind and sweeps down to the joint. */
export function towers(c: Ctx): Mesh[] {
  const [y0, y1, y2, y3] = c.arr("lanes.tower") as [number, number, number, number], w = drawn(c, "tower.window")[0]!, hole = [ringed(...w, (c.arr("tower.window") as number[][])[0]![2]!, 24)], bevel = c.p("tower.bevel"), t = c.p("tower.wall_thick");
  const foot = pin(c, "lift_foot"), hub = ringed(...foot, c.p("lift.eye"), 12), eyes = c.arr("lanes.lift_eye") as Vec2, gap = (eyes[0] - y1) / 20, [half, r] = c.arr("tower.inner_pins") as Vec2;
  return both(c, holed(c, shaped(c, "tower.inner"), hole, y0, y1, bevel), holed(c, shaped(c, "tower.outline"), hole, y2, y3, bevel), plate(c, hub, y1, eyes[0] - gap), plate(c, hub, eyes[1] + gap, y2), bent(c, "tower.back", t, y1, y2),
    ...["boom_pivot", "lift_foot"].map((p) => { const q = pin(c, p); return stud(c, [q[0], y0, q[1]], [0, -1, 0], r, half, 20); }));
}
/** What lies between the two towers: the wall behind the tilt cylinder, the cave under it, the deck down to the axle, the tilt cylinder's ears and a tread across the top. */
export function middle(c: Ctx): Mesh[] {
  const [y0] = c.arr("lanes.tower") as number[], t = c.p("tower.wall_thick"), [p0, p1] = c.arr("lanes.pair") as Vec2, tilt = pin(c, "tilt_foot"), back = drawn(c, "tower.tilt_ear").map((p, i): Vec3 => [...p, (c.arr("tower.tilt_ear") as Vec3[])[i]![2]]);
  return [bent(c, "tower.middle", t, -y0!, y0!), bent(c, "tower.cave", t, -y0!, y0!), bent(c, "tower.deck", -t, -y0!, y0!), ...both(c, plate(c, round([[tilt[0], tilt[1], c.p("tilt.eye")], ...back]), p0, p1, c.p("tower.bevel"))), ...tread(c, shifted(c, "tower.tread"))];
}
/** A tread's room as read off a picture [from, to, aside from, to, height of its top] in the model. */
export const shifted = (c: Ctx, key: string): [number, number, number, number, number] => { const [a, b, y0, y1, z] = c.arr(key) as number[]; return [ahead(c, a!), ahead(c, b!), y0!, y1!, z! + c.arr("layout.drawn")[1]!]; };
/** The seat on the front axle with the bolts that clamp it, and the plate with the two towing eyes ahead of it. */
export function seat(c: Ctx): Mesh[] {
  const [y0, y1, y2] = c.arr("lanes.tower") as [number, number, number], [a, b, low, high] = c.arr("tower.axle_wing") as [number, number, number, number], [bx, ya, yb, flats, h] = c.arr("tower.axle_bolts") as [number, number, number, number, number], axle = c.p("layout.half_wheelbase");
  const [x0, z0, z1, bay, deep] = c.arr("eyes.plate") as [number, number, number, number, number], [ex, ey, er, hole] = c.arr("eyes.at") as [number, number, number, number], n = 9, arc = (m: number) => Array.from({ length: n }, (_, i): Vec2 => { const f = (i / (n - 1)) * Math.PI; return [ex + er * Math.sin(f), m * ey + er * Math.cos(f)]; });
  const plan: Vec2[] = [[x0, y0], [x0, -y0], [ex - er, -y0], ...arc(-1).reverse(), [deep, -bay], [deep, bay], ...arc(1).reverse(), [ex - er, y0]];
  return [...both(c, block(c, a, b, y1, y2, low, high), ...[-1, 1].flatMap((i) => [ya, yb].map((y) => head(c, [axle + i * bx, y, high], [0, 0, 1], flats, h)))), c.kit.translate(pierced(c.kit, plan, [ringed(ex, ey, hole, 24), ringed(ex, -ey, hole, 24)], z1 - z0, c.p("tower.bevel")), [0, 0, z0])];
}
/** The frame's side of the joint: a plate for the upper pin that reaches from tower to tower, a drum with ring grooves for the lower one, a belly that slants down to it. */
export function joint(c: Ctx): Mesh[] {
  const k = c.kit, [upper, lower] = c.arr("hitch.front_levels") as Vec2[], [hub, above] = c.arr("hitch.hub") as Vec2, bevel = c.p("tower.bevel"), [wx, wy, wr] = c.arr("hitch.ear_window") as Vec3, ribs = c.arr("hitch.front_ribs") as unknown as Vec2[][], t = c.p("hitch.rib_half"), at = c.arr("hitch.rib_at") as number[];
  const ear = (key: string) => { const half = c.arr(key) as Vec2[]; return [...half, ...half.slice().reverse().map((p): Vec2 => [p[0], -p[1]])]; }, window = (m: number) => k.roundedRectOutline(2 * wr, 2 * wr, wr / 2, 3).map((p): Vec2 => [p[0] + wx, p[1] + m * wy]);
  const [half, leg, deep, thick] = c.arr("belly.size") as [number, number, number, number], a = drawn(c, "belly.ends"), l = Math.hypot(a[1]![0] - a[0]![0], a[1]![1] - a[0]![1]), turn = Math.atan2(a[0]![1] - a[1]![1], a[0]![0] - a[1]![0]);
  const u: Vec2[] = [[0, -half], [l, -half], [l, leg - half], [deep, leg - half + deep / 4], [deep, half - leg - deep / 4], [l, half - leg], [l, half], [0, half]];
  return [k.translate(pierced(k, ear("hitch.upper_ear"), [window(1), window(-1)], upper![1] - upper![0], bevel), [0, 0, upper![0]]), k.translate(k.cylinder(hub, upper![1] - upper![0] + 2 * above, { segments: 32, bevel }), [0, 0, upper![0] - above]),
    slab(c, ear("hitch.lower_ear"), lower![0], lower![1], bevel), k.revolve(c.arr("hitch.drum") as Vec2[], { segments: 32 }), ...ribs.flatMap((p, i) => both(c, plate(c, p, at[i]! - t, at[i]! + t))),
    k.translate(k.rotate(k.extrude(u, thick, { bevel }), [0, 1, 0], -turn), [a[1]![0], 0, a[1]![1]])];
}
/** The lugs the lock bar lies on: one with its pin, one under its other end. */
export function barSeat(c: Ctx): Mesh[] { const [x, y, r] = [...(c.arr("lock_bar.place") as Vec3).slice(0, 2), (c.arr("lock_bar.lug") as Vec3)[0]] as Vec3, [, l0, l1] = c.arr("lock_bar.lug") as Vec3, y1 = (c.arr("lanes.tower") as number[])[1]!, far = x + (c.arr("lock_bar.size") as Vec3)[0]; return [x, far].map((q) => slab(c, round([[q, y, r], [q, y1, r]]), l0, l1)); }
/** What stands on the towers' outer sides, dark: the plates over the pins, each drop-shaped with one bolt in its tail. */
export function drops(c: Ctx): { plates: Mesh[]; bolts: Mesh[] } {
  const y = (c.arr("lanes.tower") as number[])[3]!, [r, tail, t] = c.arr("tower.drop") as Vec3, [pinR, out, flats, h] = c.arr("tower.drop_pin") as [number, number, number, number];
  const at = (["boom_pivot", "lift_foot"] as const).map((p, i): [Vec2, Vec2] => { const q = pin(c, p), e = (c.arr("tower.drop_tail") as Vec2[])[i]!; return [q, [q[0] + e[0], q[1] + e[1]]]; });
  return { plates: at.flatMap(([q, e]) => [cover(c, round([[...q, r], [...e, tail]], 40), y, y + t, t / 5), stud(c, [q[0], y + t, q[1]], [0, 1, 0], pinR, out, 32)]), bolts: at.map(([, e]) => head(c, [e[0], y + t, e[1]], [0, 1, 0], flats, h)) };
}
