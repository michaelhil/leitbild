// The turbine: casing in two halves with the nozzle ring in them, the solid wheel on its shaft, the bearings with their oil, the exhaust; the coupling and its guard.
// Sizes from params/turbine.toml. The bearing housings of the pump are the same (src/lib/bearings.ts).
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { type Field, block, cut, join, rod, solidOf, torus, within } from "../../../generator/field.ts";
import { TAU, bends, pierced, pipe } from "../../../generator/skin.ts";
import { X, Y, alongX, band, bothSides, collar, drum, heads, lathe, lower, roundX, screwHoles, screws, turnX, upper, BACK } from "./lib/shapes.ts";
import { caps, housings } from "./lib/bearings.ts";

const nums = (c: Ctx, key: string) => c.arr(key) as number[], pairs = (c: Ctx, key: string) => c.arr(key) as unknown as Vec2[], points = (c: Ctx, key: string) => c.arr(key) as unknown as Vec3[];
const boltsOf = (c: Ctx) => bothSides(pairs(c, "casing.bolts"), c.p("wheel.at")).filter(([x, y], i, all) => all.findIndex((q) => q[0] === x && q[1] === y) === i);
/** The metal of the casing, both halves in one. */
function casing(c: Ctx): Field {
  const x = c.p("wheel.at"), [e, , fil] = c.arr("fits.edge") as unknown as [number, number, number], [play, bolt] = c.arr("fits.play") as unknown as Vec2, [ro, w] = nums(c, "ring.size") as Vec2, ri = c.p("wheel.across") / 2 + c.p("ring.gap"), [rr, rw] = nums(c, "casing.room") as Vec2, [c0, c1, cw] = nums(c, "casing.channel") as [number, number, number], bore = c.p("casing.bore");
  const [fx, fy, ft, gap] = nums(c, "casing.flange") as [number, number, number, number], [iz, ir, ib, i0, i1] = nums(c, "casing.inlet") as [number, number, number, number, number], [sr, st] = nums(c, "line.small_flange") as Vec2, [ez, eb, er, e0, e1] = nums(c, "casing.exhaust") as [number, number, number, number, number], [w0, wy] = nums(c, "casing.outlet_ways") as Vec2;
  const at = ([a, b]: Vec3[], r: number) => block([a![0] + x, a![1], a![2]], [b![0] + x, b![1], b![2]], r), box = points(c, "casing.outlet"), room = points(c, "casing.outlet_room") as [Vec3, Vec3], long = nums(c, "bearing.house")[0]! * 2;
  // a wide plate at the joint, open at both ends where a bearing housing stands
  const plate = cut(block([x - fx, -fy, -ft], [x + fx, fy, ft], e), 0, ...[-1, 1].map((s) => block([x + s * fx * 2, -gap, -ft * 2], [x + s * box[1]![0], gap, ft * 2])));
  const out = join(fil / 2, turnX(pairs(c, "casing.outline")), plate, at(box, fil), rod([i0, 0, iz], [x, 0, iz], ir), rod([i0, 0, iz], [i0 + st, 0, iz], sr, e), rod([x, e0, ez], [x, e1, ez], er, e));
  const ways = [-1, 1].map((s) => block([x + s * w0, wy, room[0][2]], [x + s * rw, room[1][1], room[1][2]]));
  return cut(out, 0, drum(rr, x - rw, x + rw), band(c0, c1, x - cw, x + cw), band(ri - play, ro + play, x - w - play, x + w + play), drum(bore, x - long - rw, x + long + rw), rod([i0 - e, 0, iz], [i1, 0, iz], ib), at(room, e * 2), ...ways, rod([x, room[1][1] - fil, ez], [x, e1 + e, ez], eb), screwHoles(boltsOf(c), nums(c, "casing.bolt")[0]! + bolt * 2, -nums(c, "casing.bolt")[3]! - e, ft + e));
}
const casingHalf = (c: Ctx, up: boolean) => {
  const x = c.p("wheel.at"), [fx, fy] = nums(c, "casing.flange") as Vec2, [cell, fine] = nums(c, "casing.cell") as Vec2, R = Math.max(...pairs(c, "casing.outline").map((p) => p[0])), [, , er, , e1] = nums(c, "casing.exhaust") as [number, number, number, number, number], [iz, , , i0] = nums(c, "casing.inlet") as number[], sr = nums(c, "line.small_flange")[0]!;
  return solidOf(c.kit, within(0, casing(c), up ? upper : lower), up ? { min: [x - fx, -fy, 0], max: [x + fx, fy, R], cell, fine } : { min: [i0!, -fy, Math.min(iz! - sr, c.arr("casing.exhaust")[0] as number - er)], max: [x + Math.max(fx, er), e1, 0], cell, fine });
};
/** Half of the ring round the wheel: ten nozzles, and behind each the chambers in which the steam turns round and comes back. */
function ringHalf(c: Ctx, up: boolean) {
  const x = c.p("wheel.at"), [ro, w] = nums(c, "ring.size") as Vec2, ri = c.p("wheel.across") / 2 + c.p("ring.gap"), n = c.p("ring.nozzles"), cells = n * (c.p("ring.chambers") + 1), [r, wall] = nums(c, "ring.chamber") as Vec2, start = c.p("ring.start"), [a, b] = pairs(c, "ring.jet") as [Vec2, Vec2], jet = c.p("ring.jet_bore"), [cell, fine] = nums(c, "ring.cell") as Vec2, step = TAU / cells;
  const between = roundX((_x, y, z) => Math.max(Math.abs(z) - wall / 2, -y), cells, start + step / 2), solid = roundX((_x, y, z) => Math.max(Math.abs(z) - ri * step / 2, -y), n, start);
  const chambers = cut(torus([x, 0, 0], 0, ri, r), 0, between, solid), jets = roundX(rod([x, a[0], a[1]], [x, b[0], b[1]], jet), n, start);
  return solidOf(c.kit, within(0, cut(band(ri, ro, x - w, x + w), 0, chambers, jets), up ? upper : lower), { min: [x - w, -ro, up ? 0 : -ro], max: [x + w, ro, up ? ro : 0], cell, fine });
}

export const components: GroupModule["components"] = {
  C_turbine_casing_lower: (c) => [c.kit.part("turbine_paint", casingHalf(c, false)), c.kit.part("ring_steel", ringHalf(c, false))],
  C_turbine_casing_upper: (c) => [c.kit.part("turbine_paint", casingHalf(c, true)), c.kit.part("ring_steel", ringHalf(c, true))],
  C_turbine_bolts(c) { const [r, flats, h, deep] = nums(c, "casing.bolt") as [number, number, number, number]; return c.kit.part("fastener", screws(c.kit, boltsOf(c), [r, flats, h], -deep, nums(c, "casing.flange")[2]!, nums(c, "fits.facets")[2]!)); },
  C_turbine_rotor(c) {
    const k = c.kit, x = c.p("wheel.at"), R = c.p("wheel.across") / 2, [w, bore] = nums(c, "wheel.half") as Vec2, n = c.p("wheel.pockets"), [r, wall] = nums(c, "wheel.pocket") as Vec2, [cell, fine] = nums(c, "wheel.cell") as Vec2, hand = nums(c, "fits.facets")[1]!, e = c.arr("fits.edge")[0] as number;
    const pockets = cut(torus([x, 0, 0], 0, R, r), 0, roundX((_x, y, z) => Math.max(Math.abs(z) - wall / 2, -y), n));
    const wheel = solidOf(k, cut(turnX([[bore, x - w], [R - e, x - w], [R, x - w + e], [R, x + w - e], [R - e, x + w], [bore, x + w]]), 0, pockets), { min: [x - w, -R, -R], max: [x + w, R, R], cell, fine });
    return k.part("wheel_steel", wheel, lathe(k, pairs(c, "wheel.shaft"), hand));
  },
  C_turbine_bearing_housings: (c) => housings(c, nums(c, "bearing.turbine"), "turbine_paint"),
  C_turbine_bearing_caps: (c) => caps(c, nums(c, "bearing.turbine"), "turbine_paint"),
  C_turbine_oil_rings(c) { const k = c.kit, [r0, r1, w, z] = nums(c, "bearing.ring") as [number, number, number, number]; return k.part("bronze", nums(c, "bearing.turbine").map((x) => k.translate(lathe(k, [[r0, x - w], [r1, x - w], [r1, x + w], [r0, x + w]], nums(c, "fits.facets")[0]!), [0, 0, z]))); },
  C_exhaust_pipe(c) { const k = c.kit, [ro, ri] = nums(c, "exhaust.pipe") as Vec2, path = points(c, "exhaust.path"), [fr, ft] = nums(c, "exhaust.flange") as Vec2, seg = nums(c, "fits.facets")[1]!; return k.part("pipe_steel", pipe(k, bends(path, c.p("exhaust.bend")), ro, ri, seg), collar(k, ro, fr, ft, path[0]!, Y, seg)); },
  C_coupling(c) {
    const k = c.kit, profile = pairs(c, "coupling.spacer"), [, , a, , , b] = profile.map((p) => p[1]) as number[], n = c.p("line.bolt_count"), bolt = nums(c, "coupling.bolts");
    return [k.part("bright_steel", lathe(k, profile, nums(c, "fits.facets")[1]!)), k.part("fastener", heads(k, n, bolt, [a!, 0, 0], X), heads(k, n, bolt, [b!, 0, 0], BACK))];
  },
  C_coupling_guard(c) {
    const k = c.kit, [r, t, low, foot, x0, x1] = nums(c, "coupling.guard") as [number, number, number, number, number, number], n = nums(c, "fits.facets")[2]!, arc = (q: number): Vec2[] => Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = (i / n) * Math.PI; return [-q * Math.sin(a), q * Math.cos(a)]; });
    // drawn across the shaft as [down, side], then laid along it: an arch on two legs with their feet turned out
    const outline: Vec2[] = [[-low, r + t + foot], [-low - t, r + t + foot], [-low - t, r + t], ...arc(r + t), [-low - t, -r - t], [-low - t, -r - t - foot], [-low, -r - t - foot], [-low, -r], ...arc(r).reverse(), [-low, r]];
    return k.part("guard_yellow", k.translate(alongX(k, pierced(k, outline, [], x1 - x0)), [x0, 0, 0]));
  },
};
