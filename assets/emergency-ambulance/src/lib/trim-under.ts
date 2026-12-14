// Under the floor and in front of the cab: wheel houses, bulkhead, floor pan and frame, axles, springs, drive train, tank, exhaust.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../../generator/kit.ts";
import { bends, lattice, web } from "../../../../generator/lattice.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { frame } from "../../../../generator/panels.ts";
import { aim, rounded, type Corner } from "../../../../generator/skin.ts";
import type { BodySkin } from "./body-skin.ts";
import { block, both, of, soft, steps } from "./trim-fit.ts";

type V = [number, number];
/** The left wheel house: sheet bent round the wheel from the body's side in to `inner`, closed there by a wall; `gap` is its room to the body's inside. Its line is x and z, from the rear foot over the top. */
function wheelHouse(c: Ctx, skin: BodySkin, line: Vec2[], inner: number, gap: (x: number) => number): Mesh {
  const k = c.kit, { n } = of(c, "under"), t = n("sheet"), sheet = c.p("body.sheet"), last = line.length - 1;
  const inside = line.map((p, i): Vec2 => { const a = line[Math.max(0, i - 1)]!, b = line[Math.min(last, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] + (t * (b[1] - a[1])) / l, p[1] - (t * (b[0] - a[0])) / l]; });
  const band = lattice(last, 1, (i, j, s) => { const [x, z] = (s ? line : inside)[i]!; return [x, j ? skin.half(x, z) - sheet - gap(x) : inner, z]; });
  return k.merge(band, k.translate(web(line.slice().reverse(), t), [0, inner + t / 2, 0]));
}

export function underside(c: Ctx, skin: BodySkin): Part[] {
  const k = c.kit, { n, a, l } = of(c, "under"), axle = skin.axle, sheet = n("sheet"), gap = c.p("body.sheet") + n("gap"), b = n("bevel"), step = n("turn_step"), dark: Mesh[] = [], bright: Mesh[] = [];
  const [hx, hy, hz] = c.arr("layout.wheel_housing") as [number, number, number], [foot, round] = a("house") as V, [[fr, fz]] = c.arr("body.arch") as [V, V], [fGrow, fy, fFoot] = a("front_house") as [number, number, number], tube = (p: Vec3[], r: number, r0 = n("bend"), seg = n("tube_faces")) => k.tubePath(bends(p, r0, n("bend_steps")), r, { segments: seg });
  // wheel houses
  const rearLine = rounded([[-hx, foot], [-hx, hz, round], [hx, hz, round], [hx, foot]] as Corner[], false, 0, step), R = fr + fGrow, from = Math.asin((fFoot - fz) / R), frontLine = steps(Math.PI - from, from, n("house_steps")).map((q): Vec2 => [axle + R * Math.cos(q), fz + R * Math.sin(q)]);
  dark.push(both(k, wheelHouse(c, skin, rearLine, hy, () => n("gap")), wheelHouse(c, skin, frontLine, fy, (x) => n(x < a("bulkhead")[0]! ? "frame_gap" : "gap"))));
  // the pan: along the sides it meets the body, at the wheels the houses, behind the frame of the rear doors
  const [x0, x1, top, thick] = a("pan") as [number, number, number, number], side = (x: number) => skin.half(x, top) - c.p("body.sheet") - n("frame_gap"), xa = axle + R * Math.cos(Math.PI - from);
  const corner = skin.rear + c.p("body.rear_corner") + b, edge: Vec2[] = [[x0, (c.arr("body.rear_clear") as number[])[0]! - b], ...steps(corner, -hx, 2).map((x): Vec2 => [x, side(x)]), [-hx, hy], [hx, hy], ...steps(hx, xa, n("pan_steps")).map((x): Vec2 => [x, side(x)]), [xa, fy], [x1, fy]];
  dark.push(k.translate(k.extrude([...edge, ...edge.map(([x, y]): Vec2 => [x, -y]).reverse()], thick), [0, 0, top - thick]));
  // frame
  const [ry, rw, rz0, rz1] = a("rails") as [number, number, number, number], [r0, r1] = a("rails_from_to") as V, [cw, cz0] = a("cross") as V;
  dark.push(both(k, block(k, [r0, r1], [ry - rw / 2, ry + rw / 2], [rz0, rz1])), ...a("cross_at").map((x) => block(k, [x - cw / 2, x + cw / 2], [-ry, ry], [cz0, rz1 - b])), ...a("outriggers").map((x) => both(k, block(k, [x - cw / 2, x + cw / 2], [ry, side(x) - b], [cz0, rz1 - b]))));
  // the bulkhead, between the wheel houses and over them out to the body's inside
  const [bx, bt, bz0, bz1] = a("bulkhead") as [number, number, number, number], over = fz + Math.sqrt(R * R - (bx - axle) ** 2), wall: Vec2[] = [[fy, bz0], [fy, over], ...steps(over, bz1, n("bulkhead_steps")).map((z): Vec2 => [skin.half(bx, z) - gap, z])];
  dark.push(k.place(k.extrude([...wall, ...wall.map(([y, z]): Vec2 => [-y, z]).reverse()], bt), [bx, 0, 0], [Math.PI / 2, 0, Math.PI / 2]));
  // rear axle, springs and dampers
  const [hub, ar, ball, ballZ, reach] = a("rear_axle") as [number, number, number, number, number], [sy, sw, st, high, rise] = a("spring") as [number, number, number, number, number];
  dark.push(k.place(k.cylinder(ar, 2 * reach, { segments: n("tube_faces") }), [0, reach, hub], [Math.PI / 2, 0, 0]), k.translate(k.sphere(ball, { segments: n("ball_faces") }), [0, 0, ballZ]));
  const leaf = (half: number, down: number) => lattice(n("leaf_steps"), 1, (i, j, s): Vec3 => { const x = -half + (2 * half * i) / n("leaf_steps"); return [x, sy - sw / 2 + sw * j, high - down + rise * (x / a("leaves")[0]!) ** 2 + (s ? st : 0)]; });
  const ends = high + rise, [sh, hang] = a("shackle") as V;
  dark.push(both(k, ...a("leaves").map((half, i) => leaf(half, i * st)), ...[-1, 1].map((q) => block(k, [q * a("leaves")[0]! - sh, q * a("leaves")[0]! + sh], [sy - sw / 2 - hang, sy + sw / 2 + hang], [ends - hang, rz0 + b])), block(k, [-sw, sw], [sy - sw / 2 - hang, sy + sw / 2 + hang], [hub - ar, high])));
  const [d0, d1, dr] = l("damper") as [Vec3, Vec3, V]; bright.push(both(k, aim(k, k.cylinder(dr[0], dr[1], { segments: n("tube_faces") }), d0, [d1[0] - d0[0], d1[1] - d0[1], d1[2] - d0[2]])));
  // front: subframe, lower arms, struts, drive shafts
  const [fx, f0, f1, fh, fw] = a("subframe") as [number, number, number, number, number], [strutR, strut0, strut1, strutY] = a("strut") as [number, number, number, number], [shaft, shaftY] = a("drive_shaft") as V;
  dark.push(block(k, [fx - fw, fx + fw], [-fh, fh], [f0, f1]), both(k, k.prism(...([1, 0] as const).map((q) => (l("arm") as [V, V, V, V]).map(([x, y]): Vec3 => [axle + x, y, f0 + b + q * (f1 - f0 - b)])) as [Vec3[], Vec3[]], {}), k.translate(k.cylinder(strutR, strut1 - strut0, { segments: n("tube_faces") }), [axle, strutY, strut0]), k.place(k.cylinder(shaft, shaftY, { segments: n("tube_faces") }), [axle, shaftY, hub], [Math.PI / 2, 0, 0])));
  // engine, gearbox, radiator: plain blocks, so that the nose is not hollow when it is cut open
  for (const [ex0, ex1, ew, ez0, ez1] of l("engine") as [number, number, number, number, number][]) bright.push(block(k, [ex0, ex1], [-ew, ew], [ez0, ez1]));
  const [gx0, gx1] = a("gearbox_at") as V, gear = l("gearbox") as [number, number, number][]; dark.push(k.loft(gear.map(([t, w, h]) => k.ring(soft([[-w, -h, w / 2], [w, -h, w / 2], [w, h, w / 2], [-w, h, w / 2]], step), [gx0 + (gx1 - gx0) * t, 0, a("gearbox_at")[2]!], { rpy: [Math.PI / 2, 0, Math.PI / 2] }))));
  const [rx, rt, rHalf, rBottom, rTop, rim] = a("radiator") as [number, number, number, number, number, number], rad = (by: number) => [[-rHalf + by, rBottom + by], [rHalf - by, rBottom + by], [rHalf - by, rTop - by], [-rHalf + by, rTop - by]] as Vec2[];
  dark.push(frame(rad(0), rad(rim), (y, z, d) => [rx + d, y, z], -rt, rt)); bright.push(block(k, [rx - rt / 2, rx + rt / 2], [-rHalf + rim, rHalf - rim], [rBottom + rim, rTop - rim]));
  dark.push(tube(l("propeller_shaft") as Vec3[], n("propeller_radius"), b));
  // tank and exhaust
  const [tx0, tx1, ty0, ty1, tz0, tz1, tr] = a("tank") as [number, number, number, number, number, number, number];
  dark.push(k.place(k.roundedBox(tx1 - tx0, ty1 - ty0, tz1 - tz0, tr, { bevel: tr / 2, segments: n("tank_steps") }), [(tx0 + tx1) / 2, (ty0 + ty1) / 2, tz0]), ...a("straps").map((x) => block(k, [x - cw / 4, x + cw / 4], [ty0 - hang, ty1 + hang], [tz0 - hang, rz1 - b])));
  const [mx0, mx1, my, mz, mw, mh] = a("silencer") as [number, number, number, number, number, number];
  bright.push(tube(l("exhaust") as Vec3[], n("exhaust_radius")), k.place(k.extrude(k.ellipseOutline(mw, mh, n("silencer_faces")), mx1 - mx0), [mx0, my, mz], [Math.PI / 2, 0, Math.PI / 2]));
  // mud flaps hang from the foot of each wheel house, behind the wheel
  const [fs, fl, ft, fi] = a("flap") as [number, number, number, number], flap = (x: number, z: number, y: number) => block(k, [x - ft, x], [y, y + fs], [fl, z + fi]);
  const rubber = both(k, flap(-hx + sheet, foot, a("flap_at")[0]!), flap(xa + sheet, fFoot, a("flap_at")[1]!));
  return [k.part("tyre", ...dark, rubber), k.part("alloy", ...bright)];
}
