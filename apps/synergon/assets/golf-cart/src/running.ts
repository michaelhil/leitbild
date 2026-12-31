// The running gear: four wheels on turf tyres, the axles with motor and steering, which stay on the ground, and the frame with its springs, which carries the body.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Kit, Mesh, Part } from "../../../generator/kit.ts";
import { bar, web } from "../../../generator/lattice.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { softBox } from "../../../generator/panels.ts";
import { aim, around, bends, polar, TAU, turned } from "../../../generator/skin.ts";

/** What was made about Z, laid across the cart: its Z to the left. */
const across = (k: Kit, m: Mesh) => k.rotate(m, [1, 0, 0], -TAU / 4);
/** A round thing across the cart, from its section [radius, y] from axis to axis. */
const lying = (k: Kit, section: Vec2[], n: number) => across(k, turned(k, section, n));
const both = (k: Kit, ...m: Mesh[]) => m.flatMap((one) => [one, k.mirrorY(one)]);
/** The outline round two circles, as a belt lies round two pulleys. */
function belt([ax, ay]: Vec2, ra: number, [bx, by]: Vec2, rb: number, n: number): Vec2[] {
  const to = Math.atan2(by - ay, bx - ax), off = Math.acos((ra - rb) / Math.hypot(bx - ax, by - ay));
  const arc = (x: number, y: number, r: number, from: number, til: number) => Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = from + ((til - from) * i) / n; return [x + r * Math.cos(a), y + r * Math.sin(a)]; });
  return [...arc(bx, by, rb, to - off, to + off), ...arc(ax, ay, ra, to + off, to + TAU - off)];
}
/** A bar of one rectangular section along a line, cut upright. */
const member = (k: Kit, line: Vec3[], [w, h]: Vec2, e: number) => k.loft(line.map(([x, y, z]) => k.rectOutline(w, h).flatMap(([a, b]): Vec3[] => { const s = Math.sign(a), t = Math.sign(b), p: Vec3 = [x, y + a, z + b - t * e], q: Vec3 = [x, y + a - s * e, z + b]; return s === t ? [p, q] : [q, p]; })));

/** A wheel about Z, its outside up. */
function wheel(c: Ctx): Part[] {
  const { kit } = c, [R, half] = c.arr("wheels.tyre") as Vec2, real = (key: string) => (c.arr(key) as Vec2[]).map(([r, w]): Vec2 => [r * R, w * half]), crown = real("tyre.crown"), n = c.p("tyre.faces");
  const tyre = turned(kit, [...real("tyre.inside").reverse().map(([r, z]): Vec2 => [r, -z]), ...crown.slice(1).reverse().map(([r, z]): Vec2 => [r, -z]), ...crown.slice(1), ...real("tyre.outside")], n, { crease: 40 });
  // the blocks stand on the tread's section: `s` metres along it from its middle
  const on = (s: number): Vec2 => { let left = Math.abs(s), i = 0; const far = (j: number) => Math.hypot(crown[j + 1]![0] - crown[j]![0], crown[j + 1]![1] - crown[j]![1]); while (i < crown.length - 2 && left > far(i)) left -= far(i++); const [p, q] = [crown[i]!, crown[i + 1]!], t = left / far(i); return [p[0] + (q[0] - p[0]) * t, Math.sign(s) * (p[1] + (q[1] - p[1]) * t)]; };
  const [long, high, deep] = c.arr("tyre.block") as Vec3, lean = c.p("tyre.slant"), count = c.p("tyre.count"), rows = c.arr("tyre.rows") as Vec2[];
  // a block is its top and four sides that run to one point deep in the rubber: close, low blocks for few triangles
  const block = (s: number, w: number, a0: number) => {
    const p = on(s - w), q = on(s + w), l = Math.hypot(q[0] - p[0], q[1] - p[1]), out: Vec2 = [(q[1] - p[1]) / l, (p[0] - q[0]) / l], at = (o: number, a: number, d: number): Vec3 => { const m = on(s + o); return polar(m[0] + out[0] * d, a, m[1] + out[1] * d); };
    return kit.shade([...([[-1, -1], [1, -1], [1, 1], [-1, 1]] as Vec2[]).map(([i, j]) => at(j * w, a0 + (i * long + lean * j * w * (Math.sign(s) || 1)) / R, high)), at(0, a0, -deep)], [0, 1, 2, 0, 2, 3, 1, 0, 4, 2, 1, 4, 3, 2, 4, 0, 3, 4], { orient: true, crease: 20 });
  };
  const tread = rows.flatMap(([s, w], i) => (i ? [1, -1] : [1]).map((side) => around(kit, block(side * s, w, ((i % 2) * TAU) / count / 2 + (side * i * TAU) / count / 6), count)));
  const [m, mh, mb] = c.arr("rim.faces") as Vec3, spokes = c.p("rim.spokes"), [thick, fall] = c.arr("rim.spoke_thick") as Vec2, [pitch, nr, nh] = c.arr("rim.nut") as Vec3, hub = c.arr("rim.hub") as Vec2[], face = hub[4]![1], [v0, v1] = c.arr("rim.valve") as [Vec2, Vec2];
  const spoke = kit.loft((c.arr("rim.spoke") as Vec3[]).map(([r, w, f]) => [[r, -w / 2, f - thick], [r, w / 2, f - thick], [r, w / 2 - fall, f], [r, fall - w / 2, f]] as Vec3[]), { crease: 40 });
  return [
    kit.part("tyre", tyre, ...tread, turned(kit, c.arr("rim.back") as Vec2[], mb)),
    kit.part("alloy", turned(kit, c.arr("rim.lip") as Vec2[], m, { crease: 35 }), turned(kit, hub, mh, { crease: 35 }), around(kit, spoke, spokes), around(kit, kit.translate(kit.extrude(kit.circleOutline(nr, 6), nh), [pitch, 0, face]), c.p("rim.nuts"), TAU / 8), kit.rotate(kit.tubePath([[v0[0], 0, v0[1]], [v1[0], 0, v1[1]]], c.p("rim.valve_radius"), { segments: 6 }), [0, 0, 1], TAU / spokes / 2)),
  ];
}
const left = (c: Ctx) => c.kit.mapParts(wheel(c), (m) => across(c.kit, m)), right = (c: Ctx) => c.kit.mapParts(left(c), c.kit.mirrorY);

export const components: GroupModule["components"] = {
  C_wheel_front_left: left, C_wheel_front_right: right, C_wheel_rear_left: left, C_wheel_rear_right: right,

  C_axles: (c) => {
    const { kit } = c, high = c.p("wheels.high"), [front, rear] = (c.arr("main.track") as Vec2).map((t) => t / 2) as Vec2, base = c.p("main.wheelbase"), n = c.p("axle.faces"), few = c.p("axle.small"), e = c.p("axle.bevel");
    const up = (m: Mesh, x = 0, y = 0, z = 0) => kit.translate(m, [x, y, high + z]), rod = (p: Vec3, q: Vec3, r: number, s = few) => kit.tubePath([p, q], r, { segments: s });
    // ---- the rear axle: tube, brakes, gearbox, motor
    const tube = c.arr("axle.tube") as Vec2[], [pr, p0, p1] = c.arr("axle.plate") as Vec3, drum = (c.arr("axle.drum") as Vec2[]).map(([r, d]): Vec2 => [r, rear - d]);
    const axle = lying(kit, [[0, -tube[0]![1]], ...tube.map(([r, y]): Vec2 => [r, -y]), ...tube.slice().reverse(), [0, tube[0]![1]]], n);
    const [mx, mz] = c.arr("motor.at") as Vec2, [ra, rm, y0, y1] = c.arr("axle.case") as [number, number, number, number], [out, wide, br] = c.arr("axle.joint") as Vec3, shape = (g: number) => belt([0, 0], ra + g, [mx, mz], rm + g, Math.round(n / 2)), mid = (y0 + y1) / 2;
    const slab = (outline: Vec2[], a: number, b: number, bevel: number) => kit.translate(kit.rotate(kit.extrude(outline, b - a, { bevel }), [1, 0, 0], TAU / 4), [0, b, 0]);
    const line = shape(out / 2), length = line.map((p, i) => Math.hypot(line[(i + 1) % line.length]![0] - p[0], line[(i + 1) % line.length]![1] - p[1])), all = length.reduce((a, b) => a + b, 0), bolts = c.p("axle.bolts");
    const heads = Array.from({ length: bolts }, (_, i) => { let d = (i * all) / bolts, j = 0; while (d > length[j]!) d -= length[j++]!; const p = line[j]!, q = line[(j + 1) % line.length]!, t = d / length[j]!; return kit.translate(across(kit, bar(br, wide + br, 6)), [p[0] + (q[0] - p[0]) * t, mid - (wide + br) / 2, p[1] + (q[1] - p[1]) * t]); });
    const [f0, f1] = c.arr("motor.fins") as Vec2, fins = c.p("motor.fin_count"), [m0, m1, m2] = c.arr("motor.long") as Vec3, end = c.arr("motor.end") as Vec2[], [bd, bw, bh, bs] = c.arr("motor.box") as [number, number, number, number];
    const star = Array.from({ length: fins * 4 }, (_, i): Vec2 => { const a = ((Math.floor(i / 4) + [0, 3, 4, 7][i % 4]! / 9) / fins) * TAU, r = i % 4 === 1 || i % 4 === 2 ? f1 : f0; return [r * Math.cos(a), r * Math.sin(a)]; });
    const motor = [slab(star, m1, m2, 0), lying(kit, [[0, m0], [f1, m0], [f1, m1], [0, m1]], n), lying(kit, [[0, end[0]![1]], ...end, [0, end.at(-1)![1]]], n), kit.translate(kit.rotate(softBox(bh, bw, bd + (f1 - f0), bs, 2), [0, 1, 0], -TAU / 4), [-f0, (m1 + m2) / 2, 0])].map((m) => kit.translate(m, [mx, 0, mz]));
    // ---- what holds a leaf spring to the axle
    const [ly, lz] = c.arr("leaf.at") as Vec3, [lw, lt] = c.arr("leaf.size") as Vec2, leaves = (c.arr("leaf.half") as number[]).length, [sx, sy, sr, down] = c.arr("axle.seat") as [number, number, number, number], [px, py, pt] = c.arr("axle.seat_plate") as Vec3, low = lz - high - leaves * lt;
    const hoop = (y: number) => kit.tubePath([[-sx, y, -down], ...Array.from({ length: few + 1 }, (_, i): Vec3 => { const a = TAU / 2 - ((TAU / 2) * i) / few; return [sx * Math.cos(a), y, sx * Math.sin(a)]; }), [sx, y, -down]], sr, { segments: 6 });
    const holder = [kit.translate(kit.box(px, py, pt, { bevel: e / 2 }), [0, ly, low - pt]), kit.translate(kit.box(sx * 2 - sr * 2, lw, high - lz, { bevel: e / 2 }), [0, ly, lz - high])], bolted = [1, -1].map((s) => hoop(ly + s * sy));
    // ---- the front axle: beam, forks, king pins, stub axles, steering
    const [bx, by, bz] = c.arr("beam.size") as Vec3, [ky, kr, kh] = c.arr("beam.pin") as Vec3, [yr, y2, yt] = c.arr("beam.yoke") as Vec3, [ar, cr, cl, ball] = c.arr("beam.stub") as [number, number, number, number], [ax, ay, aw, at] = c.arr("beam.arm") as [number, number, number, number], [ur, uh, ut] = c.arr("beam.cup") as Vec3, [cy] = c.arr("coil.at") as Vec3;
    const plate = (a: Vec2, r: number, b: Vec2, s: number, t: number) => kit.extrude(belt(a, r, b, s, Math.round(n / 3)), t, { bevel: e / 2 }), fork = plate([0, by - yr], yr, [0, ky], yr, yt), armZ = -y2 - yt - at;
    const [rr, rl, wr, wl, dr] = c.arr("beam.rack") as number[], folds = c.p("beam.folds"), rackZ = armZ + at + rr! / 2, [qy, qr, ql, tr, tl] = c.arr("beam.pinion") as number[], way = c.arr("beam.pinion_way") as Vec3;
    const bellows = lying(kit, [[0, rl! - e], ...Array.from({ length: folds * 2 + 1 }, (_, i): Vec2 => [i % 2 ? wr! - (i * e) / folds / 2 : rr! - (i * e) / folds / 2, rl! + ((wl! - rl!) * i) / folds / 2]), [0, wl!]], n / 2);
    const ahead = (m: Mesh) => kit.translate(m, [base, 0, 0]);
    const dark = [
      axle, ...both(kit, lying(kit, [[0, rear - p0], [pr, rear - p0], [pr, rear - p1], [0, rear - p1]], n), ...holder), slab(shape(0), y0, y1, e * 2), slab(shape(out), mid - wide / 2, mid + wide / 2, e / 2),
      ...[kit.translate(kit.box(bx, by * 2, bz, { bevel: e }), [0, 0, -bz / 2]), ...both(kit, kit.translate(fork, [0, 0, y2]), kit.translate(fork, [0, 0, -y2 - yt]), kit.translate(kit.box(yr * 2, yr, (y2 + e) * 2, { bevel: e / 2 }), [0, by - yr, -y2 - e]), kit.translate(plate([0, ky], yr - e, [-ax, ay], aw, at), [0, 0, armZ]),
        kit.translate(turned(kit, [[ur - ut, 0], [ur, 0], [ur, uh], [ur - ut, uh]], n), [0, cy, bz / 2 - ut]), kit.translate(bar(ur - ut, ut, n), [0, cy, bz / 2 - ut / 2])),
        ...both(kit, kit.translate(bellows, [-ax, 0, rackZ]))].map(ahead)];
    const grey = [...motor, ...both(kit, lying(kit, [[0, drum[0]![1]], ...drum, [0, drum.at(-1)![1]]], n)), ...[kit.translate(lying(kit, [[0, -rl!], [rr!, -rl!], [rr!, rl!], [0, rl!]], n / 2), [-ax, 0, rackZ]), aim(kit, bar(qr!, ql!, n / 2), [-ax, qy!, rackZ], way), ...both(kit, kit.translate(bar(yr - e, y2 * 2, n / 2 + 1), [0, ky, -y2]))].map(ahead)];
    const bright = [...heads, ...both(kit, ...bolted), ...[aim(kit, bar(tr!, tl!, few), [-ax, qy!, rackZ], way), ...both(kit, kit.translate(bar(kr, kh * 2 + at, few), [0, ky, -kh - at]), kit.translate(kit.extrude(kit.circleOutline(kr * 2 - e / 2, 6), e * 2), [0, ky, y2 + yt]),
      rod([0, ky, 0], [0, front, 0], ar, few + 1), rod([0, ky, 0], [0, ky + cl, 0], cr, few + 2), kit.translate(kit.sphere(ball, { segments: few + 3 }), [0, front, 0]), rod([-ax, wl! - e, rackZ], [-ax, ay, rackZ], dr!), kit.translate(bar(aw - e / 2, rr! + e * 2, few + 1), [-ax, ay, armZ + e]))].map(ahead)];
    return [kit.part("frame_dark", ...dark.map((m) => up(m))), kit.part("battery_grey", ...grey.map((m) => up(m))), kit.part("alloy", ...bright.map((m) => up(m)))];
  },

  C_frame: (c) => {
    const { kit } = c, base = c.p("main.wheelbase"), e = c.p("axle.bevel"), n = c.p("axle.faces"), few = c.p("axle.small"), rail = c.arr("frame.rail") as Vec3[], size = c.arr("frame.section") as Vec2, [cw, ch] = c.arr("frame.cross_section") as Vec2, side = rail[4]![1];
    const block = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => kit.translate(kit.box(sx, sy, sz, { bevel: e / 2 }), [x, y, z - sz / 2]), pin = (x: number, z: number, y0: number, y1: number, r: number) => kit.translate(across(kit, bar(r, y1 - y0, few)), [x, y0, z]);
    const cross = (c.arr("frame.cross") as Vec3[]).map(([x, z, y]) => block(x, 0, z, cw, y * 2, ch)), [ao, as, az] = c.arr("frame.arm") as Vec3, [mr, m0, m1] = c.arr("frame.mount") as Vec3;
    const arms = (c.arr("frame.arms") as number[]).map((x) => block(x, (side + ao) / 2, az, as, ao - side, as)), mounts = (c.arr("frame.mounts") as number[]).map((x) => kit.translate(bar(mr, m1 - m0, n / 2), [x, side, m0]));
    // ---- leaf springs, held in a bracket ahead of the axle and by a shackle behind it
    const [ly, lz, le] = c.arr("leaf.at") as Vec3, [lw, lt] = c.arr("leaf.size") as Vec2, half = c.arr("leaf.half") as number[], steps = c.p("leaf.steps"), long = half[0]!, bend = (x: number) => lz + (le - lz) * (x / long) ** 2, [er, ep, et] = c.arr("leaf.eye") as Vec3, [sb, sh] = c.arr("leaf.shackle") as Vec2;
    const leaves = half.map((h, i) => { const m = Math.max(2, Math.round((steps * h) / long / 2) * 2), w = lw / 2 - (i * e) / 4; return kit.loft(Array.from({ length: m + 1 }, (_, j): Vec3[] => { const x = -h + (2 * h * j) / m, z = bend(x) - i * lt; return [[x, ly - w, z - lt], [x, ly + w, z - lt], [x, ly + w, z], [x, ly - w, z]]; })); });
    const eyes = [long, -long].map((x) => pin(x, le - lt / 2, ly - lw / 2, ly + lw / 2, er)), cheeks = (outline: Vec2[]) => [1, -1].map((s) => kit.translate(web(outline, et), [0, ly + s * (lw + et + e / 2) / 2, 0])), over = ly + lw / 2 + et + e, inn = side + size[0] / 2 - e;
    const held = [...cheeks(belt([long, le - lt / 2], er + e, [long, rail[4]![2]], er + e / 2, few)), block(long, (inn + over) / 2, rail[4]![2] + e * 2, er * 3, over - inn, er + e), pin(long, le - lt / 2, inn, over + e, ep), ...cheeks(belt([-long, le - lt / 2], er, [-long - sb, sh], er, few)), pin(-long, le - lt / 2, ly - lw / 2 - et - e * 2, over + e, ep), pin(-long - sb, sh, inn, over + e, ep)];
    // ---- coil springs with their dampers, under a bridge between the two members
    const [tz, tt, tw, tl] = c.arr("frame.tower") as [number, number, number, number], [cy, c0, c1] = c.arr("coil.at") as Vec3, [cr, wr] = c.arr("coil.wire") as Vec2, turns = c.p("coil.turns"), [per, round] = c.arr("coil.faces") as Vec2, [dr, dz, rr] = c.arr("coil.damper") as Vec3, top = rail.at(-1)!;
    const spring = kit.tubePath(Array.from({ length: turns * per + 1 }, (_, i): Vec3 => { const a = (i / per) * TAU; return [base + cr * Math.cos(a), cy + cr * Math.sin(a), c0 + wr + ((c1 - c0 - wr * 2) * i) / turns / per]; }), wr, { segments: round });
    const bridge = [block(base, 0, tz + tt / 2, tw, tl * 2, tt), ...both(kit, block(base, top[1], (tz + top[2]) / 2 + e, tw - e * 2, size[0] - e, tz - top[2] + e))];
    return [
      kit.part("frame_dark", ...both(kit, member(kit, rail, size, e), ...arms, ...mounts, ...leaves, ...eyes, ...held, kit.translate(bar(dr, dz - c0, n / 2), [base, cy, c0])), ...cross, ...bridge),
      kit.part("alloy", ...both(kit, spring, kit.translate(bar(rr, c1 - dz + e, few), [base, cy, dz - e / 2]))),
    ];
  },
};
