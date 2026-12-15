// The cab with its glass and door, and what is in it: seat, levers, switch, steering wheel, pedals, screens; the mirrors outside.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../shared/math.ts";
import { ahead, bar, block, both, slab } from "./lib/plain.ts";

const DARK = "cab_dark";
/** A thin wall between two lines of points that run the same way round: its outside on them. */
function wall(c: Ctx, low: Vec3[], high: Vec3[], thick: number): Mesh {
  const inner = (o: Vec3[]) => o.map((p, i): Vec3 => { const a = o[Math.max(0, i - 1)]!, b = o[Math.min(o.length - 1, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] + (b[1] - a[1]) / l * -thick, p[1] + (b[0] - a[0]) / l * thick, p[2]]; });
  const ring = (o: Vec3[]) => [...o, ...inner(o).reverse()]; return c.kit.loft([ring(low), ring(high)]);
}
/** The whole way round from a left half: right rear, right, front, left, left rear. */
const whole = (half: Vec2[]): Vec2[] => [...half.slice(1).reverse().map((p): Vec2 => [p[0], -p[1]]), ...half];
const plan = (c: Ctx, key: string): Vec2[] => (c.arr(key) as Vec2[]).map((p) => [ahead(c, p[0]), p[1]]);
const level = (c: Ctx, z: number) => z + (c.arr("layout.drawn") as Vec2)[1];
const raised = (o: Vec2[], z: number): Vec3[] => o.map((p) => [p[0], p[1], z]);
/** The upper edge of the walls, where the glass begins: at each place of the plan as high as its sill says, on the slope from floor to waist. */
const sill = (c: Ctx): Vec3[] => { const [, z1, z2] = (c.arr("cab.levels") as number[]).map((z) => level(c, z)), half = (c.arr("cab.sill") as number[]).map((z) => level(c, z)), foot = whole(plan(c, "cab.foot")), waist = whole(plan(c, "cab.waist")); return [...half.slice(1).reverse(), ...half].map((z, i) => { const s = (z - z1!) / (z2! - z1!), a = foot[i]!, b = waist[i]!; return [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, z]; }); };
const stick = (c: Ctx, key: string): Part => { const k = c.kit, [r, h, kr, kh] = c.arr(key) as number[]; return k.part(DARK, k.cylinder(r!, h!, { segments: 12 }), k.translate(k.cylinder(kr!, kh!, { segments: 24, bevel: kr! / 4 }), [0, 0, h!])); };
const pedal = (c: Ctx): Part => { const k = c.kit, [l, w, t] = c.arr("pedal.size") as Vec3; return k.part("tyre_black", k.rotate(block(c, 0, l, -w / 2, w / 2, 0, t, t / 4), [0, 1, 0], -c.p("pedal.slope"))); };
const screen = (c: Ctx, key: string): Part[] => { const k = c.kit, [, , , h, w, t] = c.arr(key) as number[]; return [k.part("screen_dark", block(c, 0, t!, -w! / 2, w! / 2, -h! / 2, h! / 2, t! / 6), block(c, -t! / 20, 0, -w! * 0.46, w! * 0.46, -h! * 0.46, h! * 0.46))]; };

export const components: GroupModule["components"] = {
  // floor, walls up to the glass, posts, rear wall, roof with its beacon
  C_cab(c) {
    const k = c.kit, [z0, z1, , z3] = (c.arr("cab.levels") as number[]).map((z) => level(c, z)), [t] = c.arr("cab.wall") as Vec2, foot = whole(plan(c, "cab.foot")), waist = whole(plan(c, "cab.waist")), head = whole(plan(c, "cab.head")), n = waist.length, r = c.p("cab.post"), low = raised(foot, z1!), top = sill(c), mid = (n - 1) / 2;
    const lid = (o: Vec2[]) => [...o, ...o.map((p): Vec2 => [p[0], -p[1]]).reverse()], [r0, r1] = (c.arr("cab.roof_levels") as Vec2).map((z) => level(c, z)), [bx, by, br, bh] = c.arr("cab.beacon") as number[];
    const inside = (p: Vec2 | Vec3): Vec2 => [p[0] - Math.sign(p[0] - waist[n - 1]![0] / 2) * r, p[1] - Math.sign(p[1]) * r], posts = (c.arr("cab.posts") as number[]).flatMap((i) => [mid - i, mid + i]).map((i) => bar(c, [...inside(top[i]!), top[i]![2]], [...inside(head[i]!), z3!], r, 16));
    return [k.part(DARK, slab(c, foot, z0!, z1!), wall(c, low, top, t), wall(c, [low[n - 1]!, low[0]!], [top[n - 1]!, top[0]!], t), ...posts, slab(c, head, z3!, r0!)), k.part("body_yellow", slab(c, lid(plan(c, "cab.roof").slice(0)), r0!, r1!, t)),
      k.part("rail_orange", k.translate(k.cylinder(br!, bh!, { segments: 24, bevel: br! / 4 }), [ahead(c, bx!), by!, r1!]))];
  },
  C_cab_glass(c) {
    const k = c.kit, [, g] = c.arr("cab.wall") as Vec2, low = sill(c), head = raised(whole(plan(c, "cab.head")), level(c, (c.arr("cab.levels") as number[])[3]!)), n = low.length, rear = (o: Vec3[]): Vec3[] => [o[n - 1]!, o[0]!];
    return k.part("glass_clear", wall(c, low, head, g), wall(c, rear(low), rear(head), g));
  },
  // in its hinge's frame: the hinge at its front edge
  C_cab_door(c) {
    const k = c.kit, [a, b] = c.arr("door.span") as Vec2, [z0, z1] = (c.arr("door.levels") as Vec2).map((z) => level(c, z)), [w, t] = c.arr("door.frame") as Vec2, l = a - b;
    return [k.part(DARK, block(c, -l, 0, 0, t, z0!, z0! + w), block(c, -l, 0, 0, t, z1! - w, z1!), block(c, -w, 0, 0, t, z0! + w, z1! - w), block(c, -l, w - l, 0, t, z0! + w, z1! - w))];
  },
  C_operator_seat(c) {
    const k = c.kit, [l, w, t, z] = c.arr("seat.cushion") as number[], [bt, bw, bh] = c.arr("seat.back") as Vec3, [pl, pw] = c.arr("seat.pedestal") as Vec2, [al, aw, at, az, ay] = c.arr("seat.armrest") as number[], floor = level(c, (c.arr("cab.levels") as number[])[1]!);
    return k.part(DARK, block(c, -l! / 2, l! / 2, -w! / 2, w! / 2, z! - t!, z!, t! / 4), block(c, -l! / 2 - bt, -l! / 2, -bw / 2, bw / 2, z! - t! / 2, z! + bh, bt / 4), block(c, -pl / 2, pl / 2, -pw / 2, pw / 2, floor, z! - t!), ...both(c, block(c, -al! / 2, al! / 2, ay! - aw! / 2, ay! + aw! / 2, az! - at!, az!, at! / 4), block(c, -al! / 2, -al! / 4, w! / 2, ay! - aw! / 2, az! - at!, az!)));
  },
  C_loader_lever: (c) => stick(c, "lever.size"), C_steering_lever: (c) => stick(c, "lever.small"),
  C_direction_switch(c) { const [l, w, h] = c.arr("switch.size") as Vec3; return c.kit.part("rail_orange", block(c, -l / 2, l / 2, -w / 2, w / 2, -h / 2, h / 2, h / 5)); },
  C_steering_wheel(c) {
    const k = c.kit, [r, t, hub] = c.arr("wheel_column.rim") as Vec3, tilt = c.p("wheel_column.tilt"), z = (c.arr("wheel_column.centre") as Vec2)[1] - (c.arr("cab.levels") as number[])[1]!, round = k.revolve([...Array.from({ length: 13 }, (_, i): Vec2 => { const a = i / 12 * 2 * Math.PI; return [r + t * Math.cos(a), t * Math.sin(a)]; })], { segments: 40 });
    const turned = [round, k.translate(k.cylinder(hub, 2 * t, { segments: 24 }), [0, 0, -t]), ...[0, 1, 2].map((i) => k.rotate(bar(c, [hub * 0.9, 0, 0], [r, 0, 0], t / 2, 8), [0, 0, 1], i * 2 * Math.PI / 3))].map((m) => k.rotate(m, [0, 1, 0], -tilt));
    return k.part(DARK, ...turned, bar(c, [0, 0, 0], [z * Math.tan(tilt) * 0.6, 0, -z], c.p("wheel_column.column"), 16));
  },
  C_pedals(c) { const [, w, t] = c.arr("pedal.size") as Vec3, y = c.arr("pedal.aside") as number[]; return c.kit.part(DARK, ...y.map((v) => block(c, -2 * t, 0, v - w / 2, v + w / 2, -t, t))); },
  C_pedal_brake_left: pedal, C_pedal_brake_right: pedal, C_pedal_throttle: pedal,
  C_screens: (c) => screen(c, "screen.main"), C_screen_small: (c) => screen(c, "screen.small"),
  C_mirrors(c) {
    const k = c.kit, [x, y, z0, z1, w, t] = c.arr("mirror.glass") as number[], r = c.p("mirror.arm"), roof = plan(c, "cab.roof")[1]!, top = level(c, (c.arr("cab.roof_levels") as Vec2)[0]) + r * 2, X = ahead(c, x!);
    return [k.part(DARK, ...both(c, block(c, X, X + t!, y! - w! / 2, y! + w! / 2, z0!, z1!, t! / 5), k.tubePath([[roof[0] + r, roof[1] * 0.8, top], [X + t! / 2, y!, top], [X + t! / 2, y!, z1!]], r, { segments: 10 }))), k.part("rod_bright", ...both(c, block(c, X - t! / 20, X, y! - w! * 0.45, y! + w! * 0.45, z0! + w! * 0.05, z1! - w! * 0.05)))];
  },
};
