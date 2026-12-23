// The tank, what carries it and what stands on it, and its water in slices behind the cut. Sizes are in params/tank.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, aim, bends, bolts, pipe, ringOf, turned } from "../../../generator/skin.ts";
import { type Window, casing } from "../../../generator/lattice.ts";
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

export const components: GroupModule["components"] = {
  C_floor(c) { const k = c.kit, [x0, x1, y, t] = c.arr("ground.slab") as [number, number, number, number]; return k.part("concrete", k.translate(k.box(x1 - x0, 2 * y, t, { bevel: c.p("fits.edge") }), [(x0 + x1) / 2, 0, -c.p("ground.below") - t])); },
  C_tank(c) {
    const k = c.kit, R = c.p("shell.inside") / 2, H = c.p("shell.straight"), Rb = R + c.p("shell.heads"), Rs = R + c.p("shell.wall"), land = c.p("shell.land"), e = c.p("fits.edge"), bore = c.arr("line.pipe")[1]! / 2, [ro, low] = c.arr("shell.outlet") as Vec2, [to, ti, top] = c.arr("shell.top") as Vec3;
    const on = Math.sqrt(Rb * Rb - land * land), body = turned(k, [[bore, low], [ro, low], ...ball(Rb, -1, 0, ro, on), [Rs, -land], [Rs, H + land], ...ball(Rb, 1, H, to, on).reverse(), [to, top], [ti, top], ...ball(R, 1, H, ti, R), ...ball(R, -1, 0, bore, R).reverse()], AROUND);
    // the manway at the back, a closed stub sunk into the ball: it is not opened here
    const [neck, lid, out, t] = c.arr("shell.manway") as [number, number, number, number], [round, up] = c.arr("shell.manway_place") as Vec2, d: Vec3 = [Math.cos(up) * Math.cos(round), Math.cos(up) * Math.sin(round), Math.sin(up)], at = (r: number): Vec3 => [d[0] * r, d[1] * r, H + d[2] * r];
    const from = Math.sqrt(Rb * Rb - neck * neck) - e, stub = aim(k, lathe(k, [[0, 0], [neck, 0], [neck, Rb + out - from - t], [lid, Rb + out - from - t, e], [lid, Rb + out - from, e], [0, Rb + out - from]], HAND), at(from), d), nuts = aim(k, bolts(k, SMALL, (neck + lid) / 2, 0, (lid - neck) * 0.5, t), at(Rb + out), d);
    return k.part("tank_paint", body, stub, nuts);
  },
  C_skirt(c) {
    const k = c.kit, [Ro, Ri] = c.arr("skirt.shell") as Vec2, [lo, hi] = c.arr("skirt.door") as Vec2, w = c.p("skirt.door_half"), [Fo, Fi, t] = c.arr("skirt.foot") as Vec3, floor = -c.p("ground.below"), [pitch, flats, high] = c.arr("skirt.anchor") as Vec3, z0 = floor + t, z1 = -c.p("shell.land") - c.p("fits.gap");
    const shell = casing(AROUND, 1, [[Ri, z0], [Ri, z1]], [[Ro, z0], [Ro, z1]], [0, Math.PI].map((a): Window => [a, w, lo, hi]));
    return [k.part("skirt_paint", shell, ringOf(k, Fi, Fo, floor, z0 - c.p("fits.gap") / 2, AROUND, c.p("fits.edge"))), k.part("fastener", k.translate(bolts(k, c.p("skirt.anchors"), pitch, 0, flats, high, { start: TAU / SMALL / 2 }), [0, 0, z0]))];
  },
  /** From the neck on top to the left and down, with its hand valve. */
  C_nitrogen_line(c) {
    const k = c.kit, [ro, ri, bend] = c.arr("gas_line.pipe") as Vec3, [x, high, low] = c.arr("gas_line.nitrogen") as Vec3, top = c.arr("shell.top")[2]! + c.p("fits.gap"), [r, long, wheel, thick, up] = c.arr("gas_line.valve") as [number, number, number, number, number], mid = x / 2;
    const run = pipe(k, bends([[0, 0, top], [0, 0, high], [x, 0, high], [x, 0, low]], bend), ro, ri, SMALL);
    const body = k.translate(k.rotate(lathe(k, [[ro + c.p("fits.gap") / 2, -long / 2], [r, -long / 2, thick / 2], [r, long / 2, thick / 2], [ro + c.p("fits.gap") / 2, long / 2]], SMALL * 2), [0, 1, 0], Math.PI / 2), [mid, 0, high]);
    const spindle = k.translate(k.cylinder(ri / 2, up - r, { segments: SMALL }), [mid, 0, high + r - c.p("fits.gap")]), hand = k.translate(ringOf(k, wheel - thick * 2, wheel, -thick / 2, thick / 2, SMALL * 2), [mid, 0, high + up]), spoke = k.translate(k.box(2 * wheel - thick, thick, thick / 2), [mid, 0, high + up - thick / 4]);
    return [k.part("stainless", run, body), k.part("valve_paint", k.merge(spindle, hand, spoke))];
  },
  C_relief_valve(c) {
    const k = c.kit, [ro, ri] = c.arr("gas_line.pipe") as Vec3, high = c.arr("gas_line.nitrogen")[1]!, [x, r, rs, h, whole] = c.arr("gas_line.relief") as [number, number, number, number, number], g = c.p("fits.gap"), e = c.p("fits.edge");
    // a branch to the right, and the valve standing on its end; its outlet looks away from the cut
    const branch = k.rotate(ringOf(k, ri, ro, 0, x - ro - r, SMALL), [0, 1, 0], Math.PI / 2), body = lathe(k, [[0, -h / 2], [r, -h / 2, e], [r, h / 2, e], [rs, h / 2 + e], [rs, whole - h / 2 - rs, e], [rs / 2, whole - h / 2 - rs], [rs / 2, whole - h / 2, e], [0, whole - h / 2]], SMALL * 2), outlet = aim(k, k.cylinder(ro + ro / 2, r * 2, { segments: SMALL }), [0, r - g, 0], [0, 1, 0]);
    return [k.part("stainless", k.translate(branch, [ro + g, 0, high])), k.part("valve_paint", k.translate(k.merge(body, outlet), [x, 0, high]))];
  },
  C_level_lines(c) {
    const k = c.kit, a = c.p("gauge.turn"), wall = c.p("shell.inside") / 2 + c.p("shell.wall"), taps = c.arr("gauge.taps") as Vec2, [ro, ri, near, far] = c.arr("gauge.pipe") as [number, number, number, number], [w, d, h, top] = c.arr("gauge.box") as [number, number, number, number], g = c.p("fits.gap"), floor = -c.p("ground.below");
    const tube = (z: number, out: number) => pipe(k, bends([[wall + g, 0, z], [wall + out, 0, z], [wall + out, 0, top + g]], ro * 4), ro, ri, SMALL / 2), mid = wall + (near + far) / 2;
    return [k.part("stainless", k.rotate(k.merge(tube(taps[0], near), tube(taps[1], far)), Z, a)), k.part("instrument", k.rotate(k.merge(k.translate(k.box(d, w, h, { bevel: c.p("fits.edge") }), [mid, 0, top - h]), k.translate(k.cylinder(ro * 2, top - h - floor - g, { segments: SMALL }), [mid, 0, floor])), Z, a))];
  },
  /** Drawn at level nothing; the joint lifts it to where the water stands. */
  C_level_arrow(c) {
    const k = c.kit, [long, high, thick, tip] = c.arr("water.arrow") as [number, number, number, number], h = high / 2, neck = tip + long / 2;
    return k.part("arrow_blue", k.translate(k.rotate(k.extrude([[-tip, 0], [-neck, h], [-neck, h / 2], [-tip - long, h / 2], [-tip - long, -h / 2], [-neck, -h / 2], [-neck, -h]], thick, { bevel: thick / 8 }), X, Math.PI / 2), [0, thick / 2, 0]));
  },
  ...Object.fromEntries(Array.from({ length: 18 }, (_, i) => [`C_slice_${i + 1}`, slice(i + 1)])),
};
