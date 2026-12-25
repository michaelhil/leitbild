// What stands round the relief system: a piece of the lid, the lead, beads for steam and argon, water that climbs in the pipe, the foil and the flap drawn large.
// Nothing here is a part of it. Sizes: params/around.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU } from "../../../generator/skin.ts";
import { arcBlock, pipe } from "../../../generator/lattice.ts";
import { slab } from "./lib/shapes.ts";
import { lid, rounds, tube } from "./lib/places.ts";
import { flap, housing } from "./fittings.ts";
import { leaf } from "./pipes.ts";

const balls = (c: Ctx, material: string, places: Vec3[], size: number) => { const one = c.kit.sphere(size, { segments: rounds(c)[2] * 3 / 4 }); return c.kit.part(material, ...places.map((p) => c.kit.translate(one, p))); };
/** So far behind the cut the beads run. */
const BEHIND = (c: Ctx) => c.p("beads.behind");
const count = (n: number) => Array.from({ length: n }, (_, i) => i);
/** White beads for steam and, half a step before each, green ones for argon; `starts`: where they begin, in steps, `at`: where a bead stands so many steps along. */
const both = (c: Ctx, starts: readonly number[], at: (steps: number) => Vec3) => [balls(c, "steam_white", starts.map((s) => at(s)), c.p("beads.size")), balls(c, "argon_green", starts.map((s) => at(s + 1 / 2)), c.p("beads.size"))];
/** Height of the middle of the level pipe where its bends begin. */
const turnsAt = (c: Ctx) => lid(c, c.p("spool.run")) - tube(c).bend;

/** Letters and figures as strokes on a grid of 4 by 6. */
const STROKES: Record<string, number[][]> = {
  A: [[0, 0, 0, 4, 2, 6, 4, 4, 4, 0], [0, 2, 4, 2]], E: [[4, 6, 0, 6, 0, 0, 4, 0], [0, 3, 3, 3]], F: [[4, 6, 0, 6, 0, 0], [0, 3, 3, 3]], G: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1, 4, 3, 2, 3]], I: [[2, 0, 2, 6]], L: [[0, 6, 0, 0, 4, 0]], M: [[0, 0, 0, 6, 2, 3, 4, 6, 4, 0]],
  O: [[1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 1, 3, 0, 1, 0]], P: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3, 0, 3]], R: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3, 0, 3], [2, 3, 4, 0]], T: [[2, 0, 2, 6], [0, 6, 4, 6]], U: [[0, 6, 0, 1, 1, 0, 3, 0, 4, 1, 4, 6]], X: [[0, 0, 4, 6], [0, 6, 4, 0]],
  "0": [[1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 1, 3, 0, 1, 0]], "1": [[1, 4, 2, 6, 2, 0]], "3": [[0, 6, 4, 6, 2, 4, 3, 4, 4, 3, 4, 1, 3, 0, 1, 0, 0, 1]], "4": [[3, 0, 3, 6, 0, 2, 4, 2]],
};
function words(c: Ctx, text: string, middle: number, z: number): Mesh[] {
  const k = c.kit, [w, h, t, out, step] = c.arr("closeup.letters") as number[], y = c.p("closeup.behind"), x0 = middle - ((text.length - 1) * step! + 4 * w!) / 2;
  return [...text].flatMap((letter, i) => letter === " " ? [] : STROKES[letter]!.flatMap((line) => count(line.length / 2 - 1).map((n) => {
    const a: Vec2 = [line[2 * n]! * w!, line[2 * n + 1]! * h!], b: Vec2 = [line[2 * n + 2]! * w!, line[2 * n + 3]! * h!], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return k.translate(k.rotate(k.translate(k.box(l + t!, out!, t!), [0, 0, -t! / 2]), [0, 1, 0], -Math.atan2(b[1] - a[1], b[0] - a[0])), [x0 + i * step! + (a[0] + b[0]) / 2, y, z - 3 * h! + (a[1] + b[1]) / 2]);
  })));
}
const large = (c: Ctx, m: Mesh, times: number) => c.kit.scale(m, [times, times, times]);
const times = (c: Ctx) => c.p("closeup.foil_times");
/** One sheet of the water in the pipe, `n` behind the first. */
const sheet = (c: Ctx, n: number) => { const [half, high] = c.arr("climb.plate") as Vec2, [y, t, next] = c.arr("climb.depth") as Vec3, top = c.p("climb.rest"), [x] = c.arr("tank.first") as Vec2; return c.kit.part("tank_water", slab(c.kit, [x - half, y + n * next, top - high], [x + half, y + n * next + t, top])); };

const rising = (c: Ctx) => both(c, c.arr("beads.up"), (s) => [c.p("stand.first"), BEHIND(c), turnsAt(c) - (c.p("beads.lowest") - s) * c.p("beads.step")]);
const firstBend = (c: Ctx) => both(c, [0], (s) => { const { bend } = tube(c), a = s * TAU / 8; return [-bend * Math.cos(a), BEHIND(c), bend * Math.sin(a)]; });
const along = (c: Ctx) => both(c, c.arr("beads.along"), (s) => [c.p("stand.first") + tube(c).bend + s * c.p("beads.step"), BEHIND(c), lid(c, c.p("spool.run"))]);
const secondBend = (c: Ctx) => both(c, [0], (s) => { const { bend } = tube(c), a = s * TAU / 8; return [bend * Math.sin(a), BEHIND(c), bend * Math.cos(a)]; });
const falling = (c: Ctx) => both(c, c.arr("beads.down"), (s) => [(c.arr("tank.first") as Vec2)[0], BEHIND(c), turnsAt(c) - s * c.p("beads.step")]);

export const components: GroupModule["components"] = {
  C_lid(c) {
    const k = c.kit, [x0, x1] = c.arr("lidpiece.x") as Vec2, [deep, t] = c.arr("lidpiece.box") as Vec2, wool = c.p("lidpiece.insulation"), back = c.p("lidpiece.depth"), r = c.p("lidpiece.hole"), y = c.p("lidpiece.gap"), g = c.p("look.gap"), n = rounds(c)[1] / 2;
    // its outline from above: a straight front edge with half a hole at each pipe
    const front = [c.p("stand.second"), c.p("stand.first")].flatMap((x) => count(n + 1).map((i): Vec2 => { const a = Math.PI - i / n * Math.PI; return [x + r * Math.cos(a), y + r * Math.sin(a)]; })), outline: Vec2[] = [[x0, y], ...front, [x1, y], [x1, back], [x0, back]];
    const layer = (from: number, to: number) => k.translate(k.extrude(outline, to - from), [0, 0, lid(c, from)]);
    return [k.part("lid_steel", layer(-t, -g), layer(-deep, t - deep), slab(k, [x0, back - t, lid(c, t - deep)], [x1, back, lid(c, -t)])), k.part("wool", layer(-deep - wool, -deep - g))];
  },
  C_lead(c) { const [x0, x1] = c.arr("lidpiece.x") as Vec2; return c.kit.part("lead_hot", slab(c.kit, [x0, c.p("lead.front"), c.p("lead.foot")], [x1, c.p("lidpiece.depth"), c.p("lead.level")])); },
  // two sets of the same beads in every stretch: the second runs one step behind the first, and is seen only while much flows
  C_beads_up: rising, C_more_up: rising,
  C_beads_first_bend: firstBend, C_more_first_bend: firstBend,
  C_beads_along: along, C_more_along: along,
  C_beads_second_bend: secondBend, C_more_second_bend: secondBend,
  C_beads_down: falling, C_more_down: falling,
  C_beads_vent: (c) => balls(c, "argon_green", count((c.arr("beads.vent_counts") as Vec2)[0]).map((i): Vec3 => [c.p("beads.vent") + i * c.p("beads.step"), BEHIND(c), c.p("vent.z")]), c.p("beads.size")),
  C_beads_vent_bend: (c) => balls(c, "argon_green", count(2).map((i): Vec3 => { const { bend } = tube(c), a = i * TAU / 8; return [bend * Math.sin(a), BEHIND(c), bend * Math.cos(a)]; }), c.p("beads.size")),
  C_beads_vent_down: (c) => balls(c, "argon_green", count((c.arr("beads.vent_counts") as Vec2)[1]).map((i): Vec3 => [c.p("filter.at"), BEHIND(c), c.p("vent.z") - tube(c).bend - i * c.p("beads.step")]), c.p("beads.size")),
  C_bubbles(c) {
    const size = c.p("bubbles.size"), step = c.p("beads.step"), [x0] = c.arr("tank.first") as Vec2, xs = c.arr("bubbles.x") as number[];
    return balls(c, "argon_green", [1, -1].flatMap((side) => xs.flatMap((x, n) => count(c.p("bubbles.rows")).map((i): Vec3 => [x0 + side * x, -size, c.p("bubbles.z") + (i + n / xs.length) * step]))), size);
  },
  C_steam(c) { const size = c.p("bubbles.size"), xs = c.arr("bubbles.lead") as number[]; return balls(c, "steam_white", xs.flatMap((x, n) => count(c.p("bubbles.lead_rows")).map((i): Vec3 => [x, -size, c.p("bubbles.lead_z") + (i + (n % 3) / 4) * c.p("bubbles.lead_step")])), size); },
  C_climb_1: (c) => sheet(c, 0), C_climb_2: (c) => sheet(c, 1), C_climb_3: (c) => sheet(c, 2), C_climb_4: (c) => sheet(c, 3), C_climb_5: (c) => sheet(c, 4), C_climb_6: (c) => sheet(c, 5), C_climb_7: (c) => sheet(c, 6),
  C_closeup(c) {
    const k = c.kit, q = times(c), [ri, ro, high] = c.arr("closeup.ring") as Vec3, [r0, r1, t] = c.arr("foil.rim") as Vec3, y = c.p("closeup.behind"), [x, z] = c.arr("closeup.foil_at") as Vec2, n = rounds(c)[1], g = c.p("look.gap") * 2, [low, under] = c.arr("closeup.words") as Vec2;
    const half = (a: number, b: number, z0: number, z1: number) => k.translate(arcBlock(a * q, b * q, z0 * q, z1 * q, 0, TAU / 2, n), [x, y, z]);
    const [fx, fz] = c.arr("closeup.flap_at") as Vec2, f = c.p("closeup.flap_times"), [bx, b1, b2] = c.arr("closeup.break_words") as Vec3, [x0, x1] = c.arr("breaker.housing") as Vec2, [no] = c.arr("breaker.neck") as Vec2, middle = (x0 + x1) / 2, { ro: side } = tube(c);
    // the flap's housing with its neck, cut open by the page like the one in the tank
    const neck = pipe([[side, 0, 0], [x0, 0, 0]], no, c.p("breaker.bore") / 2, n), stand = (m: Mesh) => k.translate(large(c, k.translate(m, [-middle, 0, 0]), f), [fx, 0, fz]);
    return [k.part("holder_steel", half(ri, ro, -high, -g), half(ri, ro, t + g, t + high)), k.part("foil_metal", half(r0, r1, 0, t)), k.part("valve_steel", stand(housing(c)), stand(neck)),
      k.part("ink", ...words(c, "FOIL 3 X LARGER", x, z - low), ...words(c, "FLAP 4 X LARGER", fx, fz - under), ...words(c, "10 M OF PIPE", bx, b1), ...words(c, "LEFT OUT", bx, b2))];
  },
  C_large_leaf_1: (c) => c.kit.part("foil_metal", large(c, leaf(c, 0, TAU / 8), times(c))),
  C_large_leaf_2: (c) => c.kit.part("foil_metal", large(c, leaf(c), times(c))),
  C_large_leaf_3: (c) => c.kit.part("foil_metal", large(c, leaf(c, -TAU / 8, 0), times(c))),
  C_large_flap: (c) => c.kit.part("flap_yellow", large(c, flap(c), c.p("closeup.flap_times"))),
};
