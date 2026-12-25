// The drive, about the same axis, drawn with the valve shut: yoke with the housing of the spring, spring, rod, the clamp that joins the stems, diaphragm between the two
// halves of its casing, positioner and air line. What bends or is pressed is drawn in pieces that go up with the stem by shares of its travel.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { type Corner, Skin, TAU, aim, hex, polar, ringOf } from "../../../generator/skin.ts";
import { block, both, cut, join, rod, solidOf } from "../../../generator/field.ts";
import { roundPlate } from "../../../generator/valve-dress.ts";
import { BIG, HAND, SMALL, circled, flanged, lathe, nut } from "./lib/shapes.ts";

type Four = [number, number, number, number]; type Five = [number, number, number, number, number]; type Six = [number, number, number, number, number, number];
const look = (c: Ctx) => { const [cell, fine] = c.arr("yoke.cell") as Vec2, [e, soft, fillet] = c.arr("valve.edge") as Vec3; return { cell, fine, e, soft, fillet, gap: c.p("valve.gap") }; };

/** One piece of the spring, from the plate to the roof of the housing. Its end turns do not work: they rise by half a wire and are ground flat, so that they lie on. */
const piece = (i: number) => (c: Ctx) => {
  const [wire, mid, z0, z1] = c.arr("spring.wire") as Four, turns = c.p("spring.turns"), cuts = c.arr("spring.cuts"), r = wire / 2, dead = (turns - c.p("spring.working")) / 2, a = i ? cuts[i - 1]! : 0, b = cuts[i] ?? turns, s = new Skin(), n = SMALL, rows = Math.round((b - a) * HAND);
  const z = (u: number) => u < dead ? z0 + r * u / dead : u > turns - dead ? z1 - r * (turns - u) / dead : z0 + r + (z1 - z0 - wire) * (u - dead) / (turns - dead * 2), ground = (h: number) => Math.min(z1, Math.max(z0, h)), turn = (u: number) => u * TAU + TAU / 8;                // its ends lie beside the cut, not in it
  const rings = Array.from({ length: rows + 1 }, (_, j) => { const u = a + (b - a) * j / rows; return s.loop(Array.from({ length: n }, (_, q) => polar(mid + r * Math.cos(q / n * TAU), turn(u), ground(z(u) + r * Math.sin(q / n * TAU))))); });
  for (let j = 0; j < rows; j++) s.strip(rings[j]!, rings[j + 1]!);
  const end = (L: number[], u: number) => s.fan(L, polar(mid, turn(u), Math.min(z1 - r / 2, Math.max(z0 + r / 2, z(u))))); end(rings[0]!, a); end([...rings[rows]!].reverse(), b);
  return c.kit.part("spring_steel", s.solid(c.kit, 50));
};
/** A ring of the diaphragm's sheet, `i` from the middle (0) outwards to the rim: it hangs as much lower than the rim as it will rise above it. */
const sheet = (i: number) => (c: Ctx) => {
  const k = c.kit, { gap } = look(c), t = c.p("diaphragm.sheet"), n = c.p("diaphragm.rings"), [ri, rm] = c.arr("diaphragm.middle") as Vec2, inner = c.arr("casing.wall")[0]!, step = (inner - rm) / n, z = c.arr("casing.heights")[2]! - c.p("plug.travel") / 2 * (1 - i / (n + 1)), from = i ? rm + (i - 1) * step : ri, to = i > n ? c.arr("casing.flange")[0]! : rm + i * step;
  const ring: Corner[] = [[from + (i ? gap / 2 : 0), z - t / 2], [to - (i > n ? 0 : gap / 2), z - t / 2], [to - (i > n ? 0 : gap / 2), z + t / 2], [from + (i ? gap / 2 : 0), z + t / 2]];
  return k.part("rubber", i > n ? flanged(k, ring, c.arr("casing.bolts"), c.p("casing.bolt_count"), gap * 2) : lathe(k, ring, BIG));
};

export const components: GroupModule["components"] = {
  C_yoke(c) {
    const k = c.kit, { cell, fine, e, soft, fillet, gap } = look(c), [f0, f1, fz, ft] = c.arr("yoke.foot") as Four, [x0, x1, w] = c.arr("yoke.arms") as Vec3, [b0, b1, z0, roof, top] = c.arr("yoke.barrel") as Five;
    const cast = cut(join(fillet, both(block([x0, -w, fz + soft], [x1, w, z0 + fillet], e * 2), 0), rod([0, 0, fz], [0, 0, ft], f1, e), rod([0, 0, z0], [0, 0, top], b1, e)), 0, rod([0, 0, fz - fillet], [0, 0, ft + fillet], f0), rod([0, 0, ft], [0, 0, z0 + e], x0), rod([0, 0, z0 - fillet], [0, 0, roof], b0), rod([0, 0, roof - e], [0, 0, top * 2], c.p("yoke.hole")));
    const [sx, y0, y1, s0, s1, nought] = c.arr("yoke.scale") as Six, [long, short, h, thick] = c.arr("yoke.marks") as Four, n = c.p("yoke.mark_count"), travel = c.p("plug.travel"), plate = k.translate(k.box(x0 - gap - sx, y1 - y0, s1 - s0), [(x0 - gap + sx) / 2, (y0 + y1) / 2, s0]);
    const marks = Array.from({ length: n + 1 }, (_, i) => { const l = i % 5 ? short : long; return k.translate(k.box(l, thick, h), [sx + l / 2, y0 - gap - thick / 2, nought + travel * i / n - h / 2]); });
    const [pw, ph, pt, pz] = c.arr("yoke.plate") as Four, name = roundPlate(k, b1 + gap, -TAU / 4, pw, ph, pt, 3), [vf, vo, vz] = c.arr("yoke.vent") as Vec3, vent = c.p("yoke.vent_turn") - TAU / 4;
    return [k.part("drive_paint", solidOf(k, cast, { min: [-x1 - soft, -b1 - soft, fz], max: [x1 + soft, b1 + soft, top], cell, fine, crease: 40 })), k.part("scale_plate", plate, k.translate(name.body, [0, 0, pz])), k.part("scale_mark", ...marks, k.translate(name.small, [0, 0, pz])), k.part("fastener", aim(k, hex(k, vf, vo), polar(b1, vent, vz), polar(1, vent, 0)))];
  },
  C_spring_1: piece(0), C_spring_2: piece(1), C_spring_3: piece(2), C_spring_4: piece(3), C_spring_5: piece(4), C_spring_6: piece(5),
  C_actuator_rod(c) {
    const k = c.kit, { e, soft, gap } = look(c), [r, z0, z1] = c.arr("rod.bar") as Vec3, [sr, s0, s1] = c.arr("rod.seat") as Vec3, [flats, n0] = c.arr("rod.nut") as Vec2, [pr, , p1] = c.arr("rod.plate") as Vec3, tip = p1 + c.p("diaphragm.sheet") + gap * 2 + c.arr("diaphragm.plate")[1]! + c.arr("diaphragm.plate")[3]!, pin = c.arr("diaphragm.middle")[0]! - gap;
    const bar = lathe(k, [[0, z0], [r, z0, e], [r, s0], [sr, s0, e], [sr, s1, e], [r, s1], [r, z1, soft], [pr, z1, e], [pr, p1, e], [pin, p1], [pin, tip, e], [0, tip]], BIG);
    return [k.part("bright_steel", bar), k.part("fastener", k.translate(nut(k, flats, s0 - gap - n0, r + gap), [0, 0, n0]))];
  },
  C_stem_connector(c) {
    const k = c.kit, { e, soft, gap } = look(c), [hx, hy, z0, z1, step] = c.arr("connector.block") as Five, stem = c.p("plug.stem") + gap, bar = c.arr("rod.bar")[0]! + gap, [tip, p0, p1, half] = c.arr("connector.pointer") as Four, nought = c.arr("yoke.scale")[5]!, [a0, a1, y0, y1, h0, h1] = c.arr("connector.arm") as Six, [bh, bx, b0, b1] = c.arr("connector.bolts") as Four, [cell, fine] = c.arr("yoke.cell") as Vec2;
    // the slot for the two stems is open to the front, so that the clamp comes off to the back
    const slot = (r: number, a: number, b: number) => join(0, rod([0, 0, a], [0, 0, b], r), block([-r, -hy * 2, a], [r, 0, b]));
    const f = cut(join(0, block([-hx, -hy, z0], [hx, hy, z1], e), block([-hx, 0, h0], [a1, y1, h1], e / 2), block([a0, y0, h0], [a1, y1, h1], e / 2)), 0, slot(stem, z0 * 0.5, step), slot(bar, step, z1 * 2));
    const point = k.translate(k.rotate(k.extrude([[hx + gap, -half * 2], [tip, -half / 4], [tip, half / 4], [hx + gap, half * 2]], p1 - p0), [1, 0, 0], Math.PI / 2), [0, p1, nought]);
    const heads = [b0, b1].flatMap((z) => [-bx, bx].map((x) => aim(k, k.cylinder(bh, soft / 2, { segments: SMALL, bevel: e / 2 }), [x, -hy - gap, z], [0, -1, 0])));
    return [k.part("clamp_steel", solidOf(k, f, { min: [a0, -hy, z0], max: [hx, y1, z1], cell: cell / 2, fine: fine / 2, crease: 40 })), k.part("pointer_red", point), k.part("fastener", ...heads)];
  },

  C_lower_casing(c) {
    const k = c.kit, { e, soft, gap } = look(c), [ri, ro] = c.arr("casing.wall") as Vec2, [fr, ft] = c.arr("casing.flange") as Vec2, [z0, floor, mid] = c.arr("casing.heights") as Vec3, [bi, bo, bz] = c.arr("casing.bush") as Vec3, [flat, dish] = c.arr("casing.dish") as Vec2, rim = mid - c.p("diaphragm.sheet") / 2 - gap;
    const [d, circle, flats, h] = c.arr("casing.bolts") as Four, n = c.p("casing.bolt_count"), nuts = circled(k, k.translate(nut(k, flats, h, d / 2 + gap), [0, 0, rim - ft - gap - h]), n, circle / 2, Math.PI / n);
    // where the air comes in from below: a boss whose top follows the slope of the casing and ends inside its wall
    const [ax, ay] = c.arr("positioner.line") as Vec2, up = (x: number, y: number) => z0 + Math.max(0, dish * (Math.hypot(x, y) - flat) / (ro - flat)) + (ro - ri) / 2, plug = k.translate(k.cylinder(c.p("casing.boss") / 2, ft, { segments: HAND }), [ax, ay, z0]);
    const boss = { ...plug, positions: plug.positions.map((v, i, all) => i % 3 === 2 && v > z0 + ft / 2 ? up(all[i - 2]!, all[i - 1]!) : v) };
    return [k.part("fastener", nuts), k.part("casing_paint", boss, flanged(k, [[bi, z0], [flat, z0, soft], [ro, z0 + dish, soft], [ro, rim - ft], [fr, rim - ft, e], [fr, rim, e], [ri, rim, e], [ri, floor + dish, soft / 2], [flat, floor, soft / 2], [bo, floor], [bo, bz, e], [bi, bz]], [d, circle], n, gap * 2))];
  },
  C_diaphragm_middle: sheet(0), C_diaphragm_ring_1: sheet(1), C_diaphragm_ring_2: sheet(2), C_diaphragm_ring_3: sheet(3), C_diaphragm_ring_4: sheet(4), C_diaphragm_ring_5: sheet(5), C_diaphragm_rim: sheet(6),
  C_diaphragm_plate(c) {
    const k = c.kit, { e, gap } = look(c), [r, t, flats, h] = c.arr("diaphragm.plate") as Four, pin = c.arr("diaphragm.middle")[0]!, z = c.arr("rod.plate")[2]! + c.p("diaphragm.sheet") + gap * 2;
    return [k.part("bright_steel", lathe(k, [[pin, z], [r, z, e], [r, z + t, e], [pin, z + t]], BIG)), k.part("fastener", k.translate(nut(k, flats, h - gap, pin), [0, 0, z + t + gap]))];
  },
  C_upper_casing(c) {
    const k = c.kit, { e, soft, gap } = look(c), [ri, ro] = c.arr("casing.wall") as Vec2, [fr, ft] = c.arr("casing.flange") as Vec2, [, , mid, roof, top] = c.arr("casing.heights") as Five, rim = mid + c.p("diaphragm.sheet") / 2 + gap, [vx, vy, vr, vt, vh] = c.arr("casing.vent") as Five, [flat, dish] = c.arr("casing.dish") as Vec2;
    const dome = flanged(k, [[0, roof], [flat, roof, soft / 2], [ri, roof - dish, soft / 2], [ri, rim, e], [fr, rim, e], [fr, rim + ft, e], [ro, rim + ft], [ro, top - dish, soft], [flat, top, soft], [0, top]], c.arr("casing.bolts"), c.p("casing.bolt_count"), gap * 2);
    const cap = lathe(k, [[vr - vt, 0], [vr, 0], [vr, vh, e], [0, vh], [0, vh - vt], [vr - vt, vh - vt]], HAND);
    return k.part("casing_paint", dome, k.translate(cap, [vx, vy, top + gap]));
  },
  C_casing_bolts(c) {
    const { gap } = look(c), ft = c.arr("casing.flange")[1]!, mid = c.arr("casing.heights")[2]!, half = c.p("diaphragm.sheet") / 2 + gap * 2 + ft;
    const k = c.kit, [d, circle, flats, h] = c.arr("casing.bolts") as Four, n = c.p("casing.bolt_count"), long = half * 2 + gap * 2 + h;      // the head on top, the end flush with the nut below
    return k.part("fastener", circled(k, k.merge(k.translate(k.cylinder(d / 2, long, { segments: SMALL }), [0, 0, mid + half - long]), k.translate(hex(k, flats, h), [0, 0, mid + half + gap / 2])), n, circle / 2, Math.PI / n));
  },

  C_positioner(c) {
    const k = c.kit, { cell, fine, e, soft, gap } = look(c), [x0, x1, y0, y1, z0, z1] = c.arr("positioner.box") as Six, [s0, s1, h0, h1, deep] = c.arr("positioner.slot") as Five, [in_, f0, f1, g0, g1] = c.arr("positioner.foot") as Five, [gr, gt, gz, ...at] = c.arr("positioner.gauges") as Five;
    const f = cut(join(0, block([x0, y0, z0], [x1, y1, z1], soft / 2), block([x1 - soft, f0, g0], [in_, f1, g1], e)), 0, block([x1 - deep, s0, h0], [x1 + deep, s1, h1]));
    const dial = (x: number) => [aim(k, k.cylinder(gr, gt, { segments: HAND, bevel: e / 2 }), [x, y0 - gap, gz], [0, -1, 0]), aim(k, k.cylinder(gr - e * 2, e / 2, { segments: HAND }), [x, y0 - gt - gap * 2, gz], [0, -1, 0])] as const, dials = at.map(dial);
    // its cover to the front; and on its side the ends of what comes to it: the tube with the air of the plant, the cable with the demand
    const [edge, ct, cr, cf] = c.arr("positioner.cover") as Four, X: Vec3 = [1, 0, 0], out: Vec3 = [-1, 0, 0], front: Vec3 = [0, -1, 0], mid = (x0 + x1) / 2, cover = k.translate(k.rotate(k.roundedBox(x1 - x0 - edge * 2, z1 - z0 - edge * 2, ct, cr, { bevel: ct / 3 }), X, Math.PI / 2), [mid, y0 - gap, (z0 + z1) / 2]);
    const screws = [-1, 1].flatMap((a) => [-1, 1].map((b) => aim(k, hex(k, cf, cf / 2), [mid + a * ((x1 - x0) / 2 - edge * 2), y0 - gap - ct, (z0 + z1) / 2 + b * ((z1 - z0) / 2 - edge * 2)], front)));
    const [so, si, sl, sf, sh] = c.arr("positioner.supply") as Five, [gd, gh, cl, cd] = c.arr("positioner.cable") as Four, y = (y0 + y1) / 2, low = z0 + (z1 - z0) / 4, high = z1 - (z1 - z0) / 4;
    return [k.part("positioner_paint", solidOf(k, f, { min: [x0, y0, z0], max: [in_, y1, z1], cell, fine, crease: 40 }), cover), k.part("fastener", ...dials.map((d) => d[0]), ...screws, aim(k, nut(k, sf, sh, so + gap), [x0 - gap, y, low], out), aim(k, k.cylinder(gd / 2, gh, { segments: SMALL, bevel: e }), [x0 - gap, y, high], out)), k.part("scale_plate", ...dials.map((d) => d[1])),
      k.part("bright_steel", aim(k, ringOf(k, si, so, 0, sl, SMALL), [x0 - gap, y, low], out)), k.part("rubber", aim(k, k.cylinder(cd / 2, cl, { segments: SMALL, bevel: e / 2 }), [x0 - gap - gh, y, high], out))];
  },
  C_air_line(c) {
    const k = c.kit, { gap } = look(c), [x, y, ro, ri, fit, high] = c.arr("positioner.line") as Six, z0 = c.arr("positioner.box")[5]! + gap, z1 = c.arr("casing.heights")[0]! - gap, tube = lathe(k, [[ri, 0], [ro, 0], [ro, z1 - z0], [ri, z1 - z0]], SMALL), nuts = [0, z1 - z0 - high].map((z) => k.translate(nut(k, fit * 2, high, ro + gap), [0, 0, z]));
    return [k.part("bright_steel", k.translate(tube, [x, y, z0])), k.part("fastener", ...nuts.map((m) => k.translate(m, [x, y, z0])))];
  },
};
