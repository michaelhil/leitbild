// The actuator, about the stem's axis: yoke, horseshoe coupling, cylinder with its cover, piston (drawn with the valve shut), a dump valve on each side, the oil
// tank with its pump behind on the left, the box of the cables behind on the right, the position switches in the window of the yoke, the gas gauge above.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, aim, bends, hex, pipe, ringOf } from "../../../generator/skin.ts";
import { type Field, block, both, cut, join, rod, solidOf, spun } from "../../../generator/field.ts";
import { BIG, HAND, SMALL, X, Y, Z, boltHoles, hollowBox, lathe, studs } from "./lib/shapes.ts";
import { headed, look } from "./valve.ts";

type Four = [number, number, number, number]; type Five = [number, number, number, number, number]; type Six = [number, number, number, number, number, number];
/** One dump valve, on the side of +x; the other is the same turned half round. */
const dump = (turn: number) => (c: Ctx) => {
  const k = c.kit, { small, e, gap } = look(c), [x0, x1, wide, z0, z1] = c.arr("dump.block") as Five, [axis, room, top] = c.arr("dump.room") as Vec3, [port, pz] = c.arr("cylinder.port") as Vec2, bore = c.p("dump.bore") / 2, [pd, p0, p1] = c.arr("dump.plug") as Vec3, [cd, off, c0, c1] = c.arr("dump.coil") as Four, [by, bz, flats, bh] = c.arr("dump.bolts") as Four;
  const f = cut(block([x0, -wide, z0], [x1, wide, z1], e), 0, rod([0, 0, pz], [axis, 0, pz], port / 2), rod([axis, 0, pz], [axis, 0, top], room / 2), rod([axis, 0, 0], [axis, 0, pz], bore));
  const mid = (z0 + z1) / 2, bolt = (y: number, z: number) => aim(k, hex(k, flats, bh), [x1 + gap, y, z], X), parts = [
    k.part("block_paint", solidOf(k, f, { min: [x0, -wide, z0], max: [x1, wide, z1], ...small })),
    k.part("bright_steel", k.translate(lathe(k, [[0, p0 - pz], [bore, p0 - pz], [pd / 2, pd / 2 - bore, 0], [pd / 2, p1 - pz, e], [0, p1 - pz]], HAND), [axis, 0, pz])),
    k.part("coil_paint", ...[-1, 1].map((s) => k.translate(k.cylinder(cd / 2, c1 - c0, { segments: HAND, bevel: e }), [axis + s * off, 0, c0]))),
    k.part("fastener", ...[-1, 1].flatMap((a) => [-1, 1].map((b) => bolt(a * by, mid + b * bz))))];
  return turn ? parts.map((p) => k.mapParts([p], (m) => k.rotate(m, Z, turn))[0]!) : parts;
};

export const components: GroupModule["components"] = {
  C_yoke(c) {
    const k = c.kit, { cell, fine, e, soft, fillet } = look(c), [fd, fi, f0, f1] = c.arr("yoke.foot") as Four, [x0, x1, wide] = c.arr("yoke.legs") as Vec3, [td, ti, t0, t1] = c.arr("yoke.top") as Four;
    const legs = both(block([x0, -wide, (f0 + f1) / 2], [x1, wide, (t0 + t1) / 2], soft), 0), solid = join(fillet, rod([0, 0, f0], [0, 0, f1], fd / 2, e), legs, rod([0, 0, t0], [0, 0, t1], td / 2, e));
    const f = cut(solid, 0, rod([0, 0, 0], [0, 0, (f1 + t0) / 2], fi / 2), rod([0, 0, (f1 + t0) / 2], [0, 0, t1 * 2], ti / 2), boltHoles(c.arr("cylinder.bolts"), c.p("cylinder.bolt_count"), t0 - fillet, t1 * 2, e));
    return k.part("yoke_paint", solidOf(k, f, { min: [-td / 2, -td / 2, f0], max: [td / 2, td / 2, t1], cell, fine, crease: 40 }));
  },
  C_coupling(c) {
    const k = c.kit, { small, e } = look(c), [d, z0, z1] = c.arr("coupling.body") as Vec3, [rd, r0, r1] = c.arr("coupling.rim") as Vec3, [neck, head, h0, h1] = c.arr("coupling.slot") as Four;
    const slot = (w: number, lo: number, hi: number): Field => join(0, rod([0, 0, lo], [0, 0, hi], w / 2), block([-w / 2, 0, lo], [w / 2, rd, hi])), f = cut(join(e, rod([0, 0, z0], [0, 0, z1], d / 2, e), rod([0, 0, r0], [0, 0, r1], rd / 2, e)), 0, slot(neck, z0 - d, z1 + d), slot(head, h0, h1));
    return k.part("coupling_paint", solidOf(k, f, { min: [-rd / 2, -rd / 2, z0], max: [rd / 2, rd / 2, z1], ...small }));
  },
  C_piston(c) {
    const k = c.kit, { e, gap } = look(c), [d, z0, z1] = c.arr("piston.head") as Vec3, [a, b, g, h, deep] = c.arr("piston.rings") as Five, [rd, low] = c.arr("piston.rod") as Vec2, r = d / 2, groove = (z: number): Vec3[] => [[r, z, 0], [r - deep, z, 0], [r - deep, z + h, 0], [r, z + h, 0]];
    const seal = [a, b, g].map((z) => ringOf(k, r - deep + gap, r, z + gap, z + h - gap, BIG));
    return [k.part("piston_steel", lathe(k, [[0, z0], [r, z0, e], ...[a, b, g].flatMap(groove), [r, z1, e], [0, z1]], BIG)), k.part("graphite", ...seal), k.part("bright_steel", headed(c, rd, low, z0 - gap, c.arr("piston.notch") as Vec3))];
  },
  C_cylinder(c) {
    const k = c.kit, { cell, fine, e, soft, fillet, gap } = look(c), bore = c.p("cylinder.bore") / 2, [od, z0, z1] = c.arr("cylinder.wall") as Vec3, [head, hole] = c.arr("cylinder.head") as Vec2, [fd, ft] = c.arr("cylinder.flange") as Vec2, [x0, x1, wide, p0, p1] = c.arr("cylinder.pad") as Five, [port, pz] = c.arr("cylinder.port") as Vec2, bolts = c.arr("cylinder.bolts"), n = c.p("cylinder.bolt_count");
    const solid = join(fillet / 2, rod([0, 0, z0 + ft / 2], [0, 0, z1 - ft / 2], od / 2), rod([0, 0, z0], [0, 0, z0 + ft], fd / 2, e), rod([0, 0, z1 - ft], [0, 0, z1], fd / 2, e)), pads = both(block([x0, -wide, p0], [x1, wide, p1], e), 0);
    const f = cut(join(soft, solid, pads), 0, rod([0, 0, head], [0, 0, z1 * 2], bore), rod([0, 0, 0], [0, 0, head * 2], hole / 2), rod([-x1 * 2, 0, pz], [x1 * 2, 0, pz], port / 2), boltHoles(bolts, n, 0, z0 + ft + e, e), boltHoles(bolts, n, z1 - ft - e, z1 * 2, e));
    return [k.part("cylinder_paint", solidOf(k, f, { min: [-fd / 2, -fd / 2, z0], max: [fd / 2, fd / 2, z1], cell: cell * 0.5, fine, crease: 40 })), k.part("fastener", studs(k, bolts, n, c.arr("yoke.top")[2]! + e, z0 + ft + gap, gap))];
  },
  C_cylinder_cover(c) {
    const k = c.kit, { e, soft, gap } = look(c), [lo, hi] = c.arr("cylinder.cover") as Vec2, [fd, ft] = c.arr("cylinder.flange") as Vec2, bolts = c.arr("cylinder.bolts"), n = c.p("cylinder.bolt_count"), end = c.arr("cylinder.wall")[2]!, f = cut(rod([0, 0, lo], [0, 0, hi], fd / 2, soft), 0, boltHoles(bolts, n, 0, hi * 2, e)), { cell, fine } = look(c);
    return [k.part("cylinder_paint", solidOf(k, f, { min: [-fd / 2, -fd / 2, lo], max: [fd / 2, fd / 2, hi], cell: cell * 0.5, fine, crease: 40 })), k.part("fastener", studs(k, bolts, n, end - ft + e, hi + gap, gap))];
  },
  C_dump_valve_a: dump(Math.PI), C_dump_valve_b: dump(0),

  C_oil_unit(c) {
    const k = c.kit, { e, gap } = look(c), [x0, x1, y0, y1, z0, z1] = c.arr("oil.tank") as Six, wall = c.p("oil.wall"), [md, mx, my, m0, m1] = c.arr("oil.motor") as Five, [ro, ri, po, pi, r] = c.arr("oil.pipes") as Five, [low, high, ya, yp, yb, zp] = c.arr("oil.ways") as Six, axis = c.arr("dump.room")[0]!, under = c.arr("dump.block")[3]! - gap * 3, side = c.arr("dump.block")[2]! + gap * 3, [b0, b1, c0, c1] = c.arr("oil.bracket") as Four, leg = c.arr("yoke.legs")[1]!, on = z1 + gap;
    const run = (path: Vec3[], o: number, i: number) => pipe(k, bends(path, r), o / 2, i / 2, SMALL);
    return [k.part("tank_paint", hollowBox(k, [x0, y0, z0], [x1, y1, z1], wall), k.translate(k.box(-leg - gap * 2 - x1, c1 - c0, b1 - b0), [(-leg - gap + x1) / 2, (c0 + c1) / 2, b0])),
      k.part("motor_paint", k.translate(k.cylinder(md / 2, m1 - m0, { segments: HAND, bevel: e * 2 }), [mx, my, m0])),
      k.part("pipe_steel", run([[-axis, 0, under], [-axis, 0, low], [-axis, ya, low], [-axis, ya, on]].map((p) => p as Vec3), ro, ri), run([[axis, 0, under], [axis, 0, high], [axis, yb, high], [-axis, yb, high], [-axis, yb, on]], ro, ri), run([[-axis, yp, on], [-axis, yp, zp], [-axis, side, zp]], po, pi))];
  },
  C_terminal_box(c) {
    const k = c.kit, { gap } = look(c), [x0, x1, y0, y1, z0, z1] = c.arr("box.size") as Six, [in0, thick] = c.arr("box.door") as Vec2;
    return [k.part("box_paint", hollowBox(k, [x0, y0, z0], [x1, y1, z1], c.p("oil.wall")), k.translate(k.box(x1 - x0 - in0 * 2, thick, z1 - z0 - in0 * 2), [(x0 + x1) / 2, y0 - gap - thick / 2, z0 + in0])), k.part("yoke_paint", k.translate(k.box(x0 - c.arr("yoke.legs")[1]! - gap * 2, (y1 - y0) / 3, (z1 - z0) / 3), [(x0 + c.arr("yoke.legs")[1]!) / 2, (y0 + y1) / 2, z0 + (z1 - z0) / 3]))];
  },
  C_position_switches(c) {
    const k = c.kit, { e } = look(c), [x0, x1, wide, high] = c.arr("switches.body") as Four, zs = c.arr("switches.heights") as Vec2, [tip, thick] = c.arr("switches.arm") as Vec2;
    return zs.flatMap((z) => [k.part("switch_paint", k.translate(k.box(x1 - x0, wide * 2, high * 2, { bevel: e }), [(x0 + x1) / 2, 0, z - high])), k.part("bright_steel", aim(k, k.cylinder(thick / 2, x0 - tip, { segments: SMALL }), [tip, 0, z], X))]);
  },
  C_gas_gauge(c) {
    const k = c.kit, { e, gap } = look(c), [x, z, d, y0, y1] = c.arr("gauge.dial") as Five, [a0, a1, at] = c.arr("gauge.arc") as Vec3, [pd, py, px] = c.arr("gauge.pipe") as Vec3, [vd, vh] = c.arr("gauge.valve") as Vec2, zero = c.p("dial.zero"), turn = c.p("dial.turn"), low = c.p("gauge.low"), high = c.p("gauge.high"), n = HAND;
    // angles are counted from the right, and the pointer goes round with the clock
    const face = (o: Vec2[], t: number, y: number) => k.translate(k.rotate(k.extrude(o, t), X, Math.PI / 2), [x, y, z]), ring = (from: number, to: number) => { const a = zero - turn * from, b = zero - turn * to, m = Math.max(2, Math.ceil(n * (a - b) / TAU)), arc = (r: number) => Array.from({ length: m + 1 }, (_, i): Vec2 => [r * Math.cos(b + (a - b) * i / m), r * Math.sin(b + (a - b) * i / m)]); return face([...arc(a1), ...arc(a0).reverse()], at, y0 - gap); };
    return [k.part("brass", aim(k, k.cylinder(d / 2, y1 - y0, { segments: BIG, bevel: e }), [x, y0, z], Y), aim(k, k.cylinder(pd / 2, x - d / 2 - px + e * 2, { segments: SMALL }), [px, py, z], X), k.translate(k.cylinder(vd / 2, vh, { segments: SMALL, bevel: e }), [x, (y0 + y1) / 2, z - d / 2 - vh + e])),
      k.part("dial_white", aim(k, k.cylinder(a1 + e, at / 2, { segments: BIG }), [x, y0 - gap / 2 - at / 2, z], Y)), k.part("limit_red", ring(0, low)), k.part("good_green", ring(low, high)), k.part("dial_dark", ring(high, 1))];
  },
};
