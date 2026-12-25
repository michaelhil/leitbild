// The tank, what carries it and what stands on it, and its water in slices behind the cut. Sizes are in params/tank.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, aim, around, bends, bolts, pipe, ringOf, turned } from "../../../generator/skin.ts";
import { type Window, arcBlock, casing } from "../../../generator/lattice.ts";
import { holdDown, neckFlange } from "../../../generator/machine-dress.ts";
import { handWheel, roundPlate } from "../../../generator/valve-dress.ts";
import { ballPad, boltChairs, girths, openingFrame, padEye, rootValve, seams, stand, wallClip, wallPad } from "../../../generator/vessel-dress.ts";
import { cut, join, rod, solidOf } from "../../../generator/field.ts";
import { AROUND, HAND, SMALL, X, Z, half, lathe } from "./lib/shapes.ts";

const STEPS = 16;   // pieces of a ball from its neck to its widest place
/** Points on a ball about height `middle`, from distance `r0` to `r1` from the axis: below it (-1) or above it (1). */
const ball = (radius: number, sign: number, middle: number, r0: number, r1: number): Vec2[] => { const a = Math.asin(r0 / radius), b = Math.asin(Math.min(1, r1 / radius)); return Array.from({ length: STEPS + 1 }, (_, i): Vec2 => { const t = a + (b - a) * i / STEPS; return [radius * Math.sin(t), middle + sign * radius * Math.cos(t)]; }); };
/** One slice of the water, `i` from 1 at the bottom. The first reaches down through the outlet and round the bend. */
const slice = (i: number) => (c: Ctx) => {
  const k = c.kit, R = c.p("shell.inside") / 2, [gap, back] = c.arr("water.inset") as Vec2, h = c.p("water.level") / c.p("water.slices"), bore = c.arr("line.pipe")[1]! / 2 - gap, n = 6;
  const wide = (z: number) => (z < 0 ? Math.sqrt(Math.max(0, R * R - z * z)) : R) - gap, from = i === 1 ? -Math.sqrt((R - gap) ** 2 - bore * bore) : (i - 1) * h - R, to = i * h - R;
  const body = k.part("water_blue", half(k, Array.from({ length: n + 1 }, (_, j) => { const z = from + (to - from) * j / n; return [[0, 0, z], X, Math.max(bore, wide(z))] as const; }), back)); if (i > 1) return body;
  const low = -c.p("line.below"), bend = c.p("line.bend"), turn = Array.from({ length: SMALL + 1 }, (_, j) => { const a = j / SMALL * Math.PI / 2; return [[bend - bend * Math.cos(a), 0, low + bend - bend * Math.sin(a)], [Math.cos(a), 0, Math.sin(a)], bore] as [Vec3, Vec3, number]; });
  return [body, k.part("water_blue", half(k, [[[0, 0, from - gap / 2], X, bore], ...turn], back))];
};

/** The flange a small pipe on top ends in, its face at `p` looking along `d`. */
const smallFlange = (c: Ctx, p: Vec3, d: Vec3) => { const [pipe, bore] = c.arr("gas_line.pipe") as Vec2, [rim, hub, thick, neck, pitch, radius] = c.arr("gas_line.flange") as [number, number, number, number, number, number]; return aim(c.kit, neckFlange(c.kit, { bore, pipe, hub, rim, thick, neck, edge: thick / 8, holes: { count: c.p("gas_line.flange_bolts"), pitch, radius } }), p, d); };
/** Where a lug or a manway sits on the upper head: a direction from the middle of its ball. */
const onHead = (turn: number, up: number): Vec3 => [Math.cos(up) * Math.cos(turn), Math.cos(up) * Math.sin(turn), Math.sin(up)];

export const components: GroupModule["components"] = {
  C_floor(c) { const k = c.kit, [x0, x1, y, t] = c.arr("ground.slab") as [number, number, number, number]; return k.part("concrete", k.translate(k.box(x1 - x0, 2 * y, t, { bevel: c.p("fits.edge") }), [(x0 + x1) / 2, 0, -c.p("ground.below") - t])); },
  C_tank(c) {
    const k = c.kit, R = c.p("shell.inside") / 2, H = c.p("shell.straight"), Rb = R + c.p("shell.heads"), Rs = R + c.p("shell.wall"), land = c.p("shell.land"), e = c.p("fits.edge"), bore = c.arr("line.pipe")[1]! / 2, [ro, low] = c.arr("shell.outlet") as Vec2, [to, ti, top] = c.arr("shell.top") as Vec3;
    const on = Math.sqrt(Rb * Rb - land * land), body = turned(k, [[bore, low], [ro, low], ...ball(Rb, -1, 0, ro, on), [Rs, -land], [Rs, H], ...ball(Rb, 1, H, to, on).reverse(), [to, top], [ti, top], ...ball(R, 1, H, ti, R), ...ball(R, -1, 0, bore, R).reverse()], AROUND);
    // the manway at the back, a closed stub sunk into the ball: it is not opened here
    const [neck, lid, out, t] = c.arr("shell.manway") as [number, number, number, number], [round, up] = c.arr("shell.manway_place") as Vec2, d = onHead(round, up), at = (r: number): Vec3 => [d[0] * r, d[1] * r, H + d[2] * r];
    const from = Math.sqrt(Rb * Rb - neck * neck) - e, z = Rb + out - from, gap = e, stub = aim(k, lathe(k, [[0, 0], [neck, 0], [neck, z - 2 * t - gap], [lid, z - 2 * t - gap, e], [lid, z - t - gap, e], [lid - gap, z - t - gap], [lid - gap, z - t], [lid, z - t, e], [lid, z, e], [0, z]], HAND), at(from), d);
    // its studs go through cover and flange, with a nut on both sides
    const pitch = (neck + lid) / 2, flats = (lid - neck) / 2, nuts = aim(k, k.merge(bolts(k, SMALL, pitch, 0, flats, t * 2 / 3), bolts(k, SMALL, pitch, -2 * t - gap, flats, t * 2 / 3, { down: true }), around(k, k.translate(k.cylinder(flats / 3, t * 3 + gap, { segments: SMALL - 4 }), [pitch, 0, -2 * t - gap]), SMALL)), at(Rb + out), d);
    // the welds round and along the barrel, the pads, two lugs to lift it by, the nameplate on its bracket
    const [wide, proud] = c.arr("dress.bead") as Vec2, courses = c.arr("dress.courses") as Vec3, turns = c.arr("dress.seams") as Vec2, sunk = c.p("shell.heads") / 6, middle: Vec3 = [0, 0, H];
    const welds = k.merge(girths(k, courses.map((h): Vec2 => [Rs, h]), wide, proud, AROUND), seams(k, Rs, turns.map((a, i) => [a, courses[i]!, courses[i + 1]!] as const), wide, proud));
    const [more, padT] = c.arr("dress.pad") as Vec2, [tapR, tapT] = c.arr("dress.tap_pad") as Vec2, [topR, topT] = c.arr("dress.top_pad") as Vec2, [wideL, high, eye, thick, under] = c.arr("dress.lug") as [number, number, number, number, number];
    const pad = (r0: number, r1: number, t: number, out: Vec3) => aim(k, ballPad(k, { ball: Rb, r0, r1, thick: t, edge: t / 3, sunk, seg: HAND }), middle, out);
    const taps = (c.arr("gauge.taps") as Vec2).map((h) => wallPad(k, { wall: Rs, turn: c.p("gauge.turn"), z: h, r0: (c.arr("gauge.pipe") as Vec2)[0] + 3 * c.p("fits.gap"), r1: tapR, thick: tapT, edge: tapT / 3, sunk, seg: HAND / 2 }));
    const lugs = (c.arr("dress.lug_turns") as number[]).flatMap((a) => { const out = onHead(a, c.p("dress.lug_up")); return [pad(thick / 2, under, topT, out), stand(k, padEye(k, wideL, high, eye, thick, sunk), [out[0] * Rb, out[1] * Rb, H + out[2] * Rb], out, a)]; });
    const [pw, ph, pt, off] = c.arr("dress.plate") as [number, number, number, number], pa = c.p("dress.plate_turn"), pz = c.p("dress.plate_up"), sign = roundPlate(k, Rs + off, pa, pw, ph, pt, c.p("dress.plate_rows")), hold = [-1, 1].map((s) => { const a = pa + s * pw / Rs / 3, w = ph / 12 / Rs; return arcBlock(Rs - sunk, Rs + off + pt / 4, pz - ph / 3, pz + ph / 3, a - w, a + w, 1); });
    return [k.part("tank_paint", body, stub, welds, pad(neck - e, neck + more, padT, d), pad(to - e, topR, topT, Z), ...taps, ...lugs, ...hold), k.part("fastener", nuts), k.part("bead_white", k.translate(sign.body, [0, 0, pz])), k.part("instrument", k.translate(sign.small, [0, 0, pz]))];
  },
  C_skirt(c) {
    const k = c.kit, [Ro, Ri] = c.arr("skirt.shell") as Vec2, [lo, hi] = c.arr("skirt.door") as Vec2, w = c.p("skirt.door_half"), [Fo, Fi, t] = c.arr("skirt.foot") as Vec3, floor = -c.p("ground.below"), [pitch, flats, high] = c.arr("skirt.anchor") as Vec3, z0 = floor + t, z1 = -c.p("shell.land") - c.p("fits.gap");
    const doors = [0, Math.PI], shell = casing(AROUND, 1, [[Ri, z0], [Ri, z1]], [[Ro, z0], [Ro, z1]], doors.map((a): Window => [a, w, lo, hi]));
    // the bolts pull on chairs, which hand their pull to the skirt; round each opening a frame, on the facet its edge falls on
    const n = c.p("skirt.anchors"), [out, tall, plate, apart] = c.arr("skirt.chair") as [number, number, number, number], [rim, far] = c.arr("skirt.frame") as Vec2, sunk = (Ro - Ri) / 3, facet = TAU / AROUND, half = Math.round(w / facet) * facet;
    const { chairs, bolts: held } = boltChairs(k, { n, start: TAU / n / 2, r: Ro, out, high: tall, thick: plate, apart, at: pitch, flats, nut: high, sunk }), frames = doors.map((turn) => openingFrame(k, { turn, half, z0: lo, z1: hi, rim, r0: Ri + sunk, r1: Ro + far }));
    return [k.part("skirt_paint", shell, ringOf(k, Fi, Fo, floor, z0 - c.p("fits.gap") / 2, AROUND, c.p("fits.edge")), k.translate(chairs, [0, 0, z0]), ...frames), k.part("fastener", k.translate(held, [0, 0, z0]))];
  },
  /** From the neck on top to the left and down, with its hand valve. */
  C_nitrogen_line(c) {
    const k = c.kit, [ro, ri, bend] = c.arr("gas_line.pipe") as Vec3, [x, high, low] = c.arr("gas_line.nitrogen") as Vec3, top = c.arr("shell.top")[2]! + c.p("fits.gap"), [r, long, wheel, thick, up] = c.arr("gas_line.valve") as [number, number, number, number, number], mid = x / 2;
    const [, , ft, fn] = c.arr("gas_line.flange") as [number, number, number, number], [arm, rt, round] = c.arr("gas_line.tee") as Vec3, [cell, fine] = c.arr("gas_line.tee_fine") as Vec2, g = c.p("fits.gap"), run = k.merge(pipe(k, [[0, 0, top], [0, 0, high - arm - g]], ro, ri, SMALL), pipe(k, bends([[-arm - g, 0, high], [x, 0, high], [x, 0, low + ft + fn]], bend), ro, ri, SMALL));
    // the tee on the riser: one body, bored three ways
    const tee = k.translate(solidOf(k, cut(join(round, rod([-arm, 0, 0], [arm, 0, 0], rt), rod([0, 0, -arm], [0, 0, 0], rt)), 0, rod([-arm * 2, 0, 0], [arm * 2, 0, 0], ri), rod([0, 0, -arm * 2], [0, 0, 0], ri)), { min: [-arm, -rt, -arm], max: [arm, rt, rt], cell, fine, crease: 40 }), [0, 0, high]);
    const body = k.translate(k.rotate(lathe(k, [[ro + c.p("fits.gap") / 2, -long / 2], [r, -long / 2, thick / 2], [r, long / 2, thick / 2], [ro + c.p("fits.gap") / 2, long / 2]], SMALL * 2), [0, 1, 0], Math.PI / 2), [mid, 0, high]);
    const [rw, bar, dish, hub, tall, grip] = c.arr("gas_line.wheel") as [number, number, number, number, number, number], hand = handWheel(k, { r: rw, bar, dish, hub, high: tall, bore: ri / 3, spokes: 4, grip });
    const bonnet = k.translate(lathe(k, [[0, 0], [r * 2 / 3, 0], [r * 2 / 3, thick, thick / 4], [ro, thick], [ro, (up - r) / 2, thick / 4], [ri / 2, (up - r) / 2], [ri / 2, up - r + tall], [0, up - r + tall]], SMALL * 2), [mid, 0, high + r - thick / 2]);
    return [k.part("stainless", run, tee, body, bonnet, smallFlange(c, [x, 0, low], [0, 0, -1])), k.part("valve_paint", k.translate(hand.body, [mid, 0, high + up - thick / 2])), k.part("fastener", k.translate(hand.small, [mid, 0, high + up - thick / 2]))];
  },
  C_relief_valve(c) {
    const k = c.kit, [ro, ri] = c.arr("gas_line.pipe") as Vec3, high = c.arr("gas_line.nitrogen")[1]!, [x, r, rs, h, whole] = c.arr("gas_line.relief") as [number, number, number, number, number], g = c.p("fits.gap"), e = c.p("fits.edge");
    // a branch to the right from the tee, and the valve standing on its end; its outlet looks away from the cut
    const arm = c.arr("gas_line.tee")[0]!, branch = k.rotate(ringOf(k, ri, ro, 0, x - arm - r, SMALL), [0, 1, 0], Math.PI / 2), t = e * 3, slim = (r + rs) / 2, top = whole - h / 2, cap = top - rs;
    // body, the joint of the spring housing with its bolts, the housing, the cap over the setting screw
    const body = lathe(k, [[0, -h / 2], [slim, -h / 2, e], [r, -h / 4, e * 2], [r, h / 4, e * 2], [slim, h / 2 - t], [r, h / 2 - t, e / 2], [r, h / 2, e / 2], [r - e / 2, h / 2], [r - e / 2, h / 2 + e / 4], [r, h / 2 + e / 4], [r, h / 2 + t, e / 2], [rs, h / 2 + t + e], [rs, cap, e], [rs / 2, cap + e], [rs / 2, top, e], [0, top]], SMALL * 2);
    const [, , ft, fn] = c.arr("gas_line.flange") as [number, number, number, number], from = r - e * 2, stub = aim(k, ringOf(k, ri, ro, 0, r + ft, SMALL), [0, from, 0], [0, 1, 0]), end = from + r + ft * 2 + fn, screws = k.translate(bolts(k, SMALL / 2, (r + rs) / 2, 0, t, t * 2 / 3, { start: TAU / SMALL }), [0, 0, h / 2 + t]);
    return [k.part("stainless", k.translate(branch, [arm + g, 0, high]), smallFlange(c, [x, end, high], [0, 1, 0]), k.translate(stub, [x, 0, high])), k.part("valve_paint", k.translate(body, [x, 0, high])), k.part("fastener", k.translate(screws, [x, 0, high]))];
  },
  C_level_lines(c) {
    const k = c.kit, a = c.p("gauge.turn"), wall = c.p("shell.inside") / 2 + c.p("shell.wall"), taps = c.arr("gauge.taps") as Vec2, [ro, ri, near, far] = c.arr("gauge.pipe") as [number, number, number, number], [w, d, h, top] = c.arr("gauge.box") as [number, number, number, number], g = c.p("fits.gap"), floor = -c.p("ground.below");
    const tube = (z: number, out: number) => pipe(k, bends([[wall + g, 0, z], [wall + out, 0, z], [wall + out, 0, top + g]], ro * 4), ro, ri, SMALL), mid = wall + (near + far) / 2, e = c.p("fits.edge");
    // a shut-off valve at each tap, clips to the wall, and the plate its post stands on
    const [rv, lv, hv, wv] = c.arr("gauge.valve") as [number, number, number, number], from = wall + (c.arr("dress.tap_pad") as Vec2)[1] + g, valves = taps.map((z) => { const v = rootValve(k, { pipe: ro - g, r: rv, long: lv, high: hv, wheel: wv }); return [v.body, v.small].map((m) => k.translate(m, [from, 0, z])); });
    const [tall, thin] = c.arr("gauge.clip") as Vec2, clips = (c.arr("gauge.clips") as number[]).flatMap((z) => [near, far].filter((out) => out === far || z < taps[0]).map((out) => k.translate(wallClip(k, { wall: wall + g, at: wall + out, r: ro - g / 2, high: tall, thick: thin, sunk: 0 }), [0, 0, z])));
    const [side, tf, flats, up, off] = c.arr("gauge.foot") as [number, number, number, number, number], post = k.translate(k.cylinder(ro * 2, top - h - floor - g, { segments: SMALL }), [mid, 0, floor]), foot = k.translate(k.box(side, side, tf, { bevel: tf / 4 }), [mid + off, 0, floor]);
    const held = [1, -1].flatMap((sx) => [1, -1].map((sy) => k.translate(holdDown(k, flats, up), [mid + off + sx * side / 3, sy * side / 3, floor + tf])));
    return [k.part("stainless", k.rotate(k.merge(tube(taps[0], near), tube(taps[1], far), ...clips, ...valves.map((v) => v[0]!)), Z, a)), k.part("instrument", k.rotate(k.merge(k.translate(k.box(d, w, h, { bevel: e * 2 }), [mid, 0, top - h]), post, foot), Z, a)), k.part("fastener", k.rotate(k.merge(...held), Z, a)), k.part("valve_paint", k.rotate(k.merge(...valves.map((v) => v[1]!)), Z, a))];
  },
  /** Drawn at level nothing; the joint lifts it to where the water stands. */
  C_level_arrow(c) {
    const k = c.kit, [long, high, thick, tip] = c.arr("water.arrow") as [number, number, number, number], h = high / 2, neck = tip + long / 2;
    return k.part("arrow_blue", k.translate(k.rotate(k.extrude([[-tip, 0], [-neck, h], [-neck, h / 2], [-tip - long, h / 2], [-tip - long, -h / 2], [-neck, -h / 2], [-neck, -h]], thick, { bevel: thick / 8 }), X, Math.PI / 2), [0, thick / 2, 0]));
  },
  ...Object.fromEntries(Array.from({ length: 18 }, (_, i) => [`C_slice_${i + 1}`, slice(i + 1)])),
};
