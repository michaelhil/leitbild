// The relief valve, drawn shut, each part about the valve's own axis: body with its seat, main disc with its piston, light spring, bonnet with the
// chamber and the closed tube, pilot with its plunger, coil. The steam comes in from -x round the disc and leaves downwards through the seat.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { type Corner, Skin, TAU, aim, polar, ringOf } from "../../../generator/skin.ts";
import { type Field, block, cut, join, rod, solidOf, spun, turnedBy } from "../../../generator/field.ts";
import { roundPlate } from "../../../generator/valve-dress.ts";
import { BIG, HAND, SMALL, X, Y, boltHoles, circled, flanged, lathe, nut } from "./lib/shapes.ts";

type Four = [number, number, number, number]; type Five = [number, number, number, number, number]; type Six = [number, number, number, number, number, number];
const look = (c: Ctx) => { const [cell, fine] = c.arr("relief.fine") as Vec2, [e, soft, fillet] = c.arr("relief.edge") as Vec3; return { cell, fine, e, soft, fillet, gap: c.p("relief.gap") }; };

/** One piece of the spring, from turn `a` to turn `b`: it stands in the cup and reaches the ceiling, its first and last half turn lying flat. */
const piece = (i: number) => (c: Ctx) => {
  const [wire, across] = c.arr("spring.wire") as Vec2, turns = c.p("spring.turns"), of = c.arr("spring.shares").length, { gap } = look(c), r = wire / 2, lo = c.arr("disc.heights")[2]! + gap + r, hi = c.p("bonnet.ceiling") - gap - r;
  const a = turns * i / of, b = turns * (i + 1) / of, s = new Skin(), n = SMALL / 2, rows = Math.round((b - a) * HAND), z = (u: number) => lo + (hi - lo) * Math.min(1, Math.max(0, (u - 0.5) / (turns - 1)));
  const rings = Array.from({ length: rows + 1 }, (_, j) => { const u = a + (b - a) * j / rows; return s.loop(Array.from({ length: n }, (_, q) => polar(across / 2 + r * Math.cos(q / n * TAU), u * TAU, z(u) + r * Math.sin(q / n * TAU)))); });
  for (let j = 0; j < rows; j++) s.strip(rings[j]!, rings[j + 1]!);
  const end = (L: number[], u: number) => s.fan(L, polar(across / 2, u * TAU, z(u))); end(rings[0]!, a); end([...rings[rows]!].reverse(), b);
  return c.kit.part("spring_steel", s.solid(c.kit, 50));
};

export const components: GroupModule["components"] = {
  C_relief_body(c) {
    const k = c.kit, { cell, fine, e, soft, fillet, gap } = look(c), [bd, b0, b1] = c.arr("relief_body.barrel") as Vec3, [td, t0, t1] = c.arr("relief_body.top") as Vec3, [nd, face] = c.arr("relief_body.inlet") as Vec2, [fd, ft] = c.arr("relief_body.inlet_flange") as Vec2, [w, throat, tx] = c.arr("relief_body.inlet_bore") as Vec3;
    const [od, oz] = c.arr("relief_body.outlet") as Vec2, [gd, gt] = c.arr("relief_body.outlet_flange") as Vec2, [under, wide] = c.arr("relief_body.outlet_bore") as Vec2, [cd, c0, c1] = c.arr("relief_body.cavity") as Vec3, mouth = c.p("relief_body.mouth"), [ri, ro, deep] = c.arr("relief_body.groove") as Vec3, [bore, seat, s0, s1] = c.arr("relief_body.seat") as Four, [rim, rh] = c.arr("relief_body.facing") as Vec2;
    const flat = (f: Field) => turnedBy(f, 1, -Math.PI / 2);      // from the axis z to the axis -x
    // where two of these end in one face the fillet would swell it: each neck ends inside its flange
    const outside = join(fillet, rod([0, 0, b0], [0, 0, b1], bd / 2, soft), rod([0, 0, oz + gt / 2], [0, 0, b1], od / 2), rod([0, 0, t0], [0, 0, t1], td / 2, e), rod([0, 0, 0], [ft / 2 - face, 0, 0], nd / 2), rod([-face, 0, 0], [ft - face, 0, 0], fd / 2, e), rod([0, 0, oz], [0, 0, oz + gt], gd / 2, e));
    const inlet = flat(spun([[0, 0], [throat / 2, 0], [throat / 2, tx], [w / 2, tx + (w - throat) * 2], [w / 2, face * 2], [0, face * 2]])), down = spun([[0, oz * 2], [wide / 2, oz * 2], [wide / 2, oz], [under / 2, s0], [under / 2, s0 + gap], [seat / 2 + gap, s0 + gap], [seat / 2 + gap, c0 + e], [0, c0 + e]]);
    const inside = join(0, inlet, down, rod([0, 0, c0], [0, 0, c1], cd / 2, soft), rod([0, 0, 0], [0, 0, t1 * 2], mouth / 2)), groove = spun([[ri / 2, t1 - deep], [ro / 2, t1 - deep], [ro / 2, t1 * 2], [ri / 2, t1 * 2]]);
    const [sd, circle, foot] = c.arr("bonnet.studs") as Four, n = c.p("bonnet.stud_count"), stud = Array.from({ length: n }, (_, i) => polar(circle / 2, i / n * TAU, 0)).map(([x, y]) => rod([x, y, foot - e], [x, y, t1 * 2], sd / 2 + gap));
    const bolts = flat(boltHoles(c.arr("line.bolts"), c.p("line.bolt_count"), face - ft * 2, face * 2, e / 2)), low = boltHoles(c.arr("tail.bolts"), c.p("line.bolt_count"), oz * 2, oz + gt * 2, e / 2);
    // the holes of the pipe flanges go through the flange only
    const inFlange: Field = (x, y, z) => Math.max(bolts(x, y, z), x + face - ft - e), inLow: Field = (x, y, z) => Math.max(low(x, y, z), z - oz - gt - e);
    const f = cut(outside, 0, inside, groove, inFlange, inLow, ...stud);
    const ring = lathe(k, [[bore / 2, s0 + gap * 2, e], [seat / 2, s0 + gap * 2, e], [seat / 2, s1 - rh, e], [rim / 2, s1 - rh], [rim / 2, s1 - rh - gap], [bore / 2, s1 - rh - gap]], BIG), facing = lathe(k, [[bore / 2, s1 - rh, 0], [rim / 2, s1 - rh, 0], [rim / 2, s1, gap], [bore / 2, s1, gap]], BIG);
    return [k.part("forged_steel", solidOf(k, f, { min: [-face, -fd / 2, oz], max: [Math.max(td, gd) / 2, fd / 2, fd / 2], cell, fine, crease: 40 })), k.part("ring_steel", ring), k.part("hard_facing", facing)];
  },

  C_main_disc(c) {
    const k = c.kit, { e, gap } = look(c), r = c.p("disc.piston") / 2 - gap, [z0, z1, floor, rim] = c.arr("disc.heights") as Four, face = c.p("disc.face") / 2, cup = c.p("disc.cup") / 2, [r1, r2, r3, high, deep] = c.arr("disc.rings") as Five, feed = c.p("disc.feed"), [plug, fz] = c.arr("disc.feed_plug") as Vec2, drain = c.p("disc.drain"), [below, dz] = c.arr("disc.drain_below") as Vec2, [cell, fine] = c.arr("disc.cell") as Vec2;
    const out = spun([[0, z0 + gap], [face, z0 + gap], [face, z1], [r, z1 + (r - face)], [r, rim], [cup, rim], [cup, floor], [0, floor]]);
    const grooves = [r1, r2, r3].map((z) => spun([[r - deep, z], [r * 2, z], [r * 2, z + high], [r - deep, z + high]]));
    const f = cut(out, 0, ...grooves, rod([0, 0, z0 * 2], [0, 0, rim], drain / 2), rod([0, 0, z0 * 2], [0, 0, dz], below / 2), rod([-r * 2, 0, fz], [0, 0, fz], plug / 2 + gap / 2));
    const rings = [r1, r2, r3].map((z) => lathe(k, [[r - deep + gap, z + gap], [r + gap / 2, z + gap], [r + gap / 2, z + high - gap], [r - deep + gap, z + high - gap]], BIG));
    const jet = aim(k, lathe(k, [[feed / 2, 0], [plug / 2, 0], [plug / 2, r - cup - e], [feed / 2, r - cup - e]], SMALL), [e / 2 - r, 0, fz], X);
    return [k.part("hard_facing", solidOf(k, f, { min: [-r, -r, z0], max: [r, r, rim], cell, fine, crease: 40 })), k.part("ring_steel", ...rings), k.part("brass", jet)];
  },

  C_spring_1: piece(0), C_spring_2: piece(1), C_spring_3: piece(2), C_spring_4: piece(3),

  C_relief_bonnet(c) {
    const k = c.kit, { e, soft, fillet, gap } = look(c), [fd, f0, f1] = c.arr("bonnet.flange") as Vec3, [cd, c0] = c.arr("bonnet.cylinder") as Vec2, top = c.p("bonnet.ceiling"), [nd, n1] = c.arr("bonnet.neck") as Vec2, [td, ti, t1] = c.arr("bonnet.tube") as Vec3, r = c.p("disc.piston") / 2, stop = c.arr("pilot.plunger")[2]! + c.p("pilot.stroke") + gap;
    const [d, circle] = c.arr("bonnet.studs") as Vec2, n = c.p("bonnet.stud_count"), profile: Corner[] = [[0, stop], [ti / 2, stop], [ti / 2, top], [r, top, e], [r, c0, e], [cd / 2, c0, e], [cd / 2, f0 + gap], [fd / 2, f0 + gap, e], [fd / 2, f1, e], [nd / 2, f1, fillet], [nd / 2, n1, soft], [td / 2, n1, e], [td / 2, t1, e], [0, t1]];
    return k.part("forged_steel", flanged(k, profile, [d, circle], n, e / 2, 0));      // the first hole on the x axis: a cut along the pipe shows two studs
  },
  C_bonnet_studs(c) {
    const k = c.kit, { e, gap } = look(c), [d, circle, z0, z1] = c.arr("bonnet.studs") as Four, [flats, h] = c.arr("bonnet.nut") as Vec2, n = c.p("bonnet.stud_count"), on = c.arr("bonnet.flange")[2]! + gap;
    return k.part("fastener", circled(k, k.merge(k.translate(k.cylinder(d / 2, z1 - z0, { segments: SMALL, bevel: e }), [0, 0, z0]), k.translate(nut(k, flats, h, d / 2 + gap), [0, 0, on])), n, circle / 2));
  },
  C_bonnet_gasket(c) {
    const [ri, ro, h] = c.arr("bonnet.gasket") as Vec3, { gap } = look(c), z = c.arr("relief_body.top")[2]! + gap / 2;
    return c.kit.part("gasket", lathe(c.kit, [[ri / 2, z - h], [ro / 2, z - h], [ro / 2, z], [ri / 2, z]], BIG));
  },

  C_pilot(c) {
    const { e, gap } = look(c), [d, z0] = c.arr("pilot.rod") as Vec2, [pd, p0, p1] = c.arr("pilot.plunger") as Vec3, hole = c.p("disc.drain") / 2, r = d / 2, tip = z0 + gap - hole, k = c.kit;
    return [k.part("bright_steel", lathe(k, [[0, tip], [r, tip + r], [r, p0 - gap], [0, p0 - gap]], HAND)), k.part("magnet_iron", lathe(k, [[0, p0], [pd / 2, p0, e], [pd / 2, p1, e], [0, p1]], HAND))];
  },

  C_coil(c) {
    const k = c.kit, { cell, fine, e, soft, gap } = look(c), [d, z0, z1, wall] = c.arr("coil.housing") as Four, [wi, wo, w0, w1] = c.arr("coil.winding") as Four, [flats, h] = c.arr("coil.nut") as Vec2, [x0, x1, wide, b0, b1] = c.arr("coil.box") as Five, tube = c.arr("bonnet.tube")[0]! / 2 + gap, [bd, bh] = c.arr("coil.bands") as Vec2, [pw, ph, pt, pz] = c.arr("coil.plate") as Four, name = roundPlate(k, d / 2 + gap, -TAU / 4, pw, ph, pt, 3), [gd, gh, wd, wl] = c.arr("coil.cable") as Four, mid = (b0 + b1) / 2;
    const shell = lathe(k, [[tube, z0, e], [bd / 2, z0, e], [bd / 2, z0 + bh, e], [d / 2, z0 + bh], [d / 2, z1 - bh], [bd / 2, z1 - bh, e], [bd / 2, z1, e], [tube, z1, e], [tube, z1 - wall], [d / 2 - wall, z1 - wall], [d / 2 - wall, z0 + wall], [tube, z0 + wall]], BIG), winding = lathe(k, [[wi / 2, w0, e], [wo / 2, w0, e], [wo / 2, w1, e], [wi / 2, w1, e]], BIG);
    const [lx, lz, lr, , y0, y1] = c.arr("lamp.can") as Six, room = c.p("lamp.room"), box = cut(block([x0, -wide / 2, b0], [x1, wide / 2, b1], soft), 0, rod([0, 0, 0], [0, 0, z1 * 2], d / 2 + gap), rod([lx, y0 - room, lz], [lx, y1 + room, lz], lr + room));
    return [k.part("coil_paint", shell, solidOf(k, box, { min: [x0, -wide / 2, b0], max: [x1, wide / 2, b1], cell, fine, crease: 40 })), k.part("copper", winding), k.part("fastener", k.translate(nut(k, flats, h, tube), [0, 0, z1 + gap]), aim(k, k.cylinder(gd / 2, gh, { segments: SMALL, bevel: e }), [x1 + gap, 0, mid], X)),
      k.part("stainless", k.translate(name.body, [0, 0, pz])), k.part("gasket", k.translate(name.small, [0, 0, pz]), aim(k, k.cylinder(wd / 2, wl, { segments: SMALL, bevel: e }), [x1 + gap + gh, 0, mid], X))];
  },
  // The light stands in the lamp's flat box, out of sight, and comes out before its face when the coil has power.
  C_lamp(c) {
    const k = c.kit, [x, z, r, wall, y0, y1] = c.arr("lamp.can") as Six, plate = k.cylinder(r, wall, { segments: HAND });
    return [k.part("lamp_face", aim(k, plate, [x, y0, z], Y)), k.part("coil_paint", aim(k, plate, [x, y1 - wall, z], Y), aim(k, ringOf(k, r - wall, r, 0, y1 - y0, HAND), [x, y0, z], Y))];
  },
  C_lamp_light(c) {
    const k = c.kit, [x, z] = c.arr("lamp.can") as Six, [r, from, to, wide, thick, y] = c.arr("lamp.light") as Six, flat = (o: Vec2[]) => k.translate(k.rotate(k.extrude(o, thick), X, Math.PI / 2), [x, y + thick, z]);
    const n = c.p("lamp.rays"), ray = (i: number) => { const a = i / n * TAU, at = (u: number, v: number): Vec2 => [u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a)]; return flat([at(from, -wide / 2), at(to, -wide / 2), at(to, wide / 2), at(from, wide / 2)]); };
    return k.part("lamp_light", flat(Array.from({ length: HAND }, (_, i) => polar(r, i / HAND * TAU, 0).slice(0, 2) as Vec2)), ...Array.from({ length: n }, (_, i) => ray(i)));
  },
};
