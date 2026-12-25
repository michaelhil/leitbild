// What stands round the steam generator, drawn behind the cut (Y above 0): a piece of the lid, the lead as a colour, beads that run with it, the way to the pump, the lead that
// freezes on the outermost tubes, and a piece of the bundle sixteen times as large. Nothing here is a part of the unit. Sizes: params/around.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, polar, turned } from "../../../generator/skin.ts";
import { arcBlock, lattice } from "../../../generator/lattice.ts";
import { BIG, HAND, SMALL, slab } from "./lib/shapes.ts";
import { piece, winding } from "./lib/spiral.ts";

const HALF = BIG / 2;
const half = (r0: number, r1: number, z0: number, z1: number) => arcBlock(r0, r1, z0, z1, 0, TAU / 2, HALF);
const sheet = (c: Ctx, x0: number, x1: number, z0: number, z1: number, depth = c.arr("lead.sheet") as Vec2) => slab(c.kit, [Math.min(x0, x1), depth[0], z0], [Math.max(x0, x1), depth[1], z1]);
const balls = (c: Ctx, places: Vec3[], size = c.p("beads.size")) => { const one = c.kit.sphere(size, { segments: SMALL * 3 / 4 }); return c.kit.part("bead", ...places.map((p) => c.kit.translate(one, p))); };
/** From the first to the last, one step apart. */
const row = (c: Ctx, from: number, to: number) => { const d = c.p("beads.step"), n = Math.round((to - from) / d) + 1; return Array.from({ length: n }, (_, i) => from + i * d); };
const outwards = (c: Ctx, side: 1 | -1): Vec3[] => { const [a, b] = c.arr("beads.across") as Vec2, y = c.p("beads.front"); return (c.arr("beads.across_at") as number[]).flatMap((z) => row(c, a, b).map((x): Vec3 => [side * x, y, z])); };

/** Figures and letters as strokes on a grid of 4 by 6. */
const STROKES: Record<string, number[][]> = {
  A: [[0, 0, 0, 4, 2, 6, 4, 4, 4, 0], [0, 2, 4, 2]], E: [[4, 6, 0, 6, 0, 0, 4, 0], [0, 3, 3, 3]], G: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1, 4, 3, 2, 3]], L: [[0, 6, 0, 0, 4, 0]], R: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3, 0, 3], [2, 3, 4, 0]], X: [[0, 0, 4, 6], [0, 6, 4, 0]],
  "1": [[1, 4, 2, 6, 2, 0]], "6": [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1, 4, 2, 3, 3, 0, 3]],
};
function words(c: Ctx, text: string, middle: number, z: number, y: number): Mesh[] {
  const k = c.kit, [w, h, t, out, step] = c.arr("closeup.letters") as number[], x0 = middle - ((text.length - 1) * step! + 4 * w!) / 2;
  return [...text].flatMap((letter, i) => letter === " " ? [] : STROKES[letter]!.flatMap((line) => Array.from({ length: line.length / 2 - 1 }, (_, n) => {
    const a: Vec2 = [line[2 * n]! * w!, line[2 * n + 1]! * h!], b: Vec2 = [line[2 * n + 2]! * w!, line[2 * n + 3]! * h!], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return k.translate(k.rotate(k.translate(k.box(l + t!, out!, t!), [0, 0, -t! / 2]), [0, 1, 0], -Math.atan2(b[1] - a[1], b[0] - a[0])), [x0 + i * step! + (a[0] + b[0]) / 2, y, z - 3 * h! + (a[1] + b[1]) / 2]);
  })));
}

/** The piece of the bundle's edge that is drawn large: where each of its tubes stands, and which piece of its tube that is. */
function closeup(c: Ctx) {
  const w = winding(c), times = c.p("closeup.times"), [up, wide] = c.arr("closeup.shows") as Vec2, first = c.p("closeup.first"), left = c.p("closeup.left"), pitch = w.step * times, middle = w.height(first) - w.step * (up - 1) / 2;
  const tubes = Array.from({ length: up }, (_, i) => Array.from({ length: wide }, (_, n) => ({ x: left + pitch * (wide - n - 1 / 2), z: middle + pitch * ((up - 1) / 2 - i), piece: piece(c, w.share(w.meets(first + i, 0) + n)) }))).flat();
  return { times, tubes, x0: left, x1: left + pitch * wide, z0: middle - pitch * up / 2, z1: middle + pitch * up / 2, middle, w, first, up };
}
/** Lead frozen on one piece of the tubes: cones that lie hidden in the drawn lead and slide out of it, so that a rim grows round each tube. */
function crust(c: Ctx, which: number, part: "small" | "large" = "small") {
  const k = c.kit, w = winding(c), large = part === "large", r1 = c.p("crust.shut"), r0 = c.p("crust.under"), long = c.p("crust.slope"), g = c.p("look.gap"), big = closeup(c), cone = (times: number, n: number) => k.rotate(turned(k, [[0, 0], [r1 * times, 0], [r0 * times, long], [0, long]], n), [1, 0, 0], TAU / 4);
  const one = large ? cone(big.times, HAND) : cone(1, SMALL * 3 / 4), back = (c.arr("lead.sheet") as Vec2)[1], far = (c.arr("closeup.depth") as Vec3)[2];
  if (large) return k.part("frozen_lead", ...big.tubes.filter((t) => t.piece === which).map((t) => k.translate(one, [t.x, far + g + long, t.z])));
  const places = Array.from({ length: w.count - 2 }, (_, n) => n + 1).flatMap((i) => [0, Math.PI].flatMap((side) => [0, 1].flatMap((n): Vec3[] => { const turn = w.meets(i, side) + n; return piece(c, w.share(turn)) === which ? [[(side ? -1 : 1) * w.radius(turn), back + g + long, w.height(i)]] : []; })));
  return k.part("frozen_lead", ...places.map((p) => k.translate(one, p)));
}

export const components: GroupModule["components"] = {
  C_lid(c) { const [r0, r1, z0, t] = c.arr("lid.ring") as number[], wall = c.p("lid.sleeve"), g = c.p("look.gap"); return [c.kit.part("lid_steel", half(r0! + wall, r1!, -t!, -g), half(r0! + wall, r1!, z0!, z0! + t!), half(r0!, r0! + wall, z0!, -g)), c.kit.part("shield_steel", half(r0!, r1!, z0! - c.p("lid.insulation"), z0! - g))]; },
  C_hot_lead(c) {
    const [r0, r1] = c.arr("lead.wall") as Vec2, [a0, a1, b0, b1] = c.arr("lead.wall_at") as number[], g = c.p("lead.gap"), level = c.p("lead.level"), t = c.p("lead.surface"), [low, top] = c.arr("guide.z") as Vec2, plate = (c.arr("guide.plates") as Vec2)[0], floor = top + plate + g, [ro] = c.arr("collector.r") as Vec2, [ri] = c.arr("guide.inner") as Vec2, [y] = c.arr("lead.sheet") as Vec2;
    const n = HAND / 2;
    // the surface: half a disc, its straight side a little behind the cut
    const surface = lattice(HALF, 1, (i, j, s) => { const q = j ? r0 - g : ro + g, a0 = Math.asin(y / q), a = a0 + (Math.PI - 2 * a0) * i / HALF; return polar(q, a, s ? level : level - t); });
    return c.kit.part("lead_hot", surface, arcBlock(r0, r1, floor, level, a0!, a1!, n), arcBlock(r0, r1, floor, level, b0!, b1!, n), sheet(c, ro + g, ri - g, low + g, level - t - g), sheet(c, -ro - g, -ri + g, low + g, level - t - g));
  },
  C_lead_between(c) {
    const k = c.kit, w = winding(c), g = c.p("lead.gap"), r = c.p("tubes.across") / 2, [, r0] = c.arr("guide.inner") as Vec2, [r1] = c.arr("guide.outer") as Vec2, [a, b] = c.arr("lead.zones") as Vec2, z0 = w.height(w.count - 1) + r + g, z1 = w.height(0) - r - g, zone = (colour: string, x0: number, x1: number) => k.part(colour, sheet(c, x0, x1, z0, z1), sheet(c, -x0, -x1, z0, z1));
    return [zone("lead_hot", r0 + g, a), zone("lead_warm", a, b), zone("lead_cold", b, r1 - g)];
  },
  C_cold_lead(c) {
    const g = c.p("lead.gap"), ri = c.p("shell.across") / 2 - c.p("shell.wall"), [low, , foot] = c.arr("shell.z") as Vec3, [bottom, top] = c.arr("guide.z") as Vec2, plate = (c.arr("guide.plates") as Vec2)[0], outer = (c.arr("guide.outer") as Vec2)[1], [l0, l1, r0, r1] = c.arr("lead.ring_sheet") as number[], under = bottom - plate - g, floor = low + foot + g;
    return c.kit.part("lead_cold", sheet(c, -outer - g, -ri + g, under + g, top - g, [l0!, l1!]), sheet(c, outer + g, ri - g, under + g, top - g, [r0!, r1!]), sheet(c, -ri + g, ri - g, floor, under));
  },
  C_pump_way(c) {
    const k = c.kit, [pump, ro, ri] = c.arr("pump_way.pump") as Vec3, [z0, z1] = c.arr("pump_way.well") as Vec2, t = c.p("pump_way.duct"), [w0, w1, wide] = c.arr("shell.window") as Vec3, shell = c.p("shell.across") / 2, g = c.p("lead.gap"), n = HAND / 4;
    const deck = (z: number) => lattice(n, 1, (i, j, s) => { const y = wide * i / n; return [j ? -Math.sqrt((shell + g) ** 2 - y * y) : -pump + Math.sqrt((ro + g) ** 2 - y * y), y, s ? z + t : z]; }), open = Math.asin(wide / ro);
    const [i0, i1, iw] = c.arr("shell.inlet") as Vec3, [s0, s1] = c.arr("lead.inflow") as Vec2, at = c.p("shell.inlet_at"), w = Math.asin(iw / s0), [l0, l1] = c.arr("lead.ring_sheet") as Vec2;
    return [k.part("lead_hot", arcBlock(s0, s1, i0 + g, i1 - g, at - w, at + w, n)), k.part("lead_cold", sheet(c, -shell - g, -pump + ro + g, w0 + t + g, w1 - t - g, [l0, l1])), k.part("well_steel", deck(w0), deck(w1 - t), ...[[z0, w0, 0], [w0, w1, open], [w1, z1, 0]].map(([a, b, from]) => k.translate(arcBlock(ri, ro, a!, b!, from!, TAU / 2, HAND), [-pump, 0, 0])))];
  },
  C_beads_down(c) { const y = c.p("beads.front"), [x, z0, z1] = c.arr("beads.down") as Vec3, [r, a, b, small] = c.arr("beads.ring") as number[]; return [balls(c, row(c, z0, z1).flatMap((z): Vec3[] => [[-x, y, z], [x, y, z]])), balls(c, row(c, a!, b!).map((z): Vec3 => [-r!, y + c.p("beads.size") - small!, z]), small)]; },
  C_beads_right: (c) => balls(c, outwards(c, 1)),
  C_beads_left: (c) => balls(c, outwards(c, -1)),
  C_beads_out(c) { const [a, b, z] = c.arr("beads.out") as Vec3, y = c.p("beads.front"); return balls(c, row(c, a, b).map((x): Vec3 => [-x, y, z])); },
  C_closeup(c) {
    const k = c.kit, q = closeup(c), [y0, y1, y2] = c.arr("closeup.depth") as Vec3, g = c.p("look.gap"), ro = c.p("tubes.across") / 2 * q.times, ri = (c.p("tubes.across") / 2 - c.p("closeup.wall")) * q.times, deep = c.p("closeup.water"), [wide, thick] = c.arr("closeup.frame") as Vec2, [from, line] = c.arr("closeup.lines") as Vec2, stand = (m: Mesh, x: number, y: number, z: number) => k.translate(k.rotate(m, [1, 0, 0], TAU / 4), [x, y, z]);
    const tube = turned(k, [[ri, 0], [ro, 0], [ro, y1 - y0 - g], [ri, y1 - y0 - g]], HAND), water = k.cylinder(ri - g, deep, { segments: HAND });
    const bar = (a: Vec2, b: Vec2) => slab(k, [a[0], y2 + g - thick, a[1]], [b[0], y2 + g, b[1]]), x0 = q.x0, x1 = q.x1;
    const spot = (up: 1 | -1): Vec3[] => [[from, y1, q.middle + up * q.w.step * q.up / 2], [x0 - wide, y1, up > 0 ? q.z1 + wide / 2 : q.z0 - wide / 2]];
    const leader = (up: 1 | -1) => { const [a, b] = spot(up) as [Vec3, Vec3], l = Math.hypot(b[0] - a[0], b[2] - a[2]); return k.translate(k.rotate(k.translate(k.box(l, line, line), [0, 0, -line / 2]), [0, 1, 0], -Math.atan2(b[2] - a[2], b[0] - a[0])), [(a[0] + b[0]) / 2, y1, (a[2] + b[2]) / 2]); };
    const [mx, mz] = c.arr("closeup.words_at") as Vec2;
    return [k.part("lead_cold", slab(k, [x0, y1, q.z0], [x1, y2, q.z1])), k.part("tube_steel", ...q.tubes.map((t) => stand(tube, t.x, y1 - g, t.z))), k.part("water_blue", ...q.tubes.map((t) => stand(water, t.x, y1 - g, t.z))),
      k.part("ink", bar([x0 - wide, q.z0 - wide], [x1 + wide, q.z0 - g]), bar([x0 - wide, q.z1 + g], [x1 + wide, q.z1 + wide]), bar([x0 - wide, q.z0], [x0 - g, q.z1]), bar([x1 + g, q.z0], [x1 + wide, q.z1]), leader(1), leader(-1), ...words(c, "16 X LARGER", mx, mz, y1))];
  },
  C_crust: (c) => crust(c, 0), C_crust_second: (c) => crust(c, 1), C_crust_third: (c) => crust(c, 2),
  C_closeup_crust: (c) => crust(c, 0, "large"), C_closeup_crust_second: (c) => crust(c, 1, "large"), C_closeup_crust_third: (c) => crust(c, 2, "large"),
};
