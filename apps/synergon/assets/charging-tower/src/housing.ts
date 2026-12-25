// The house: four posts and a floor frame, walls of sheet panels under a roof of one pitch, doors at the foot, and the platform people reach them from.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { block, pairs, post, rail, spaced, wide } from "./lib/plain.ts";

/** The roof's underside at a place towards the ship: it rises evenly from the back to the front. */
const under = (c: Ctx, x: number) => { const [back, front] = c.arr("body.span") as Vec2, [, low, high] = c.arr("body.levels") as Vec3; return low + (high - low) * (x - back) / (front - back); };

export const components: GroupModule["components"] = {
  C_base_frame(c) {
    const k = c.kit, [back, front] = c.arr("body.span") as Vec2, half = c.p("body.half"), floor = (c.arr("body.levels") as Vec3)[0], [w, beam, plate, foot] = c.arr("base.posts") as number[], ys = c.p("base.across"), xs = c.arr("base.at") as number[], [r, py] = c.arr("base.pipe") as Vec2;
    const posts = xs.flatMap((x) => [-ys, ys].flatMap((y) => [block(k, [x - w! / 2, x + w! / 2, y - w! / 2, y + w! / 2, plate!, floor - beam!]), block(k, [x - foot! / 2, x + foot! / 2, y - foot! / 2, y + foot! / 2, 0, plate!])]));
    return [k.part("zinc_grey", ...posts, block(k, [back, front, -half, half, floor - beam!, floor])), k.part("rubber_black", ...(c.arr("base.pipes") as Vec2[]).map((at) => post(k, [at[0], at[1] * py], r, 0, floor - beam!, c.p("base.corners"))))];
  },
  C_housing(c) {
    const k = c.kit, [back, front] = c.arr("body.span") as Vec2, half = c.p("body.half"), floor = (c.arr("body.levels") as Vec3)[0], [sheet, wall] = c.arr("body.thick") as Vec2, seam = c.p("body.seam"), post2 = c.p("body.corner"), rows = c.arr("body.rows") as number[], opening = c.p("body.opening"), [sill, lintel] = c.arr("body.gate") as Vec2;
    const inner = half - sheet, core: Mesh[] = [], skin: Mesh[] = [], top = (x: number) => under(c, x);
    const sideways = (a: number, b: number, low: number, high: number | null, y0: number, y1: number) => wide(k, [[a, low], [b, low], [b, high ?? top(b)], [a, high ?? top(a)]], y0, y1);
    // behind the panels: two side walls, the back wall, and the front with its opening
    for (const s of [-1, 1]) core.push(sideways(back + sheet, front - sheet, floor, null, s > 0 ? inner - wall : -inner, s > 0 ? inner : wall - inner));
    const across = inner - wall, [b0, b1, f0, f1] = [back + sheet, back + sheet + wall, front - sheet - wall, front - sheet];
    core.push(block(k, [b0, b1, -across, across, floor, top(b0)]), block(k, [f0, f1, -across, -opening, floor, top(f0)]), block(k, [f0, f1, opening, across, floor, top(f0)]), block(k, [f0, f1, -opening, opening, floor, sill]), block(k, [f0, f1, -opening, opening, lintel, top(f0)]));
    // the panels: rows between the stated heights, the last one up to the roof
    const rowsUp = [...pairs(rows), [rows.at(-1)!, Infinity] as Vec2], g = seam / 2;
    for (const [low, high] of rowsUp) {
      const open = low >= sill && high <= lintel;
      for (const [a, b] of pairs(spaced(back + post2, front - post2, c.p("body.columns") + 1))) for (const s of [-1, 1]) skin.push(sideways(a + g, b - g, low + g, high === Infinity ? null : high - g, s > 0 ? inner : -half, s > 0 ? half : -inner));
      const ends = pairs(spaced(-half + post2, half - post2, c.p("body.end_columns") + 1));
      for (const [a, b] of ends) skin.push(block(k, [back, back + sheet, a + g, b - g, low + g, Math.min(high - g, top(back))]));
      for (const [a, b] of open ? [[-half + post2, -opening], [opening, half - post2]] as Vec2[] : ends) skin.push(block(k, [front - sheet, front, a + g, b - g, low + g, Math.min(high - g, top(front - sheet))]));
    }
    const proud = c.p("body.proud"), corners = [back, front].flatMap((x) => [-1, 1].map((s) => { const x0 = x === back ? x - proud : x - post2, x1 = x === back ? x + post2 : x + proud, y = s * (half + proud - post2 / 2 - proud / 2); return wide(k, [[x0, floor], [x1, floor], [x1, top(Math.min(x1, front))], [x0, top(x0)]], y - (post2 + proud) / 2, y + (post2 + proud) / 2); }));
    return [k.part("roof_dark", ...core), k.part("paint", ...skin), k.part("zinc_grey", ...corners)];
  },
  C_roof(c) {
    const k = c.kit, [back, front] = c.arr("body.span") as Vec2, half = c.p("body.half"), [over, thick, lip] = c.arr("body.roof") as Vec3, a = back - over, b = front + over, z = (x: number) => { const [, low, high] = c.arr("body.levels") as Vec3; return low + (high - low) * (x - back) / (front - back); };
    const strip = (y0: number, y1: number) => wide(k, [[a, z(a) - lip], [b, z(b) - lip], [b, z(b)], [a, z(a)]], y0, y1);
    return k.part("roof_dark", wide(k, [[a, z(a)], [b, z(b)], [b, z(b) + thick], [a, z(a) + thick]], -half - over, half + over), strip(half + over - thick, half + over), strip(-half - over, thick - half - over), block(k, [b - thick, b, -half - over, half + over, z(b) - lip, z(b - thick)]));
  },
  C_service_doors(c) {
    const k = c.kit, half = c.p("body.half"), [a, b, low, high] = c.arr("doors.at") as number[], [t, gap] = c.arr("doors.leaf") as Vec2, mid = (a! + b!) / 2, [hw, hh, hz, ho] = c.arr("doors.handle") as number[], [side, pw] = c.arr("doors.plate") as Vec2, close = c.p("body.close") > 0;
    const leaves = [[a!, mid], [mid, b!]].map(([p, q]) => block(k, [p! + gap / 2, q! - gap / 2, half, half + t, low!, high!]));
    const handles = [-1, 1].map((s) => block(k, [mid + s * hw! * 2 - hw! / 2, mid + s * hw! * 2 + hw! / 2, half + t, half + t + ho!, hz!, hz! + hh!]));
    const hinges = close ? [a! + gap / 2, b! - gap / 2].flatMap((x) => spaced(low! + hh!, high! - hh!, c.p("doors.hinges")).map((z) => k.translate(k.cylinder(hw! / 2, hh! / 2, { segments: c.p("base.corners") }), [x, half + t, z - hh! / 4]))) : [];
    const plates = [(a! + mid) / 2, (mid + b!) / 2].map((x) => block(k, [x - side / 2, x + side / 2, half + t, half + t + pw, high! - side * 3, high! - side * 2]));
    return [k.part("paint", ...leaves), k.part("zinc_grey", ...handles, ...hinges), k.part("signal_yellow", ...plates)];
  },
  C_service_platform(c) {
    const k = c.kit, half = c.p("body.half"), [a, b, wideness] = c.arr("platform.deck") as Vec3, level = (c.arr("body.levels") as Vec3)[0], [thick, edge] = c.arr("platform.thick") as Vec2, y0 = half + (c.arr("doors.leaf") as Vec2)[0] + (c.arr("doors.handle") as number[])[3]!, y1 = y0 + wideness, n = c.p("base.corners"), [r, high, middle, toe] = c.arr("platform.railing") as number[], leg = c.p("platform.leg");
    const [run, treads, across, tread, stringer] = c.arr("platform.steps") as number[], close = c.p("body.close") > 0, m = y1 - r!;
    const bars = close ? spaced(a, b, c.p("platform.bars")).map((x) => block(k, [x - thick / 4, x + thick / 4, y0 + edge, y1 - edge, level - thick, level])) : [block(k, [a, b, y0 + edge, y1 - edge, level - thick, level])];
    const frame = [block(k, [a, b, y0, y0 + edge, level - toe!, level]), block(k, [a, b, y1 - edge, y1, level - toe!, level]), block(k, [a, a + edge, y0 + edge, y1 - edge, level - toe!, level]), block(k, [b - edge, b, y0 + edge, y1 - edge, level - toe!, level])];
    const legs = [a + leg, b - leg].flatMap((x) => [y0, y1 - leg].flatMap((y) => [block(k, [x - leg / 2, x + leg / 2, y, y + leg, 0, level - toe!]), block(k, [x - leg, x + leg, y - leg / 2, y + leg + leg / 2, 0, thick / 2])]));
    // the way up is at the end away from the ship, so the railing runs along the outer side and across the end near the ship
    const posts = [...spaced(a + r!, b - r!, c.p("platform.posts")).map((x) => post(k, [x, m], r!, level, level + high!, n)), post(k, [b - r!, y0 + r!], r!, level, level + high!, n)];
    const rails = [high!, middle!].flatMap((z) => [rail(k, [m, level + z - r!], r!, a, b, n), k.translate(k.rotate(k.cylinder(r!, y1 - y0, { segments: n }), [1, 0, 0], -Math.PI / 2), [b - r!, y0, level + z - r!])]);
    const kick = [block(k, [a, b, y1 - thick / 2, y1, level, level + toe!]), block(k, [b - thick / 2, b, y0, y1 - thick / 2, level, level + toe!])];
    // steps: two stringers and the treads between them
    const s0 = (y0 + y1) / 2 - across! / 2, s1 = s0 + across!, foot = a - run!, step = level / (treads! + 1), lean = (z: number) => a - run! * (1 - z / level), strings = [s0, s1 - stringer!].map((y) => wide(k, [[foot, 0], [foot + tread!, 0], [a, level - tread! * level / run!], [a, level], [a - thick / 2, level]], y, y + stringer!));
    const steps = Array.from({ length: treads! }, (_, i) => block(k, [lean((i + 1) * step) - tread! / 2, lean((i + 1) * step) + tread! / 2, s0 + stringer!, s1 - stringer!, (i + 1) * step - thick, (i + 1) * step]));
    const hand = [s0 + stringer! / 2, s1 - stringer! / 2].flatMap((y) => [k.tubePath([[foot + r!, y, high!], [a, y, level + high!]], r!, { segments: n }), post(k, [foot + r!, y], r!, 0, high!, n), post(k, [a - r!, y], r!, level - thick, level + high!, n)]);
    return [k.part("zinc_grey", ...bars, ...frame, ...legs, ...posts, ...rails, ...strings, ...steps, ...hand), k.part("signal_yellow", ...kick)];
  },
  C_sensor_pole(c) {
    const k = c.kit, [x, y] = c.arr("pole.at") as Vec2, [r, high] = c.arr("pole.size") as Vec2, [hr, hh] = c.arr("pole.head") as Vec2, n = c.p("base.corners"), z = under(c, x + r) + (c.arr("body.roof") as Vec3)[1];
    return [k.part("zinc_grey", post(k, [x, y], r, z, z + high - hh, n)), k.part("wall_grey", post(k, [x, y], hr, z + high - hh, z + high, n))];
  },
};
