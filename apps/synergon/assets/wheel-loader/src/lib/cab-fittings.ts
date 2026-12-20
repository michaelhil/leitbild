// What belongs to the cab and stands or moves for itself: door, steering wheel, pedals, screens, mirrors.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../../shared/math.ts";
import { dense, frame, panel, ribbon, softRect } from "../../../../generator/panels.ts";
import { bends } from "../../../../generator/lattice.ts";
import { aim } from "../../../../generator/skin.ts";
import { badge } from "./badge.ts";
import { ahead, bar, block } from "./plain.ts";
import { DARK, GLASS, level, type Shell } from "./cab-shell.ts";
import { column } from "./cab-inside.ts";

/** The door in its hinge's frame. */
export function door(c: Ctx, s: Shell): Part[] {
  const k = c.kit, side = s.side(1), steps = c.arr("door.steps") as number[], fine = (o: Vec2[]) => o.flatMap((p, i) => { const q = o[(i + 1) % o.length]!, n = steps[i]!; return Array.from({ length: n }, (_, j): Vec2 => [p[0] + ((q[0] - p[0]) * j) / n, p[1] + ((q[1] - p[1]) * j) / n]); });
  const below = steps[0]! + steps[1]! + steps[2]!, outer = fine(c.arr("door.outline")), inner = fine(c.arr("door.glass")).map((p, i): Vec2 => (i <= below ? [p[0], s.sillAhead(p[0])] : p)), [t, g0, g1] = c.arr("door.thick") as Vec3, [z, x, w, d0, d1] = c.arr("door.bars") as number[], xs = inner.map((p) => p[0]), zs = inner.map((p) => p[1]), a = Math.min(...xs), b = Math.max(...xs), top = Math.max(...zs);
  const [ax, ay] = c.arr("door.axis") as Vec2, [r, off, bend] = c.arr("door.handle_size") as Vec3, [h0, h1] = c.arr("door.handle") as Vec2[], [hr, leaf, gap] = c.arr("door.hinge") as Vec3, home = (m: Mesh) => k.translate(m, [-ahead(c, ax), -ay, 0]);
  const hinges = (c.arr("door.hinges") as Vec2[]).flatMap(([lo, hi]) => { const third = (hi - lo) / 3, l = lo + third + gap, h = hi - third - gap, skin = side(ax - leaf, (lo + hi) / 2, 0)[1]; return [k.translate(k.cylinder(hr, h - l, { segments: 12 }), [ahead(c, ax), ay, level(c, l)]), block(c, ahead(c, ax - leaf), ahead(c, ax), skin - hr / 2, ay + hr / 3, level(c, l), level(c, h), hr / 5)]; });
  return [k.part(DARK, ...[frame(outer, inner, side, -t, 0), ribbon(dense([[a, z!], [b, z!]], t * 4, true), w!, side, d0!, d1!), ribbon(dense([[x!, z!], [x!, top]], t * 8, true), w!, side, d0!, d1!), k.tubePath(bends([side(h0![0], h0![1], -r), side(h0![0], h0![1], off), side(h1![0], h1![1], off), side(h1![0], h1![1], -r)], bend, 4), r, { segments: 12 }), ...hinges].map(home)), k.part(GLASS, home(panel(inner, side, g0, g1, { rings: 3 })))];
}
/** The post's half of its hinges. */
export function knuckles(c: Ctx, s: Shell): Mesh[] {
  const [ax, ay] = c.arr("door.axis") as Vec2, [hr, leaf, gap] = c.arr("door.hinge") as Vec3, side = s.side(1), wide = leaf * 0.8;
  return (c.arr("door.hinges") as Vec2[]).flatMap(([lo, hi]) => { const third = (hi - lo) / 3; return [[lo, lo + third - gap], [hi - third + gap, hi]].flatMap(([l, h]) => [c.kit.translate(c.kit.cylinder(hr, h! - l!, { segments: 12 }), [ahead(c, ax), ay, level(c, l!)]), block(c, ahead(c, ax), ahead(c, ax + wide), side(ax + wide, l!, 0)[1] - hr, ay + hr / 3, level(c, l!), level(c, h!), hr / 5)]); });
}

/** Rim, spokes, hub, the column's head with its two stalks, the bellows under it; the origin is the middle of the rim. */
export function wheel(c: Ctx): Mesh[] {
  const k = c.kit, [R, r, hub] = c.arr("wheel_column.rim") as Vec3, tilt = c.p("wheel_column.tilt"), [w0, w1, t, low, hh] = c.arr("wheel_column.spoke") as number[], way = column(c), tube = k.revolve(Array.from({ length: 17 }, (_, i): Vec2 => { const a = (i / 16) * 2 * Math.PI; return [R + r * Math.cos(a), r * Math.sin(a)]; }), { segments: 64, crease: 60 });
  const spoke = (a: number) => k.rotate(k.loft(Array.from({ length: 7 }, (_, i) => { const q = i / 6, x = hub * 0.8 + (R - r / 2 - hub * 0.8) * q, w = (w0! + (w1! - w0!) * Math.sin(q * Math.PI * 0.5)) / 2, z = -low! * Math.cos(q * Math.PI * 0.5); return ([[-w, -t! / 2], [w, -t! / 2], [w * 0.92, t! / 2], [-w * 0.92, t! / 2]] as Vec2[]).map(([y, h]): Vec3 => [x, y, z + h]); })), [0, 0, 1], Math.PI + a);
  const boss = k.translate(k.revolve([[0, -hh!], [hub * 0.8, -hh!], [hub, -hh! * 0.6], [hub, 0], [hub - t! / 2, t! / 2], [0, t! / 2]], { segments: 40 }), [0, 0, -low! + t! / 2]);
  // the badge in relief on the hub: whoever sits there reads it upright
  const [high, proud] = c.arr("wheel_column.badge") as Vec2, mark = badge(c, high, proud), relief = [...mark.stones, ...mark.eyes].map((m) => k.translate(k.rotate(m, [0, 0, 1], -Math.PI / 2), [0, 0, t! - low!]));
  const turned = [tube, boss, ...relief, ...(c.arr("wheel_column.spokes") as number[]).map(spoke)].map((m) => k.rotate(m, [0, 1, 0], -tilt));
  const [b0, b1, from, to, n, deep] = c.arr("wheel_column.bellows") as number[], [hr, h0, h1] = c.arr("wheel_column.head") as Vec3, up: Vec3 = way(-1), sleeve = aim(k, k.revolve(k.bellowsProfile(b0!, b1!, to! - from!, n!, deep!), { segments: 24, crease: 40 }), way(to!), up);
  const [sr, out, down, er, el, ribs, rise] = c.arr("wheel_column.stalk") as number[], o = way(down!), stalks = [1, -1].flatMap((m) => { const a: Vec3 = [o[0], 0, o[2]], b: Vec3 = [o[0] - rise! / 2, m * out!, o[2] + rise!], l = Math.hypot(b[0] - a[0], b[1], b[2] - a[2]), d: Vec3 = [(b[0] - a[0]) / l, b[1] / l, (b[2] - a[2]) / l];
    const end: Vec2[] = [[0, 0], [sr!, 0], ...Array.from({ length: ribs! }, (_, i) => { const z = (el! * (i + 0.5)) / (ribs! + 1), e = el! / (ribs! + 1); return [[er! * 0.86, z - e * 0.3], [er!, z], [er!, z + e * 0.3]] as Vec2[]; }).flat(), [er!, el! * 0.86], [er! * 0.8, el!], [0, el!]]; return [k.tubePath([a, b], sr!, { segments: 10 }), aim(k, k.revolve(end, { segments: 12 }), b, d)]; });
  return [...turned, bar(c, way(h0), way(h1), hr, 32), sleeve, ...stalks];
}

/** A pedal about its hinge on the floor: a plate with soft corners, rubber ribs across, the sleeve. */
export function pedal(c: Ctx): Part {
  const k = c.kit, [l, w, t, r] = c.arr("pedal.size") as number[], [n, first, step, rw, rh] = c.arr("pedal.ribs") as number[], [hr] = c.arr("pedal.hinge") as number[];
  return k.part("tyre_black", ...[k.extrude(softRect(hr! / 2, -w! / 2, l!, w! / 2, r!, 3), t!, { bevel: t! / 4 }), ...Array.from({ length: n! }, (_, i) => k.translate(k.box(rw!, w! * 0.78, rh! + t! / 4), [first! + i * step!, 0, t! * 0.75]))].map((m) => k.rotate(m, [0, 1, 0], -c.p("pedal.slope"))), bar(c, [0, -w! / 2, 0], [0, w! / 2, 0], hr!, 12));
}
/** What carries them: for each a plate on the floor with two cheeks and the ends of its pin. */
export function pedalFoot(c: Ctx): Mesh[] {
  const k = c.kit, w = (c.arr("pedal.size") as number[])[1]!, [hr, gap, t, half, long] = c.arr("pedal.hinge") as number[], down = level(c, (c.arr("cab.levels") as number[])[1]!) - level(c, (c.arr("pedal.place") as Vec2)[1]) + c.p("cab.joint");
  return (c.arr("pedal.aside") as number[]).flatMap((y) => [block(c, -long! / 2, long! / 2, y - w / 2 - gap! - t!, y + w / 2 + gap! + t!, down, down + t!, t! / 4), ...[1, -1].map((m) => k.translate(block(c, -half!, half!, -t! / 2, t! / 2, down + t! / 2, hr! + t!, t! / 4), [0, y + m * (w / 2 + gap! + t! / 2), 0]))]);
}

/** A screen: its picture's plane at the origin, looking back (-x), the frame a little before it, the housing behind. */
export function screen(c: Ctx, key: string): Mesh[] {
  const k = c.kit, [, , , h, w, t] = c.arr(key) as number[], [r, rim, proud, soft] = c.arr("screen.frame") as number[], o = softRect(-w! / 2, -h! / 2, w! / 2, h! / 2, r!, 4), i = softRect(-w! / 2 + rim!, -h! / 2 + rim!, w! / 2 - rim!, h! / 2 - rim!, r! / 2, 4), at = (a: number, b: number, d: number): Vec3 => [d, -a, b];
  return [panel(o, at, 0, t!, { bevel: soft! }), frame(o, i, at, proud! / 2, -proud!)];
}
/** The arm of the upright screen, from its housing straight to the foot on the post; drawn in the screen's frame. */
export function arm(c: Ctx, post: Vec3, out: Vec3): Mesh[] {
  const k = c.kit, [x, y, z, , , t] = c.arr("screen.main") as number[], [half, , , foot, thick] = c.arr("screen.arm") as number[], turn = c.p("screen.turn"), gap = c.p("cab.joint"), home = (p: Vec3, o: Vec3): Vec3 => { const a = p[0] - o[0], b = p[1] - o[1]; return [a * Math.cos(turn) - b * Math.sin(turn), a * Math.sin(turn) + b * Math.cos(turn), p[2] - o[2]]; };
  const p = home(post, [ahead(c, x!), y!, level(c, z!)]), n = home(out, [0, 0, 0]), off = (d: number): Vec3 => [p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d];
  return [k.tubePath([[t! - half! / 2, 0, p[2]], off(thick!)], half! * Math.SQRT2, { segments: 4 }), aim(k, k.rotate(k.box(foot!, foot!, thick! + half!, { bevel: thick! / 4 }), [0, 0, 1], Math.atan2(n[1], n[0])), off(gap), n)];
}

/** One mirror on the left and what carries it. */
export function mirror(c: Ctx, s: Shell): { black: Mesh[]; glass: Mesh[] } {
  const k = c.kit, [x, y, z0, z1, w, t] = c.arr("mirror.glass") as number[], small = c.arr("mirror.small") as Vec2, [r, rim, deep, soft] = c.arr("mirror.frame") as number[], turn = c.p("mirror.turn"), [ar, bend] = c.arr("mirror.arm") as Vec2, [fr, fh] = c.arr("mirror.foot") as Vec2;
  const put = (m: Mesh, z: number) => k.translate(k.rotate(m, [0, 0, 1], turn), [ahead(c, x!), y!, level(c, z)]), at = (a: number, b: number, d: number): Vec3 => [d, -a, b], one = (lo: number, hi: number) => { const h = hi - lo, o = softRect(-w! / 2, -h / 2, w! / 2, h / 2, r!, 4), i = softRect(-w! / 2 + rim!, -h / 2 + rim!, w! / 2 - rim!, h / 2 - rim!, r! - rim!, 4), m = (lo + hi) / 2;
    return { black: [put(panel(o, at, deep! * 2, t!, { bevel: soft!, rings: 1 }), m), put(frame(o, i, at, deep! * 2 + soft! / 5, 0), m)], glass: put(panel(i, at, deep! * 2, deep!), m) }; };
  const a = one(z0!, z1!), b = one(small[0], small[1]), way = (c.arr("mirror.way") as Vec3[]).map((p): Vec3 => [ahead(c, p[0]), p[1], level(c, p[2])]), last = way.at(-1)!, gap = c.p("cab.joint"), lx = (c.arr("mirror.way") as Vec3[]).at(-1)![0], lz = (c.arr("mirror.way") as Vec3[]).at(-1)![2], wall = s.side(1)(lx, lz, gap), from = s.side(1)(lx, lz, 1), n: Vec3 = [from[0] - wall[0], from[1] - wall[1], from[2] - wall[2]];
  const foot = (p: Vec3, d: Vec3) => aim(k, k.cylinder(fr, fh, { segments: 12 }), p, d), start = way[0]!;
  return { black: [...a.black, ...b.black, k.tubePath(bends([[start[0], start[1], start[2] - gap - fh / 2], ...way.slice(1, -1), last, [wall[0] + n[0] * fh * 0.5, wall[1] + n[1] * fh * 0.5, wall[2]]], bend, 3), ar, { segments: 9 }), foot([start[0], start[1], start[2] - gap], [0, 0, -1]), foot(wall, n),
    ...[z0! + (z1! - z0!) / 4, z0! + ((z1! - z0!) * 3) / 4, (small[0] + small[1]) / 2].map((z) => bar(c, [ahead(c, x!) + t! * 0.9, y!, level(c, z)], [way[2]![0], way[2]![1], level(c, z)], ar * 1.3, 8))], glass: [a.glass, b.glass] };
}
