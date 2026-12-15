// The motor on the head: a ribbed frame round the stator, the rotor on its long shaft, two end shields with their bearings, the fan
// under its cowl, the terminal box at the side, and the motor's half of the coupling on the shaft end below the flange. Heights above
// the face of the motor's flange (params/motor.toml).
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, aim, around, polar, ringOf, rounded, turned } from "../../../generator/skin.ts";
import { hollow } from "../../../generator/lattice.ts";
import { BIG, HAND, MID, SMALL, bar, nutOn, washer } from "./pump.ts";

const frameTop = (c: Ctx) => c.p("motor.height") - (c.arr("motor.cap") as Vec3)[1];
/** A ring of balls between an inner and an outer race, as one bearing: inside, outside, wide, lower face. */
const bearing = (c: Ctx, ri: number, ro: number, w: number, z: number) => {
  const k = c.kit, t = (ro - ri) * .42, mid = (ri + ro) / 2, b = (ro - ri) / 2 - t;
  return k.merge(ringOf(k, ri + c.p("fits.gap"), ri + t, z, z + w, SMALL), ringOf(k, ro - t, ro, z, z + w, SMALL), turned(k, Array.from({ length: 6 }, (_, j): Vec2 => [mid + b * Math.cos((j / 6) * TAU), z + w / 2 + b * Math.sin((j / 6) * TAU)]), SMALL));
};

export const components: GroupModule["components"] = {
  C_stator(c) {
    const k = c.kit, e = c.p("fits.edge"), [, z0, inner] = c.arr("motor.body") as Vec3, across = (c.arr("motor.body") as Vec3)[0], rt = c.p("motor.ribs"), n = c.p("motor.rib_count"), z1 = frameTop(c);
    const [co, cb, , cl, cz] = c.arr("motor.core") as number[], [wi, wo, wh] = c.arr("motor.windings") as Vec3, R = inner / 2, Rr = across / 2;
    const frame = turned(k, [[co / 2, z0], [R - e, z0], [R, z0 + e], [R, z1 - e], [R - e, z1], [co / 2, z1]], BIG);
    // the ribs, interrupted where the terminal box sits on its pad
    const side = c.p("motor.terminal_side"), [bw, bd, bh, bm] = c.arr("motor.terminal_box") as number[], low = bm + bh / 2 + e * 4, half = Math.atan2(bw / 2, R) + TAU / n / 2;
    const ribs = k.merge(Array.from({ length: n }, (_, i) => { const a = ((i + .5) / n) * TAU, near = Math.abs(((a - side + 3 * Math.PI) % TAU) - Math.PI) < half, za = near ? low : z0 + e * 3;
      return k.rotate(k.translate(k.box(Rr - R + e, rt, z1 - za - e * 3), [(Rr + R - e) / 2, 0, za]), [0, 0, 1], a); }));
    const pad = k.rotate(k.translate(k.box(Rr - R + e, bw * .7, bm + bh / 2 - z0 - e * 2, { bevel: e }), [(Rr + R - e) / 2, 0, z0 + e]), [0, 0, 1], side);
    const [ez, eo, es, eb] = c.arr("motor.eye_bolts") as number[], reach = Rr + es, eye = (a: number) => {
      const boss = aim(k, bar(c, eb / 2, 0, reach - R + e, SMALL), polar(R - e, a, ez), polar(1, a, 0));
      const ring = aim(k, turned(k, Array.from({ length: 8 }, (_, j): Vec2 => [(eo - es) / 2 + (es / 2) * Math.cos((j / 8) * TAU), (es / 2) * Math.sin((j / 8) * TAU)]), SMALL), polar(reach + (eo - es) / 2, a, ez), polar(1, a + Math.PI / 2, 0));
      return k.merge(boss, ring);
    };
    const iron = turned(k, [[cb / 2, cz], [co / 2, cz], [co / 2, cz + cl], [cb / 2, cz + cl]], MID);
    const ends = k.merge([cz - wh, cz + cl].map((z) => turned(k, [[wi, z], [wo - e * 6, z], [wo, z + e * 6], [wo, z + wh - e * 6], [wo - e * 6, z + wh], [wi, z + wh]], MID)));
    return [k.part("paint_motor", frame, ribs, pad, eye(0), eye(Math.PI)), k.part("laminated_iron", iron), k.part("copper", ends)];
  },

  C_motor_rotor(c) {
    const k = c.kit, e = c.p("fits.edge"), [, cb, rd, cl, cz] = c.arr("motor.core") as number[], [sd, sz] = c.arr("motor.shaft") as Vec2, [ed, el] = c.arr("motor.shaft_end") as Vec2, gap = c.p("fits.gap");
    const shaft = turned(k, [[0, -el], [ed / 2 - e, -el], [ed / 2, -el + e], [ed / 2, 0], [sd / 2, 0], [sd / 2, sz - e], [sd / 2 - e, sz], [0, sz]], HAND);
    const [vp, vd] = c.arr("motor.vents") as Vec2, core = turned(k, [[sd / 2, cz], [rd / 2, cz], [rd / 2, cz + cl], [sd / 2, cz + cl]], BIG, { holes: { count: c.p("motor.vent_count"), pitch: vp / 2, radius: vd / 2, sides: 10 } });
    const rings = k.merge([cz - cb * .06, cz + cl].map((z) => ringOf(k, rd / 2 * .72, rd / 2 - gap * 2, z, z + cb * .06, HAND)));
    return [k.part("machined_steel", shaft), k.part("laminated_iron", core), k.part("copper", rings)];
  },

  C_end_shields(c) {
    const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), [fd, ft] = c.arr("motor.flange") as Vec2, [rim, rh] = c.arr("motor.rim") as Vec2, [pc, nf, nh, md] = c.arr("motor.bolts") as number[], nb = c.p("head.motor_bolt_count");
    const [, z0, inner] = c.arr("motor.body") as Vec3, [w, hub, hh] = c.arr("motor.shield") as Vec3, [, bo, bw, b0, b1] = c.arr("motor.bearings") as number[], R = inner / 2, F = fd / 2, z1 = frameTop(c);
    const hb = bo / 2, ho = hub / 2, zl = z0 - w * 2, bell = F - (F - R) * .6;
    const lower = turned(k, [[hb, b0 - w], [ho, b0 - w], [ho, zl], [R - w * 2, zl], [bell - w, 0], [F - e, 0], [F, e], [F, ft - e], [F - e, ft], [bell + w, ft], [R, z0], [ho + w, z0], [ho, z0 + w], [ho, b0 + hh - w], [hb, b0 + hh - w]], BIG, { holes: { count: nb, pitch: pc / 2, radius: (c.arr("head.motor_bolts") as Vec2)[1] / 2, sides: 10 } });
    const spigot = ringOf(k, rim / 2 - rh * 7, rim / 2 - gap, -rh, 0, MID);
    const upper = turned(k, [[hb, b1 - w], [ho, b1 - w], [ho, z1], [R - e, z1], [R, z1 + e], [R, z1 + w], [ho, z1 + w], [ho, b1 + bw + w], [hb, b1 + bw + w]], MID);
    const nuts = around(k, k.translate(k.merge(washer(c, md / 2 + gap, nf * .62, gap * 4), k.translate(nutOn(c, nf, nh, md / 2), [0, 0, gap * 4])), [pc / 2, 0, ft]), nb);
    return [k.part("paint_motor", lower, spigot, upper), k.part("stud_steel", nuts)];
  },

  C_bearings(c) {
    const [bi, bo, bw, b0, b1] = c.arr("motor.bearings") as number[];
    return c.kit.part("machined_steel", c.kit.merge(bearing(c, bi / 2, bo / 2, bw, b0), bearing(c, bi / 2, bo / 2, bw, b1)));
  },

  C_fan_cowl(c) {
    const GRILLE = 32;      // points round a ring of the grille
    const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), H = c.p("motor.height"), [cd, , cr] = c.arr("motor.cap") as Vec3, z0 = frameTop(c), [gb, gg] = c.arr("motor.grille") as Vec2, [fd, fh, ft] = c.arr("motor.fan") as Vec3, nb = c.p("motor.fan_blades");
    const [sd, sz] = c.arr("motor.shaft") as Vec2, R = cd / 2, t = ft * .7, inner = R * .3;
    const skin = turned(k, rounded([[R - t, z0], [R, z0], [R, H, cr], [R - cr * 2, H], [R - cr * 2, H - t], [R - t, H - t, cr - t]]), BIG);
    // the air comes in through rings in the top, held by six spokes under them
    const rings: ReturnType<typeof ringOf>[] = []; for (let r = R - cr * 2 - gg; r - gb > inner; r -= gb + gg) rings.push(ringOf(k, r - gb, r, H - t, H, GRILLE));
    const spokes = around(k, k.translate(k.box(R - cr * 2 - inner, gb, t * 2, { bevel: gap }), [(R - cr * 2 + inner) / 2, 0, H - t * 2]), 6);
    const middle = turned(k, rounded([[0, H - t], [inner, H - t], [inner, H, gap], [0, H]]), HAND);
    const zf = sz - fh * .9, hub = turned(k, [[sd / 2, zf], [sd * .75, zf], [sd * .75, sz + e], [sd / 2, sz + e]], HAND);
    const disc = ringOf(k, sd * .75, fd / 2, zf, zf + ft, MID), blades = around(k, k.translate(k.box(fd / 2 - sd * .75, ft, fh, { bevel: gap }), [(fd / 2 + sd * .75) / 2, 0, zf + fh / 2]), nb);
    return [k.part("paint_motor", skin, k.merge(rings), spokes, middle), k.part("dark_fitting", hub, disc, blades)];
  },

  C_terminal_box(c) {
    const k = c.kit, e = c.p("fits.edge"), [bw, bd, bh] = c.arr("motor.terminal_box") as number[], [wall, lip, gd, gl] = c.arr("motor.box_details") as number[];
    const outer = k.roundedBox(bd, bw, bh, wall, { bevel: e }), inner = hollow(k.translate(k.roundedBox(bd - wall * 2, bw - wall * 2, bh - wall * 2, wall / 2), [0, 0, wall]));
    const lid = k.translate(k.rotate(k.roundedBox(bh - lip, bw - lip, lip / 2, wall, { bevel: e }), [0, 1, 0], Math.PI / 2), [bd / 2, 0, bh / 2]);
    const screws = k.merge([[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1]].map(([a, b]) => aim(k, turned(k, rounded([[0, 0], [lip * .3, 0], [lip * .3, lip * .3, e], [0, lip * .3]]), 12), [bd / 2 + lip / 2, a! * (bw / 2 - lip), bh / 2 + b! * (bh / 2 - lip)], [1, 0, 0])));
    const glands = k.merge([-1, 0, 1].map((q) => k.translate(k.rotate(k.merge(turned(k, rounded([[0, 0], [gd / 2, 0], [gd / 2, gl * .35, e], [0, gl * .35]]), 6), bar(c, gd * .36, gl * .35, gl, SMALL)), [1, 0, 0], Math.PI), [0, q * bw * .3, 0])));
    return [k.part("paint_box", outer, inner, lid, screws), k.part("dark_fitting", glands)];
  },

  C_coupling_motor_half(c) {
    const k = c.kit, e = c.p("fits.edge"), gap = c.p("fits.gap"), [z0, z1] = c.arr("stack.coupling_motor") as Vec2, H = z1 - z0, [od, hub, bore] = c.arr("coupling.motor_half") as Vec3, [disc, block, deep] = c.arr("coupling.web") as Vec3;
    const R = od / 2, pin = c.p("coupling.pin_circle") / 2, n = c.p("coupling.blocks");
    const body = turned(k, [[bore / 2, 0], [R - e, 0], [R, e], [R, disc - e * 2], [R - e * 2, disc], [hub / 2, disc], [hub / 2, H - e], [hub / 2 - e, H], [bore / 2, H]], MID);
    const blocks = around(k, k.translate(turned(k, rounded([[0, -deep], [block / 2, -deep, block / 6], [block / 2, 0], [0, 0]]), SMALL), [pin, 0, 0]), n);
    return [k.part("cast_steel", body), k.part("rubber_black", blocks)];
  },
};
