// The actuator, about the stem's axis: yoke, horseshoe coupling, cylinder with its cover, piston (drawn with the valve shut), a dump valve on each side, the oil
// tank with its pump behind on the left, the box of the cables behind on the right, the position switches in the window of the yoke, the gas gauge above.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, aim, bends, hex, pipe, ringOf } from "../../../generator/skin.ts";
import { type Field, block, both, cut, join, rod, solidOf, spun } from "../../../generator/field.ts";
import { breather, cabinetDoor, clip, conduit, levelGlass, motorBody, nameplate, sheetBox } from "../../../generator/valve-dress.ts";
import { BIG, HAND, SMALL, X, Y, Z, boltHoles, lathe, nut, studs } from "./lib/shapes.ts";
import { headed, look } from "./valve.ts";

type Four = [number, number, number, number]; type Five = [number, number, number, number, number]; type Six = [number, number, number, number, number, number];
/** Upright through [x, y], from `z` up. */
const at = (c: Ctx, m: Mesh, x: number, y: number, z: number) => c.kit.translate(m, [x, y, z]);
/** One dump valve, on the side of +x; the other is the same turned half round. */
const dump = (turn: number) => (c: Ctx) => {
  const k = c.kit, { small, e, gap } = look(c), [x0, x1, wide, z0, z1] = c.arr("dump.block") as Five, [axis, room, top] = c.arr("dump.room") as Vec3, [port, pz] = c.arr("cylinder.port") as Vec2, bore = c.p("dump.bore") / 2, [pd, p0, p1] = c.arr("dump.plug") as Vec3, [cd, off, c0, c1] = c.arr("dump.coil") as Four, [by, bz, flats, bh] = c.arr("dump.bolts") as Four, [capL, capW, capZ, capR] = c.arr("dump.cap") as Four, [ax, ay, af, ah] = c.arr("dump.bleed") as Four, [pw, ph, pt] = c.arr("dump.plate") as Vec3;
  const f = cut(block([x0, -wide, z0], [x1, wide, z1], e), 0, rod([0, 0, pz], [axis, 0, pz], port / 2), rod([axis, 0, pz], [axis, 0, top], room / 2), rod([axis, 0, 0], [axis, 0, pz], bore));
  const mid = (z0 + z1) / 2, name = nameplate(k, pw, ph, pt, 3), outside = (m: Mesh) => k.translate(k.rotate(m, Z, Math.PI / 2), [x1 + gap, 0, mid]), bolt = (y: number, z: number) => aim(k, hex(k, flats, bh), [x1 + gap, y, z], X), parts = [
    k.part("block_paint", solidOf(k, f, { min: [x0, -wide, z0], max: [x1, wide, z1], ...small })),
    k.part("bright_steel", k.translate(lathe(k, [[0, p0 - pz], [bore, p0 - pz], [pd / 2, pd / 2 - bore, 0], [pd / 2, p1 - pz, e], [0, p1 - pz]], HAND), [axis, 0, pz]), outside(name.body)),
    k.part("coil_paint", ...[-1, 1].map((s) => k.translate(k.cylinder(cd / 2, capZ - c0, { segments: HAND, bevel: e }), [axis + s * off, 0, c0])), at(c, k.roundedBox(capL, capW, c1 - capZ, capR, { bevel: e }), axis, 0, capZ), outside(name.small)),
    k.part("fastener", at(c, hex(k, af, ah), axis + ax, ay, z1 + gap), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => bolt(a * by, mid + b * bz))))];
  return turn ? parts.map((p) => k.mapParts([p], (m) => k.rotate(m, Z, turn))[0]!) : parts;
};

export const components: GroupModule["components"] = {
  C_yoke(c) {
    const k = c.kit, { cell, fine, e, soft, fillet } = look(c), [fd, fi, f0, f1] = c.arr("yoke.foot") as Four, [x0, x1, wide] = c.arr("yoke.legs") as Vec3, [td, ti, t0, t1] = c.arr("yoke.top") as Four;
    const legs = both(block([x0, -wide, f1 - soft], [x1, wide, t0 + soft], soft), 0), solid = join(fillet, rod([0, 0, f0], [0, 0, f1], fd / 2, e), legs, rod([0, 0, t0], [0, 0, t1], td / 2, e));
    const f = cut(solid, 0, rod([0, 0, 0], [0, 0, (f1 + t0) / 2], fi / 2), rod([0, 0, (f1 + t0) / 2], [0, 0, t1 * 2], ti / 2), boltHoles(c.arr("cylinder.bolts"), c.p("cylinder.bolt_count"), t0 + soft, t1 * 2, e));
    // the scale beside the stem: where the finger of the coupling stands with the valve shut, and open
    const [s0, s1, ya, yb, za, zb] = c.arr("yoke.scale") as Six, [long, short, high, low, thick] = c.arr("yoke.marks") as Five, n = c.p("yoke.mark_count"), rim = c.arr("coupling.rim") as Vec3, nought = (rim[1] + rim[2]) / 2, way = c.p("gate.stroke");
    const mark = (i: number) => { const [w, h] = i % n ? [short, low] : [long, high]; return at(c, k.box(w, thick, h), s1 - w / 2, ya - thick / 2, nought + way * i / n - h / 2); };
    // the conduits of the two switches run behind the leg to the box of the cables
    const [, d] = c.arr("conduit.size") as Vec2, [, flats] = c.arr("conduit.nut") as Vec2, [, bend] = c.arr("conduit.bend") as Vec2, [, stand, play] = c.arr("conduit.gland") as Vec3, y = c.p("conduit.switch"), [wide1, t] = c.arr("conduit.clip") as Vec2, box = c.arr("box.size") as Six, [b0, b1, half] = c.arr("switches.body") as Four, [lo, hi] = c.arr("switches.heights") as Vec2, x = (b0 + b1) / 2, top = c.arr("conduit.top")[0]!;
    const runs = [conduit(k, [[x, half + play, lo], [x, y, lo], [box[0] - stand - play, y, lo]], d, bend, flats), conduit(k, [[x, half + play, hi], [x, y, hi], [top, y, hi], [top, y, box[5] + stand + play]], d, bend, flats)];
    // a clip is built about z with its foot towards -x: laid along x, its foot is on the leg behind
    const held = (z: number) => k.translate(k.rotate(k.rotate(clip(k, d / 2, y - wide, wide1, t), Y, Math.PI / 2), X, Math.PI / 2), [(x0 + x1) / 2, y, z]);
    return [k.part("yoke_paint", solidOf(k, f, { min: [-td / 2, -td / 2, f0], max: [td / 2, td / 2, t1], cell: cell * 0.5, fine, crease: 40 })), k.part("dial_white", at(c, k.box(s1 - s0, yb - ya, zb - za), (s0 + s1) / 2, (ya + yb) / 2, za)), k.part("dial_dark", ...Array.from({ length: n + 1 }, (_, i) => mark(i))),
      k.part("pipe_steel", ...runs.map((r) => r.body)), k.part("fastener", ...runs.map((r) => r.small), held(lo), held(hi))];
  },
  C_coupling(c) {
    const k = c.kit, { small, e } = look(c), [d, z0, z1] = c.arr("coupling.body") as Vec3, [rd, r0, r1] = c.arr("coupling.rim") as Vec3, [neck, head, h0, h1] = c.arr("coupling.slot") as Four;
    const slot = (w: number, lo: number, hi: number): Field => join(0, rod([0, 0, lo], [0, 0, hi], w / 2), block([-w / 2, 0, lo], [w / 2, rd, hi])), f = cut(join(e, rod([0, 0, z0], [0, 0, z1], d / 2, e), rod([0, 0, r0], [0, 0, r1], rd / 2, e)), 0, slot(neck, z0 - d, z1 + d), slot(head, h0, h1));
    const [tip, root, y0, y1, half] = c.arr("coupling.pointer") as Five, finger = k.translate(k.rotate(k.extrude([[root, half], [tip, half / 4], [tip, -half / 4], [root, -half]], y1 - y0), X, Math.PI / 2), [0, y1, (r0 + r1) / 2]);
    return k.part("coupling_paint", solidOf(k, f, { min: [-rd / 2, -rd / 2, z0], max: [rd / 2, rd / 2, z1], ...small }), finger);
  },
  C_piston(c) {
    const k = c.kit, { e, gap } = look(c), [d, z0, z1] = c.arr("piston.head") as Vec3, [a, b, g, h, deep] = c.arr("piston.rings") as Five, [rd, low] = c.arr("piston.rod") as Vec2, r = d / 2, groove = (z: number): Vec3[] => [[r, z, 0], [r - deep, z, 0], [r - deep, z + h, 0], [r, z + h, 0]];
    const seal = [a, b, g].map((z) => ringOf(k, r - deep + gap, r, z + gap, z + h - gap, BIG));
    return [k.part("piston_steel", lathe(k, [[0, z0], [r, z0, e], ...[a, b, g].flatMap(groove), [r, z1, e], [0, z1]], BIG)), k.part("graphite", ...seal), k.part("bright_steel", headed(c, rd, low, z0 - gap, c.arr("piston.notch") as Vec3))];
  },
  C_cylinder(c) {
    const k = c.kit, { cell, fine, e, soft, fillet, gap } = look(c), bore = c.p("cylinder.bore") / 2, [od, z0, z1] = c.arr("cylinder.wall") as Vec3, [head, hole] = c.arr("cylinder.head") as Vec2, [fd, ft] = c.arr("cylinder.flange") as Vec2, [x0, x1, wide, p0, p1] = c.arr("cylinder.pad") as Five, [port, pz] = c.arr("cylinder.port") as Vec2, bolts = c.arr("cylinder.bolts"), n = c.p("cylinder.bolt_count"), [r1, r2, rd, rw] = c.arr("cylinder.bands") as Four;
    const solid = join(fillet / 2, ...[r1, r2].map((z) => rod([0, 0, z - rw / 2], [0, 0, z + rw / 2], rd / 2, soft)), rod([0, 0, z0 + ft / 2], [0, 0, z1 - ft / 2], od / 2), rod([0, 0, z0], [0, 0, z0 + ft], fd / 2, e), rod([0, 0, z1 - ft], [0, 0, z1], fd / 2, e)), pads = both(block([x0, -wide, p0], [x1, wide, p1], e), 0);
    const f = cut(join(soft, solid, pads), 0, rod([0, 0, head], [0, 0, z1 * 2], bore), rod([0, 0, 0], [0, 0, head * 2], hole / 2), rod([-x1 * 2, 0, pz], [x1 * 2, 0, pz], port / 2), boltHoles(bolts, n, 0, z0 + ft + e, e), boltHoles(bolts, n, z1 - ft - e, z1 * 2, e));
    return [k.part("cylinder_paint", solidOf(k, f, { min: [-fd / 2, -fd / 2, z0], max: [fd / 2, fd / 2, z1], cell: cell * 0.5, fine, crease: 40 })), k.part("fastener", studs(k, bolts, n, c.arr("yoke.top")[2]! + soft + e, z0 + ft + gap, gap))];
  },
  C_cylinder_cover(c) {
    const k = c.kit, { e, soft, gap } = look(c), [lo, hi] = c.arr("cylinder.cover") as Vec2, [fd, ft] = c.arr("cylinder.flange") as Vec2, bolts = c.arr("cylinder.bolts"), n = c.p("cylinder.bolt_count"), end = c.arr("cylinder.wall")[2]!, [bd, top] = c.arr("cylinder.boss") as Vec2, [pf, ph] = c.arr("cylinder.plug") as Vec2, f = cut(join(soft, rod([0, 0, lo], [0, 0, hi], fd / 2, soft), rod([0, 0, (lo + hi) / 2], [0, 0, top], bd / 2, soft)), 0, boltHoles(bolts, n, 0, hi * 2, e)), { cell, fine } = look(c);
    return [k.part("cylinder_paint", solidOf(k, f, { min: [-fd / 2, -fd / 2, lo], max: [fd / 2, fd / 2, top], cell: cell * 0.5, fine, crease: 40 })), k.part("fastener", studs(k, bolts, n, end - ft + e, hi + gap, gap), at(c, hex(k, pf, ph), 0, 0, top + gap))];
  },
  C_dump_valve_a: dump(Math.PI), C_dump_valve_b: dump(0),

  C_oil_unit(c) {
    const k = c.kit, { e, gap } = look(c), [x0, x1, y0, y1, z0, z1] = c.arr("oil.tank") as Six, wall = c.p("oil.wall"), [md, mx, my, m0, m1] = c.arr("oil.motor") as Five, [ro, ri, po, pi, r] = c.arr("oil.pipes") as Five, [low, high, ya, yp, yb, zp] = c.arr("oil.ways") as Six, axis = c.arr("dump.room")[0]!, under = c.arr("dump.block")[3]! - gap * 3, side = c.arr("dump.block")[2]! + gap * 3, [b0, b1, c0, c1] = c.arr("oil.bracket") as Four, leg = c.arr("yoke.legs")[1]!, on = z1 + gap;
    const run = (path: Vec3[], o: number, i: number) => pipe(k, bends(path, r), o / 2, i / 2, SMALL);
    // the tank: sheet with rounded edges, its lid screwed on, flat bars that stiffen it, the level glass on its front, the breather and the pump's motor on top
    const [corner, over, lid] = c.arr("oil.corner") as Vec3, [sw, st, sx] = c.arr("oil.stays") as Vec3, ns = c.p("oil.stay_count"), [gx, gz, gw, gd, gh] = c.arr("oil.glass") as Five, [ax, ay, ad, ah] = c.arr("oil.breather") as Four, [lf, lh, li] = c.arr("oil.lid_bolts") as Vec3, [n1, n2] = c.arr("oil.lid_bolt_count") as Vec2, mid: Vec2 = [(x0 + x1) / 2, (y0 + y1) / 2], shares = (n: number, a: number, b: number) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
    const stays = shares(ns, x0 + sx, x1 - sx).flatMap((x) => [y0 - st / 2, y1 + st / 2].map((y) => at(c, k.box(sw, st, z1 - lid - z0 - corner, { bevel: st / 4 }), x, y, z0 + corner))), glass = levelGlass(k, gw, gd, gh);
    const bolts = [...shares(n1, x0 - over + li, x1 + over - li).flatMap((x) => [y0 - over + li, y1 + over - li].map((y): Vec2 => [x, y])), ...shares(n2, y0 - over + li, y1 + over - li).slice(1, -1).flatMap((y) => [x0 - over + li, x1 + over - li].map((x): Vec2 => [x, y]))].map(([x, y]) => at(c, hex(k, lf, lh), x, y, on));
    const [head, shield, rib, rt, mf] = c.arr("oil.motor_body") as Five, [nr, nb] = c.arr("oil.motor_count") as Vec2, motor = motorBody(k, { d: md, long: m1 - m0 - head, shield, high: rib, ribs: nr, rib: rt, rods: nb, flats: mf }), [cd, ch] = c.arr("oil.collar") as Vec2, [uf, uh] = c.arr("oil.union") as Vec2;
    // the conduits of the motor and of the dump valve of train A: behind the cylinder to the box of the cables
    const [d] = c.arr("conduit.size") as Vec2, [flats] = c.arr("conduit.nut") as Vec2, [bend] = c.arr("conduit.bend") as Vec2, [, stand, play] = c.arr("conduit.gland") as Vec3, [, tm, ta, , ty] = c.arr("conduit.top") as Five, [za, back, zm, zb, zf] = c.arr("conduit.over") as Five, box = c.arr("box.size")[5]! + stand + play, coil = c.arr("dump.coil")[3]! + play, [side1, side2] = c.arr("conduit.motor") as Vec2, [rx, r0, r1, rw, rh] = c.arr("conduit.rest") as Five;
    const runs = [conduit(k, [[mx + md / 3 + gap, my, m1 - head / 2], [side1, my, m1 - head / 2], [side1, back, m1 - head / 2], [side2, back, zm], [tm, back, zm], [tm, back, zf], [tm, ty, zf], [tm, ty, box]], d, bend, flats), conduit(k, [[-axis, 0, coil], [-axis, 0, za], [-axis, back, za], [-axis, back, zb], [ta, back, zb], [ta, back, zf], [ta, ty, zf], [ta, ty, box]], d, bend, flats)];
    return [k.part("tank_paint", at(c, sheetBox(k, x1 - x0, y1 - y0, z1 - lid / 2 - z0, corner, wall), ...mid, z0), at(c, k.roundedBox(x1 - x0 + over * 2, y1 - y0 + over * 2, lid, corner + over, { bevel: lid / 4 }), ...mid, z1 - lid), ...stays, ...[ya, yp, yb].map((y) => at(c, ringOf(k, ri / 2, cd / 2, 0, ch, HAND, ch / 4), -axis, y, on)), k.translate(k.box(-leg - gap * 2 - x1, c1 - c0, b1 - b0), [(-leg - gap + x1) / 2, (c0 + c1) / 2, b0])),
      k.part("motor_paint", at(c, motor.body, mx, my, m0), at(c, k.roundedBox(md * 2 / 3, md * 2 / 3, head, rib, { bevel: rib / 4 }), mx, my, m1 - head), at(c, glass.body, gx, y0, gz)), k.part("oil", at(c, glass.small, gx, y0, gz)),
      k.part("fastener", at(c, motor.small, mx, my, m0), ...bolts, ...[-axis, axis].map((x) => at(c, nut(k, uf, uh, ro / 2 + gap / 4), x, 0, under - uh)), at(c, breather(k, ad, ah), ax, ay, on), ...runs.map((r) => r.small)),
      k.part("pipe_steel", ...runs.map((r) => r.body), ...[-rx, rx].map((x) => at(c, k.box(rw, r1 - r0, rh), x, (r0 + r1) / 2, zm - d / 2 - rh)), run([[-axis, 0, under], [-axis, 0, low], [-axis, ya, low], [-axis, ya, on]].map((p) => p as Vec3), ro, ri), run([[axis, 0, under], [axis, 0, high], [axis, yb, high], [-axis, yb, high], [-axis, yb, on]], ro, ri), run([[-axis, yp, on], [-axis, yp, zp], [-axis, side, zp]], po, pi))];
  },
  C_terminal_box(c) {
    const k = c.kit, { gap } = look(c), [x0, x1, y0, y1, z0, z1] = c.arr("box.size") as Six, [in0, thick] = c.arr("box.door") as Vec2, corner = c.p("box.corner"), [hinge, lock] = c.arr("box.lock") as Vec2, [hinges, locks] = c.arr("box.lock_count") as Vec2, mx = (x0 + x1) / 2, my = (y0 + y1) / 2, leg = c.arr("yoke.legs")[1]! + gap * 2;
    const door = cabinetDoor(k, { wide: x1 - x0 - in0 * 2, high: z1 - z0 - in0 * 2, thick, corner: corner / 2, hinges, hinge, locks, lock }), [pw, ph, pt] = c.arr("box.plate") as Vec3, name = nameplate(k, pw, ph, pt, 2), front = y0 - gap - thick, [a0, a1, high, ya, yb] = c.arr("box.arms") as Five;
    // the conduit of train B stands on the box, goes over to the coil and is held at the flange of the cylinder; the cables to the control room leave downwards
    const [d] = c.arr("conduit.size") as Vec2, [flats] = c.arr("conduit.nut") as Vec2, [bend] = c.arr("conduit.bend") as Vec2, [gd, stand, play] = c.arr("conduit.gland") as Vec3, tops = c.arr("conduit.top"), xb = tops[3]!, ty = tops[4]!, over = c.arr("conduit.over")[0]!, axis = c.arr("dump.room")[0]!, [sz, sw, st, sx, sy] = c.arr("conduit.stay") as Five, [cd, long, step] = c.arr("conduit.stub") as Vec3, n = c.p("conduit.stub_count");
    const run = conduit(k, [[xb, ty, z1 + stand], [xb, ty, over], [axis, 0, over], [axis, 0, c.arr("dump.coil")[3]! + play]], d, bend, flats), collar = k.cylinder(gd / 2, stand, { segments: SMALL, bevel: gd / 8 }), stay = at(c, k.rotate(k.box(Math.hypot(xb - sx, ty - sy), st, sw), Z, Math.atan2(ty - sy, xb - sx)), (xb + sx) / 2, (ty + sy) / 2, sz);
    const down = Array.from({ length: n }, (_, i) => mx + (i - (n - 1) / 2) * step);
    return [k.part("box_paint", at(c, sheetBox(k, x1 - x0, y1 - y0, z1 - z0, corner, c.p("oil.wall")), mx, my, z0), at(c, door.body, mx, y0 - gap, z0 + in0)), k.part("yoke_paint", ...[a0, a1].map((z) => at(c, k.box(x0 + gap * 2 - leg, yb - ya, high), (x0 + gap * 2 + leg) / 2, (ya + yb) / 2, z)), stay),
      k.part("pipe_steel", run.body), k.part("dial_white", at(c, name.body, mx, front, (z0 + z1) / 2)), k.part("dial_dark", at(c, name.small, mx, front, (z0 + z1) / 2), ...down.map((x) => at(c, k.cylinder(cd / 2, long, { segments: SMALL, bevel: cd / 8 }), x, my, z0 - stand - long + gap))),
      k.part("fastener", at(c, door.small, mx, y0 - gap, z0 + in0), run.small, at(c, ringOf(k, d / 2, d / 2 + st / 3, 0, sw, SMALL), xb, ty, sz), ...tops.slice(0, 4).map((x: number) => at(c, collar, x, ty, z1)), ...down.map((x) => at(c, collar, x, my, z0 - stand)), aim(k, collar, [x0 - stand, c.p("conduit.switch"), c.arr("switches.heights")[0]!], X))];
  },
  C_position_switches(c) {
    const k = c.kit, { e } = look(c), [x0, x1, wide, high] = c.arr("switches.body") as Four, zs = c.arr("switches.heights") as Vec2, [tip, thick] = c.arr("switches.arm") as Vec2, [hd, hl, corner, flats] = c.arr("switches.head") as Four, mid = (x0 + x1) / 2;
    const screws = (z: number) => [-1, 1].flatMap((a) => [-1, 1].map((b) => aim(k, hex(k, flats, flats / 3), [mid + a * ((x1 - x0) / 2 - flats), -wide, z + b * (high - flats)], [0, -1, 0])));
    return [k.part("switch_paint", ...zs.flatMap((z) => [at(c, k.roundedBox(x1 - x0, wide * 2, high * 2, corner, { bevel: e / 2 }), mid, 0, z - high), aim(k, k.cylinder(hd / 2, hl, { segments: SMALL, bevel: e / 2 }), [x0 - hl, 0, z], X)])), k.part("bright_steel", ...zs.flatMap((z) => [aim(k, k.cylinder(thick / 2, x0 - tip, { segments: SMALL, bevel: thick / 4 }), [tip, 0, z], X), ...screws(z)]))];
  },
  C_gas_gauge(c) {
    const k = c.kit, { e, gap } = look(c), [x, z, d, y0, y1] = c.arr("gauge.dial") as Five, [a0, a1, at0] = c.arr("gauge.arc") as Vec3, [pd, py, px] = c.arr("gauge.pipe") as Vec3, [vd, vh] = c.arr("gauge.valve") as Vec2, zero = c.p("dial.zero"), turn = c.p("dial.turn"), low = c.p("gauge.low"), high = c.p("gauge.high"), n = HAND, [nd, out, cap, ch] = c.arr("gauge.nipple") as Four, [kd, kh] = c.arr("gauge.knob") as Vec2, [bw, bt] = c.arr("gauge.bezel") as Vec2, [t0, t1, tw] = c.arr("gauge.ticks") as Vec3, nt = c.p("gauge.tick_count"), mid = (y0 + y1) / 2, foot = z - d / 2 - vh + e;
    // angles are counted from the right, and the pointer goes round with the clock
    const face = (o: Vec2[], t: number, y: number) => k.translate(k.rotate(k.extrude(o, t), X, Math.PI / 2), [x, y, z]), ring = (from: number, to: number) => { const a = zero - turn * from, b = zero - turn * to, m = Math.max(2, Math.ceil(n * (a - b) / TAU)), arc = (r: number) => Array.from({ length: m + 1 }, (_, i): Vec2 => [r * Math.cos(b + (a - b) * i / m), r * Math.sin(b + (a - b) * i / m)]); return face([...arc(a1), ...arc(a0).reverse()], at0, y0 - gap); };
    return [k.part("brass", aim(k, k.cylinder(d / 2, y1 - y0, { segments: BIG, bevel: e }), [x, y0, z], Y), aim(k, k.cylinder(pd / 2, x - d / 2 - px + e * 2, { segments: SMALL }), [px, py, z], X), at(c, k.cylinder(vd / 2, vh, { segments: SMALL, bevel: e }), x, mid, foot), aim(k, k.cylinder(nd / 2, vd / 2 + out - ch, { segments: SMALL }), [x, mid, foot + vh / 2], [0, -1, 0]), aim(k, hex(k, cap, ch), [x, mid - vd / 2 - out + ch, foot + vh / 2], [0, -1, 0]), at(c, k.cylinder(kd / 2, kh, { segments: HAND, bevel: e / 2 }), x, mid, foot - kh), aim(k, ringOf(k, d / 2 - bw, d / 2, 0, bt, BIG, e / 2), [x, y0 - bt, z], Y)),
      k.part("dial_white", aim(k, k.cylinder(a1 + e, at0 / 2, { segments: BIG }), [x, y0 - gap / 2 - at0 / 2, z], Y)), k.part("limit_red", ring(0, low)), k.part("good_green", ring(low, high)), k.part("dial_dark", ring(high, 1), ...Array.from({ length: nt + 1 }, (_, i) => { const a = zero - turn * i / nt, at = (r: number, s: number): Vec2 => [r * Math.cos(a) - s * tw / 2 * Math.sin(a), r * Math.sin(a) + s * tw / 2 * Math.cos(a)]; return face([at(t0, -1), at(t1, -1), at(t1, 1), at(t0, 1)], at0, y0 - gap); }))];
  },
};
