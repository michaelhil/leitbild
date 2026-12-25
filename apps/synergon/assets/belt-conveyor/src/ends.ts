// The two ends: where stone gets on and where it falls off, with the drums, the drive, what cleans the belt, and the guards.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../shared/math.ts";
import { bar, belt, plate, rod, row, wires } from "./lib/pieces.ts";

/** A drum lying across, its shaft to `out` on both sides, with bolts on its face, so that one sees it turn. */
function drum(c: Ctx, material: string, shaftOut: number, s: number) {
  const k = c.kit, [R, face, shaft, wall, inset] = c.arr("ends.drum"), r = R - c.p("belt.thick"), n = c.p("ends.faces"), [bolts, pitch, bolt, high] = c.arr("ends.bolts");
  const heads = [-1, 1].flatMap((y) => Array.from({ length: bolts }, (_, i) => { const a = (i / bolts) * 2 * Math.PI, x = pitch * Math.cos(a), z = pitch * Math.sin(a); return rod(k, [x, y * (face / 2 - inset), z], [x, y * (face / 2 - inset + high), z], bolt, 6); }));
  // a shell with a disc set a little into each end
  const shell = k.transform(k.tube(r, r - wall, face, { segments: n }), [1, 0, 0, 0, 0, 0, 1, -face / 2, 0, -1, 0, 0, 0, 0, 0, 1]), discs = [-1, 1].map((y) => rod(k, [0, y * (face / 2 - inset - wall), 0], [0, y * (face / 2 - inset), 0], r - wall, n));
  return row(c, [k.part(material, shell), k.part("drum_steel", discs), k.part("shaft_steel", rod(k, [0, -shaftOut, 0], [0, shaftOut, 0], shaft / 2, n / 2), heads)], belt(c, s, -R));
}
/** Four walls of thin sheet between a lower and an upper rectangle. */
function funnel(c: Ctx, low: [Vec2, Vec2, number], high: [Vec2, Vec2, number], t: number) {
  const ring = ([[x0, x1], [y0, y1], z]: [Vec2, Vec2, number], d: number): Vec3[] => [[x0 + d, y0 + d, z], [x1 - d, y0 + d, z], [x1 - d, y1 - d, z], [x0 + d, y1 - d, z]];
  return c.kit.loft([ring(low, 0), ring(high, 0), ring(high, t), ring(low, t), ring(low, 0)], { capStart: false, capEnd: false });
}
export const components: GroupModule["components"] = {
  C_tail_drum: (c) => drum(c, "drum_steel", c.p("ends.shaft_tail"), 0),
  C_head_drum: (c) => drum(c, "lagging", c.p("ends.shaft_head"), c.p("setting.length")),
  C_tail_frame: (c) => {
    // side plates; the drum's bearings slide in them, pushed back by a screw on each side: so the belt is kept tight
    const k = c.kit, [R] = c.arr("ends.drum"), side = c.p("frame.side"), [t, tie] = c.arr("ends.plate"), [back, to, top, low] = c.arr("ends.tail_plate"), [bx, by, bz, screw, ahead] = c.arr("ends.take_up");
    return row(c, [k.part("frame_steel", [-1, 1].flatMap((y) => [plate(k, [[-back, top], [-back, low], [to, low], [to, top]], y * side, t), bar(k, [-back, y * side, top], [to, y * side, top], tie, t), bar(k, [-back, y * side, low], [to, y * side, low], tie, t)]), bar(k, [-back + tie, -side, low], [-back + tie, side, low], tie), bar(k, [to - tie, -side, low], [to - tie, side, low], tie)),
      k.part("bearing_paint", [-1, 1].map((y) => k.translate(k.box(bx, by, bz, { bevel: by / 6 }), [0, y * (side + t / 2 + by / 2), -R - bz / 2]))), k.part("shaft_steel", [-1, 1].map((y) => rod(k, [bx / 2 - .01, y * (side + t / 2 + by / 2), -R], [ahead, y * (side + t / 2 + by / 2), -R], screw / 2, 10))), k.part("frame_steel", [-1, 1].map((y) => k.translate(k.box(tie / 2, by, bz), [ahead, y * (side + t / 2 + by / 2), -R - bz / 2])))]);
  },
  C_head_frame: (c) => {
    const k = c.kit, [R] = c.arr("ends.drum"), side = c.p("frame.side"), [t, tie] = c.arr("ends.plate"), o = c.arr("ends.head_plate") as Vec2[], [bx, by, bz] = c.arr("ends.take_up"), deep = o[o.length - 1]!;
    return row(c, [k.part("frame_steel", [-1, 1].flatMap((y) => [plate(k, o as [number, number][], y * side, t), bar(k, [o[0]![0], y * side, o[0]![1]], [o[1]![0], y * side, o[1]![1]], tie, t)]), bar(k, [deep[0] + tie, -side, deep[1] + tie], [deep[0] + tie, side, deep[1] + tie], tie)),
      k.part("bearing_paint", [-1, 1].map((y) => k.translate(k.box(bx, by, bz, { bevel: by / 6 }), [0, y * (side + t / 2 + by / 2), -R - bz / 2])))]);
  },
  C_feed_hopper: (c) => {
    // a funnel, and skirts that keep the stone on the belt until it lies still; rubber where the stone leaves them
    const k = c.kit, [x0, x1, y1, z0, z1] = c.arr("feed.skirt"), [u0, u1, v1, w1] = c.arr("feed.funnel"), neck = c.p("feed.neck"), t = c.p("feed.sheet"), post = c.p("feed.post"), side = c.p("frame.side"), [gate, thick] = c.arr("feed.curtain"), low = -c.p("frame.top");
    return row(c, [k.part("sheet_steel", funnel(c, [[x0, neck], [-y1, y1], z1], [[u0, u1], [-v1, v1], w1], t), [-1, 1].map((y) => plate(k, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y * (y1 - t / 2), t)), k.translate(k.box(t, 2 * y1, z1 - z0 / 2), [x0 + t / 2, 0, z0 / 2]), k.translate(k.box(x1 - neck, 2 * y1, t), [(x1 + neck) / 2, 0, z1 - t])),
      k.part("belt_rubber", k.translate(k.box(thick, 2 * (y1 - t), z1 - gate - t), [x1 - thick, 0, gate])), k.part("frame_steel", [x0 + post, neck - post].flatMap((x) => [-1, 1].flatMap((y) => [bar(k, [x, y * side, low + .05], [x, y * side, z1 + (w1 - z1) * .3], post, post, [1, 0, 0]), bar(k, [x, y * y1, z1 - post], [x, y * side, z1 - post], post)])))]);
  },
  C_hopper_stone: (c) => {
    const k = c.kit, [x0] = c.arr("feed.skirt"), neck = c.p("feed.neck"), [, , y1, , z1] = c.arr("feed.skirt"), [u0, u1, v1, w1] = c.arr("feed.funnel"), t = c.p("feed.sheet") * 1.5, [f, nx, ny, rough] = c.arr("feed.stone"), mix = (a: number, b: number) => a + (b - a) * f, X = [mix(x0, u0) + t, mix(neck, u1) - t], Y = mix(y1, v1) - t, z = mix(z1, w1);
    let seed = 11; const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647, own = Array.from({ length: (nx + 1) * (ny + 1) }, () => (chance() - .5) * rough);
    const rings = Array.from({ length: nx + 1 }, (_, i): Vec3[] => { const x = X[0]! + ((X[1]! - X[0]!) * i) / nx, a = i / nx; const top = Array.from({ length: ny + 1 }, (_, j): Vec3 => { const y = Y - (2 * Y * j) / ny, b = j / ny; return [x, y, z + own[i * (ny + 1) + j]! + .6 * rough * Math.sin(Math.PI * a) * Math.sin(Math.PI * b)]; }); return [...top, [x, -Y, z - rough], [x, Y, z - rough]]; });
    return row(c, [k.part("stone_grey", k.loft(rings, { crease: 20 }))]);
  },
  C_head_hood: (c) => {
    // a hood that turns the stone down where it flies off the drum; open below
    const k = c.kit, o = c.arr("hood.side") as Vec2[], y1 = c.p("hood.half"), t = c.p("feed.sheet"), [gate, thick] = c.arr("hood.curtain"), n = o.length, roof = c.arr("hood.roof") as [number, number];
    // the sheet follows the side's outline from its front foot, up and back over the belt
    const sheet = Array.from({ length: roof[1] - roof[0] }, (_, i) => { const a = o[(roof[0] + i) % n]!, b = o[(roof[0] + i + 1) % n]!; return bar(k, [a[0], 0, a[1]], [b[0], 0, b[1]], 2 * y1, t, Math.abs(b[0] - a[0]) > .01 ? [0, 0, 1] : [1, 0, 0]); });
    const back = o[roof[1] % n]!;
    return row(c, [k.part("sheet_steel", [-1, 1].map((y) => plate(k, o as [number, number][], y * (y1 + t / 2), t)), sheet), k.part("belt_rubber", k.translate(k.box(thick, 2 * y1, back[1] - gate), [back[0] + thick, 0, gate]))]);
  },
  C_scraper: (c) => {
    // a hard blade that a spring presses against the belt on its way back, under the drum's front
    const k = c.kit, side = c.p("frame.side"), [R] = c.arr("ends.drum"), [angle, blade, thick, arm] = c.arr("scraper.blade"), b = c.p("belt.width") / 2, d: Vec3 = [Math.cos(angle), 0, Math.sin(angle)], at = (r: number, y: number): Vec3 => [d[0] * r, y, d[2] * r];
    return row(c, [k.part("scraper_red", bar(k, at(R + .001 + blade / 2, -b), at(R + .001 + blade / 2, b), thick, blade, d)), k.part("frame_steel", rod(k, at(R + blade + arm / 2, -side), at(R + blade + arm / 2, side), arm / 2, 10), [-1, 1].map((y) => bar(k, at(R + blade + arm / 2, y * side), [0, y * side, d[2] * R], arm, arm / 3, [0, 1, 0])))]);
  },
  C_drive: (c) => {
    // the gear sits on the drum's shaft and an arm keeps it from turning with it; the motor lies along the belt
    const k = c.kit, [gx, gy, gz, off] = c.arr("drive.gear"), [r, long, cowl] = c.arr("drive.motor"), [ax, ay, az, w] = c.arr("drive.arm"), y = off + gy / 2, n = c.p("drive.ribs"), x = -gx / 2, end: Vec3 = [x - long, y, 0];
    return row(c, [k.part("motor_paint", k.translate(k.box(gx, gy, gz, { bevel: gy / 6 }), [0, y, -gz * .62]), rod(k, [x + .01, y, 0], end, r, n, r / 10), rod(k, end, [end[0] - cowl, y, 0], r * 1.06, n, r / 8), k.translate(k.box(r * 1.2, r * 1.1, r * .8, { bevel: r / 10 }), [x - long / 2, y, r * .85]), Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI; return bar(k, [x - .06, y + r * Math.cos(a), r * Math.sin(a)], [end[0] + .03, y + r * Math.cos(a), r * Math.sin(a)], r / 14, r / 5, [0, Math.cos(a), Math.sin(a)]); })),
      k.part("frame_steel", bar(k, [0, off + ay, -gz * .55], [ax, off + ay, az], w), bar(k, [ax, off + ay, az], [ax, -off, az], w))]);
  },
  C_tail_guard: (c) => {
    // wire panels so far past the drum that no hand gets to where the belt runs onto it
    const k = c.kit, [back, ahead, low, high, y1] = c.arr("guard.tail"), [, , frame, wire] = c.arr("guard.basket"), mesh = c.p("guard.mesh"), X: Vec3 = [back + ahead, 0, 0], Z: Vec3 = [0, 0, high - low];
    return row(c, [k.part("guard_yellow", [-1, 1].flatMap((y) => wires(k, [-back, y * y1, low], X, Z, frame, wire, mesh)), wires(k, [-back, -y1, low], [0, 2 * y1, 0], Z, frame, wire, mesh))]);
  },
};
