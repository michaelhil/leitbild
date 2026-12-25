// What stands round the station, behind the cut (Y above 0): a slice of the lid, the lead that stands still, the breaks, beads that go with the lead through the doser; and the foot of the
// sensor drawn larger, with a meter for its voltage. Nothing here is a part of the station. Sizes: params/around.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU } from "../../../generator/skin.ts";
import { aside, back, bar, behind, BIG, cutEdge, plate, slab, SMALL, upright, wall, word } from "./lib/shapes.ts";

/** A line on an upright face, from point to point, `t` thick, from one depth to another. */
const line = (c: Ctx, a: Vec2, b: Vec2, t: number, y0: number, y1: number): Mesh => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n: Vec2 = [-(b[1] - a[1]) / l * t / 2, (b[0] - a[0]) / l * t / 2]; return upright(c.kit, [[a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]], [b[0] + n[0], b[1] + n[1]], [a[0] + n[0], a[1] + n[1]]], y0, y1); };
const round = (r: number, n = BIG): Vec2[] => Array.from({ length: n }, (_, i): Vec2 => [r * Math.cos(i / n * TAU), r * Math.sin(i / n * TAU)]);
/** Columns of beads beside the axis of the doser: [x, y, lowest, highest]. */
const beads = (c: Ctx, columns: number[][]): Mesh[] => { const step = c.p("beads.step"), one = c.kit.sphere(c.p("beads.size"), { segments: SMALL / 2 }); return columns.flatMap(([x, y, z0, z1]) => Array.from({ length: Math.floor((z1! - z0!) / step) + 1 }, (_, i) => c.kit.translate(one, [x!, y!, z0! + i * step]))); };

export const components: GroupModule["components"] = {
  C_lid(c) {
    const k = c.kit, [x, y, z0, z1] = c.arr("lid.slab") as number[], [low, high] = c.arr("lid.insulation") as Vec2, edge = cutEdge([[x!, 0], [x!, y!], [-x!, y!], [-x!, 0]], [[0, c.p("lid.bore")]]);
    return [k.part("lid_steel", ...behind(c, plate(k, edge, z0!, z1!))), k.part("insulation", ...behind(c, plate(k, edge, low, high)))];
  },
  C_lead(c) {
    const k = c.kit, [x, y0, y1] = c.arr("lead.sheet") as Vec3, level = c.p("lead.level"), g = c.p("look.gap"), [low] = c.arr("lid.insulation") as Vec2;
    return [k.part("lead_warm", slab(k, [-x, y0, c.p("lead.low")], [x, y1, level])), k.part("gas_pale", slab(k, [-x, y0, level + g], [x, y1, low - g]))];
  },
  C_breaks(c) {
    const k = c.kit, [di, dout, gi, gout, high] = c.arr("breaks.ring") as number[], [h, long, t, out] = c.arr("breaks.zigzag") as number[], [x, y] = c.arr("lead.sheet") as Vec2, [wx, step] = c.arr("breaks.words") as Vec2, ink: Mesh[] = [], pale: Mesh[] = [];
    (c.arr("breaks.at") as Vec2).forEach((z, i) => {
      pale.push(...behind(c, ...aside(k, c.p("plan.doser"), wall(k, di!, dout!, z - high! / 2, z + high! / 2)), ...aside(k, c.p("plan.sensor"), wall(k, gi!, gout!, z - high! / 2, z + high! / 2))));
      const n = Math.floor(2 * x / long!), at = (j: number): Vec2 => [-x + j * 2 * x / n, z + (j % 2 ? h! : -h!)];
      for (let j = 0; j < n; j++) ink.push(line(c, at(j), at(j + 1), t!, y - out!, y));
      ink.push(...[i ? "0.8 M" : "0.6 M", "LEFT", "OUT"].flatMap((s, j) => word(c, s, wx, y, z - (j + 4 / 5) * step, c.p("letters.names"))));
    });
    return [k.part("name_plate", ...pale), k.part("ink", ...ink)];
  },
  C_beads: (c) => c.kit.part("bead", ...aside(c.kit, c.p("plan.doser"), ...beads(c, c.arr("beads.columns") as number[][]))),
  C_beads_high: (c) => c.kit.part("bead", ...beads(c, c.arr("beads.high") as number[][])),
  C_foot_large(c) {
    // made in its true size round the tip, heights from there, and then made larger
    const k = c.kit, n = c.p("large.times"), big = (...m: Mesh[]) => m.map((x) => ({ ...x, positions: x.positions.map((v) => v * n) })), [x, z0, z1, t, deep] = c.arr("large.frame") as number[], [w0, w1] = c.arr("large.wall") as Vec2, g = c.p("look.gap");
    const [si, so, s0, s1] = c.arr("large.sheath") as number[], [pr, p0, p1] = c.arr("large.plug") as Vec3, [ci, co, foot, top] = c.arr("large.ceramic") as number[], [m0, m1] = c.arr("large.metal") as Vec2, [o0, o1] = c.arr("large.oxide") as Vec2, [wr, a, b] = c.arr("large.wire") as Vec3, inner = ci! - g / n;
    const [lx, lz, lt, ly] = c.arr("large.lines") as number[], [ax, az] = c.arr("large.at") as Vec2, from: Vec2 = [lx! - ax, lz! - az], frame = [slab(k, [-x!, 0, z0!], [x!, deep!, z0! + t!]), slab(k, [-x!, 0, z1! - t!], [x!, deep!, z1!]), slab(k, [-x!, 0, z0! + t!], [t! - x!, deep!, z1! - t!]), slab(k, [x! - t!, 0, z0! + t!], [x!, deep!, z1! - t!])];
    const around = (r0: number, h0: number, h1: number) => back(k, [[r0, h0], [inner, h0], [inner, h1], [r0, h1]]);
    return [k.part("lead_warm", slab(k, [-x! + t!, w0, z0! + t!], [x! - t!, w1, z1! - t!])), k.part("sheath_steel", ...behind(c, ...big(wall(k, si!, so!, s0!, s1!), wall(k, pr, si! - g / n, p0, p1)))),
      k.part("ceramic", ...behind(c, ...big(back(k, [[0, 0], [co! - foot!, 0], [co!, foot!], [co!, top!], [ci!, top!], [ci!, foot!], [0, foot!]])))), k.part("bismuth", ...behind(c, ...big(around(0, m0, a), around(wr + g / n, a, m1)))),
      k.part("bismuth_oxide", ...behind(c, ...big(around(wr + g / n, o0, o1)))), k.part("wire_grey", ...behind(c, ...big(back(k, [[0, a + g / n], [wr, a + g / n], [wr, b], [0, b]], SMALL)))),
      k.part("ink", ...frame, line(c, from, [-x!, z0! + t!], lt!, ly!, ly! + lt!), line(c, from, [-x!, z1! - t!], lt!, ly!, ly! + lt!), ...word(c, "6 X LARGER", 0, deep!, c.p("large.words"), c.p("letters.names")))];
  },
  C_meter(c) {
    const k = c.kit, [r, y0, y1, rim] = c.arr("meter.dial") as number[], [a, b, t] = c.arr("meter.marks") as Vec3, sweep = c.p("meter.sweep"), far = c.p("meter.numbers"), size = c.p("letters.small"), [wr, apart, deep] = c.arr("meter.wires") as Vec3;
    const at = (i: number, q: number): Vec2 => { const w = sweep * (i / 5 - 1 / 2); return [q * Math.sin(w), q * Math.cos(w)]; }, edge = (from: number, to: number) => wall(k, r! - rim!, r!, 0, y1!, BIG / 2, from, to);
    // two wires go down to the frame round the foot of the sensor: one stands over its wire, the other over its steel
    const [, , top] = c.arr("large.frame") as Vec3, down = (c.arr("large.at") as Vec2)[1] - (c.arr("meter.at") as Vec2)[1] + top + c.p("look.gap"), wire = (x: number) => bar(k, wr, down, -Math.sqrt(r! ** 2 - x ** 2) - c.p("look.edge"), [x, deep], SMALL / 2);
    return [k.part("name_plate", upright(k, round(r! - rim! - c.p("look.gap")), y0!, y1!)), k.part("box_paint", ...behind(c, k.translate(k.rotate(k.merge([edge(0, TAU / 2), edge(TAU / 2, TAU)]), [1, 0, 0], TAU / 4), [0, y1!, 0]))),
      k.part("ink", ...Array.from({ length: 6 }, (_, i) => line(c, at(i, a), at(i, b), t, y0! - t, y0!)), ...["0", "100", "200", "300", "400", "500"].flatMap((s, i) => word(c, s, at(i, far)[0], y0!, at(i, far)[1], size * 3 / 5)), ...word(c, "MILLIVOLT", 0, y0!, c.p("meter.words"), size)),
      k.part("cable_black", wire(0), wire(apart))];
  },
  C_needle(c) {
    const k = c.kit, [w, long, y0, y1] = c.arr("meter.needle") as number[], turn = -c.p("meter.sweep") / 2, point = ([x, z]: Vec2): Vec2 => [x * Math.cos(turn) + z * Math.sin(turn), z * Math.cos(turn) - x * Math.sin(turn)];
    return k.part("heater_red", upright(k, ([[-w!, -4 * w!], [w!, -4 * w!], [w! / 4, long!], [-w! / 4, long!]] as Vec2[]).map(point), y0!, y1!), upright(k, round(3 * w!, SMALL), y0! - w! / 2, y0! - c.p("look.gap")));
  },
};
