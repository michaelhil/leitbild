// The pump: six impellers in line in a casing split at the height of the shaft, its bearings, gauge, oil cooler and return pipe; and the frame all stands on. Sizes from params/pump.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { type Field, block, cut, join, rod, slab, solidOf, within } from "../../../generator/field.ts";
import { TAU, aim, around, bends, pipe, turned } from "../../../generator/skin.ts";
import { FRONT, Y, Z, alongX, any, band, bothSides, drum, lathe, roundX, screwHoles, screws, turnX, upper } from "./lib/shapes.ts";
import { caps, housings } from "./lib/bearings.ts";
import { bar, gusset, holdDown, neckFlange } from "../../../generator/machine-dress.ts";

const nums = (c: Ctx, key: string) => c.arr(key) as number[], pairs = (c: Ctx, key: string) => c.arr(key) as unknown as Vec2[], points = (c: Ctx, key: string) => c.arr(key) as unknown as Vec3[];
/** Where the impellers stand along the shaft. */
const stages = (c: Ctx) => { const [first, pitch] = nums(c, "stage.first") as Vec2; return Array.from({ length: c.p("stage.count") }, (_, i) => first + i * pitch); };
/** The metal of the casing, both halves in one: walls between the impellers, and round the edge of each wall the way back to the middle. */
function casing(c: Ctx): Field {
  const outline = pairs(c, "pump.outline"), x0 = outline[0]![1], x1 = outline.at(-1)![1], [hub, bore, drumR] = nums(c, "pump.bores") as [number, number, number], [ir, i0, i1, i2] = nums(c, "pump.inlet") as [number, number, number, number], [or, o0, o1] = nums(c, "pump.outlet") as [number, number, number], [dr, d0, d1] = nums(c, "pump.drum_room") as [number, number, number];
  const [ft, fy, fn, fx] = nums(c, "pump.flange") as [number, number, number, number], [sx, sz, sb, so, sy, sf, st] = nums(c, "pump.suction") as [number, number, number, number, number, number, number], [px, pz, pb, po, py, pf, pt] = nums(c, "pump.discharge") as [number, number, number, number, number, number, number], [fw, fz] = nums(c, "pump.feet_size") as Vec2, [by, br, bt, bb] = nums(c, "pump.bosses") as [number, number, number, number];
  const [e, big, fil] = c.arr("fits.edge") as unknown as [number, number, number], xs = stages(c), [cr, c0, c1] = nums(c, "stage.cavity") as [number, number, number], [g0, g1, gx0, gx1] = nums(c, "stage.gutter") as [number, number, number, number], [b0, bx0, bx1] = nums(c, "stage.back") as [number, number, number], [er, ex] = nums(c, "stage.eye") as Vec2, [vt, vr] = nums(c, "stage.vane") as Vec2, vanes = c.p("stage.vane_count");
  const plan: Vec2[] = [[x0, -fy], [fx, -fy], [x1, -fn], [x1, fn], [fx, fy], [x0, fy]];
  const out = join(fil / 2, turnX(outline), slab(plan, 2, -ft, ft, e), rod([sx, 0, sz], [sx, sy, sz], so), rod([sx, sy - st, sz], [sx, sy, sz], sf, e), rod([px, 0, pz], [px, py, pz], po), rod([px, py + pt, pz], [px, py, pz], pf, e), rod([px, by, bb], [px, by, bt], br), ...pairs(c, "pump.feet").map(([a, b]) => block([a, -fw, fz], [b, fw, sz], big)));
  const wall = roundX((_x, y, z) => Math.max(Math.abs(z) - vt / 2, vr - y), vanes, Math.PI / vanes);
  const water = any([drum(hub, i0, o1), drum(ir, i0, i1), drum(er, i1 - e, i2), band(0, or, o0, o1), drum(dr, d0, d1), drum(drumR, o1 - e, d0 + e), drum(bore, x0 - fil, x1 + fil),
    ...xs.map((x) => drum(cr, x + c0, x + c1)), ...xs.slice(0, -1).flatMap((x) => [band(g0, g1, x + gx0, x + gx1), cut(band(b0, g1, x + bx0, x + bx1), 0, wall), drum(er, x + bx0 + e, x + ex)])]);
  const [n, hs, rs, hd, rd] = [c.p("pump.hole_count"), ...nums(c, "pump.holes")] as [number, number, number, number, number], holes = (x: number, z: number, r: number, h: number, y0: number, y1: number) => Array.from({ length: n }, (_, i) => { const a = ((i + 1 / 2) / n) * TAU; return rod([x + r * Math.cos(a), y0, z + r * Math.sin(a)], [x + r * Math.cos(a), y1, z + r * Math.sin(a)], h); });
  const [r, , , deep] = nums(c, "pump.bolt") as [number, number, number, number];
  return cut(out, 0, water, rod([sx, 0, sz], [sx, sy + e, sz], sb), rod([px, 0, pz], [px, py - e, pz], pb), ...holes(sx, sz, hs, rs, sy - st - e, sy + e), ...holes(px, pz, hd, rd, py - e, py + pt + e), screwHoles(bothSides(pairs(c, "pump.bolts")), r + (c.arr("fits.play")[2] as number), -deep - e, ft + e));
}
const casingHalf = (c: Ctx, up: boolean) => {
  const outline = pairs(c, "pump.outline"), x0 = outline[0]![1], x1 = outline.at(-1)![1], R = Math.max(...outline.map((p) => p[0])), fy = nums(c, "pump.flange")[1]!, [cell, fine] = nums(c, "pump.cell") as Vec2, edge = fy + (c.arr("fits.edge")[1] as number), s = nums(c, "pump.suction"), d = nums(c, "pump.discharge");
  // beyond the flange the two nozzles belong to the lower half in one piece
  const below: Field = (_x, y, z) => Math.min(z, edge - Math.abs(y));
  return solidOf(c.kit, within(0, casing(c), up ? (x, y, z) => Math.max(upper(x, y, z), Math.abs(y) - edge) : below), up ? { min: [x0, -fy, 0], max: [x1, fy, R], cell, fine } : { min: [Math.min(x0, s[0]! - s[5]!), d[4]!, nums(c, "pump.feet_size")[1]!], max: [x1, s[4]!, s[1]! + s[5]!], cell, fine });
};

export const components: GroupModule["components"] = {
  C_pump_casing_lower: (c) => c.kit.part("pump_paint", casingHalf(c, false)),
  C_pump_casing_upper: (c) => c.kit.part("pump_paint", casingHalf(c, true)),
  C_pump_bolts(c) { const [r, flats, h, deep] = nums(c, "pump.bolt") as [number, number, number, number]; return c.kit.part("fastener", screws(c.kit, bothSides(pairs(c, "pump.bolts")), [r, flats, h], -deep, nums(c, "pump.flange")[0]!, nums(c, "fits.facets")[2]!)); },
  C_pump_rotor(c) {
    const k = c.kit, seg = nums(c, "fits.facets")[1]!, R = c.p("stage.impeller") / 2, [r0, r1, t, b0, b1] = nums(c, "stage.blade") as [number, number, number, number, number], sweep = c.p("stage.blade_sweep"), n = c.p("stage.blade_count"), steps = nums(c, "fits.facets")[3]! / 2;
    // a blade runs backward from the eye to the rim; drawn flat, then pushed along the shaft
    const line = Array.from({ length: steps + 1 }, (_, i) => { const q = i / steps, r = r0 + (r1 - r0) * q, a = -sweep * q; return [r * Math.cos(a), r * Math.sin(a)] as Vec2; });
    const side = (s: number) => line.map(([x, y], i): Vec2 => { const a = line[Math.max(0, i - 1)]!, b = line[Math.min(steps, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [x - (s * t / 2) * (b[1] - a[1]) / l, y + (s * t / 2) * (b[0] - a[0]) / l]; });
    const blades = around(k, k.extrude([...side(-1), ...side(1).reverse()], b1 - b0), n), wheel = k.merge(k.translate(alongX(k, blades), [b0, 0, 0]), lathe(k, pairs(c, "stage.shroud"), seg), lathe(k, pairs(c, "stage.disc").map(([r, x]): Vec2 => [Math.min(r, R), x]), seg));
    return k.part("impeller_steel", lathe(k, pairs(c, "pump.shaft"), seg), stages(c).map((x) => k.translate(wheel, [x, 0, 0])));
  },
  C_pump_bearing_housings: (c) => housings(c, nums(c, "bearing.pump"), "pump_paint"),
  C_pump_bearing_caps: (c) => caps(c, nums(c, "bearing.pump"), "pump_paint"),
  C_discharge_gauge(c) {
    const k = c.kit, x = nums(c, "pump.discharge")[0]!, [y, , z0] = nums(c, "pump.bosses") as [number, number, number], [r, top] = nums(c, "gauge.stem") as Vec2, [R, z, deep, face, out] = nums(c, "gauge.dial") as [number, number, number, number, number], [long, w] = nums(c, "gauge.pointer") as Vec2, seg = nums(c, "fits.facets")[1]!, front = y - deep / 2;
    const box = aim(k, turned(k, [[0, 0], [R, 0], [R, deep], [face, deep], [face, deep - out], [0, deep - out]], seg), [x, y + deep / 2, z], FRONT);
    const hand = k.translate(k.rotate(k.translate(k.box(w, out / 2, long), [0, 0, -long / 4]), Y, c.p("gauge.pointer_angle")), [x, front + out / 4, z]);
    return [k.part("bright_steel", k.translate(k.cylinder(r, top - z0, { segments: seg / 2 }), [x, y, z0]), box), k.part("dial_white", aim(k, k.cylinder(face - out / 2, out / 2, { segments: seg }), [x, front + out, z], FRONT)), k.part("wheel_paint", hand)];
  },
  C_oil_cooler(c) {
    const k = c.kit, [y, z, x0, x1] = nums(c, "cooler.at") as [number, number, number, number], [r, R, t] = nums(c, "cooler.shell") as [number, number, number], [s0, s1, w, half] = nums(c, "cooler.saddles") as [number, number, number, number], seg = nums(c, "fits.facets")[1]!, base = nums(c, "frame.beams")[5]!, e = c.arr("fits.edge")[0] as number;
    const f: Field = (a, b, d) => Math.max(Math.abs(b - y) - half, base - d, d - z, r - Math.hypot(b - y, d - z)), [cell, fine] = nums(c, "bearing.cell") as Vec2;
    const saddle = (x: number) => solidOf(k, (a, b, d) => Math.max(f(a, b, d), Math.abs(a - x - w / 2) - w / 2), { min: [x, y - half, base], max: [x + w, y + half, z], cell, fine });
    return k.part("pump_paint", k.translate(lathe(k, [[0, x0], [R - e, x0], [R, x0 + e], [R, x0 + t], [r, x0 + t], [r, x1 - t], [R, x1 - t], [R, x1 - e], [R - e, x1], [0, x1]], seg), [0, y, z]), saddle(s0), saddle(s1));
  },
  C_return_line(c) {
    const k = c.kit, [ro, ri] = nums(c, "return.pipe") as Vec2, path = points(c, "return.path"), [bo, bi] = nums(c, "return.branch") as Vec2, seg = nums(c, "fits.facets")[2]!, [a, b] = path as [Vec3, Vec3], r = c.p("return.bend"), x1 = nums(c, "cooler.at")[3]!, up = b[2] + r * 2, thin: Vec3[] = [[a[0] - ro, a[1], up], [x1 + r * 2, a[1], up], [x1 + r * 2, a[1], b[2]], [x1, a[1], b[2]]];      // to the cooler's end
    const [fr, ft, neck, hub, pitch, hole] = nums(c, "return.flange") as [number, number, number, number, number, number], e = c.arr("fits.edge")[0] as number;
    // the drawn piece ends in a flange round the pipe, its face level with the pipe's end
    const end = aim(k, neckFlange(k, { bore: ro - e / 2, pipe: ro, hub, rim: fr, thick: ft, neck, edge: e, holes: { count: c.p("return.flange_bolts"), pitch, radius: hole } }), path[2]!, [1, 0, 0]);
    return k.part("pipe_steel", pipe(k, bends(path, r), ro, ri, seg), pipe(k, bends(thin, r / 2), bo, bi, seg / 2), end);
  },
  C_baseplate(c) {
    const k = c.kit, floor = c.p("frame.floor"), [x0, x1, y, w, z0, z1] = nums(c, "frame.beams") as [number, number, number, number, number, number], [tie, leg] = nums(c, "frame.widths") as Vec2, xt = c.p("wheel.at"), [px, py, ph, pw, ptop] = nums(c, "frame.posts") as [number, number, number, number, number], [sw, sy] = nums(c, "frame.pump_stands") as Vec2, foot = nums(c, "pump.feet_size")[1]!, [g0, g1, gy, gz] = nums(c, "frame.guard_stand") as [number, number, number, number], e = c.arr("fits.edge")[0] as number, deep = z1 - (c.arr("fits.edge")[2] as number);
    const r = c.p("frame.corner"), [out, thick] = nums(c, "frame.foot") as Vec2, [flats, stud] = nums(c, "frame.anchor") as Vec2, [gw, gh, gt] = nums(c, "frame.gusset") as [number, number, number], feet = nums(c, "frame.legs");
    // two beams of hollow section and beams across between them; each foot on a plate that two bolts hold down
    const beams = [-1, 1].map((s) => bar(k, [x0, s * y - w, z0], [x1, s * y + w, z1], 0, r)), ties = nums(c, "frame.ties").map((x) => bar(k, [x - tie, -y + w, z0 + e], [x + tie, y - w, z1 - e], 1, r));
    const legs = feet.flatMap((x) => [-1, 1].flatMap((s) => [bar(k, [x - leg, s * y - leg, floor + thick], [x + leg, s * y + leg, z0 + e], 2, r), bar(k, [x - leg - out, s * y - leg, floor], [x + leg + out, s * y + leg, floor + thick], 2, r / 2)]));
    const bolts = feet.flatMap((x) => [-1, 1].flatMap((s) => [-1, 1].map((d) => k.translate(holdDown(k, flats, stud), [x + d * (leg + out / 2), s * y, floor + thick]))));
    // four posts under the turbine, each with a gusset on the side away from the wheel; the stands under the pump and under the guard
    const posts = [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [bar(k, [xt + a * px - ph, b * py - pw, deep], [xt + a * px + ph, b * py + pw, ptop], 2, r / 2), k.translate(gusset(k, a * gw, gh, gt), [xt + a * (px + ph), b * py, z1])]));
    const stands = [...pairs(c, "pump.feet").map(([a, b]) => bar(k, [(a + b) / 2 - sw, -sy, deep], [(a + b) / 2 + sw, sy, foot], 2, r / 2)), bar(k, [g0, -gy, deep], [g1, gy, gz], 2, r / 2)];
    const [tr, tf, tt] = nums(c, "frame.trip_post") as [number, number, number], seg = nums(c, "fits.facets")[2]!;
    return [k.part("frame_paint", ...beams, ...ties, ...legs, ...posts, ...stands, aim(k, turned(k, [[0, 0], [tf, 0], [tf, tt], [tr, tt], [tr, nums(c, "trip.pad")[1]! - floor], [0, nums(c, "trip.pad")[1]! - floor]], seg), [c.p("trip.at"), 0, floor], Z)), k.part("fastener", ...bolts)];
  },
};
