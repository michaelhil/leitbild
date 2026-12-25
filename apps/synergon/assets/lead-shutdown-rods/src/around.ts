// What stands round the two rods, drawn behind the cut (Y above 0) so that the rods are seen whole: fuel assemblies, the lead, a slice of the lid, beads that rise with the
// lead, the names at the cut ends, and the whole in small. Nothing here is a part of the rods. Sizes: params/around.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { aside, bar, behind, cutEdge, HAND, slab, smaller, SMALL, wall } from "./lib/shapes.ts";

const middle = (c: Ctx) => { const [a, b] = c.arr("place.low") as Vec2; return (a + b) / 2; };
/** Strokes of the letters, on a net of four by six. */
const STROKES: Record<string, number[][]> = {
  A: [[0, 0, 0, 4, 2, 6, 4, 4, 4, 0], [0, 2, 4, 2]], E: [[4, 6, 0, 6, 0, 0, 4, 0], [0, 3, 3, 3]], G: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1, 4, 3, 2, 3]], H: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 3, 4, 3]],
  I: [[2, 0, 2, 6]], L: [[0, 6, 0, 0, 4, 0]], T: [[0, 6, 4, 6], [2, 6, 2, 0]], V: [[0, 6, 2, 0, 4, 6]], Y: [[0, 6, 2, 3, 4, 6], [2, 3, 2, 0]],
};
/** A word standing on the face y = 0 towards the reader, its middle at x = 0 and height `z`. */
function word(c: Ctx, text: string, z: number): Mesh[] {
  const k = c.kit, [w, h, t, out, step] = c.arr("names.letters") as number[], x0 = -((text.length - 1) * step! + 4 * w!) / 2;
  return [...text].flatMap((letter, i) => STROKES[letter]!.flatMap((line) => Array.from({ length: line.length / 2 - 1 }, (_, n) => {
    const a: Vec2 = [line[2 * n]! * w!, line[2 * n + 1]! * h!], b: Vec2 = [line[2 * n + 2]! * w!, line[2 * n + 3]! * h!], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return k.translate(k.rotate(k.translate(k.box(l + t!, out!, t!), [0, -out! / 2, -t! / 2]), [0, 1, 0], -Math.atan2(b[1] - a[1], b[0] - a[0])), [x0 + i * step! + (a[0] + b[0]) / 2, 0, z - 3 * h! + (a[1] + b[1]) / 2]);
  })));
}
/** The whole in small is made in its true size, heights from the top of the lid, and then made smaller; its node stands where it belongs. */
const small = (c: Ctx, colour: string, ...meshes: Mesh[]) => c.kit.part(colour, ...behind(c, ...meshes.map((m) => smaller(m, c.p("small.scale")))));
const places = (c: Ctx): Vec2 => { const d = c.p("place.pitch") / 2; return [-d, d]; };

export const components: GroupModule["components"] = {
  C_core(c) {
    const k = c.kit, p = c.p("core.pitch"), [corner, foot, a, b, head] = c.arr("core.prism") as number[], x = middle(c), far = c.p("place.pitch"), g = c.p("look.gap");
    const at: Vec2[] = [[x, p / 2], [x - far, p / 2], [x + far, p / 2], [x - far / 2, p], [x + far / 2, p]], prism = (z0: number, z1: number) => at.map(([px, py]) => k.translate(k.cylinder(corner!, z1 - z0, { segments: 6, bevel: c.p("look.edge") }), [px, py, z0]));
    return [k.part("assembly_steel", ...prism(foot!, a! - g), ...prism(b! + g, head!)), k.part("fuel_zone", ...prism(a!, b!))];
  },
  C_lead(c) {
    const k = c.kit, [ri, ro, low, hot, top] = c.arr("lead.sheet") as number[], [x0, x1, y0, y1, z0, z1, z2] = c.arr("lead.back") as number[], tubes = (from: number, to: number) => (c.arr("place.low") as Vec2).flatMap((x) => behind(c, ...aside(k, x, wall(k, ri!, ro!, from, to)))), g = c.p("look.gap");
    return [k.part("lead_warm", ...tubes(low!, hot! - g), slab(k, [x0!, y0!, z0!], [x1!, y1!, z1! - g])), k.part("lead_hot", ...tubes(hot!, top!), slab(k, [x0!, y0!, z1!], [x1!, y1!, z2!]))];
  },
  C_beads(c) {
    const k = c.kit, [x, y, z0, z1] = c.arr("beads.at") as number[], step = c.p("beads.step"), n = Math.round((z1! - z0!) / step), one = k.sphere(c.p("beads.size"), { segments: SMALL / 2 });
    return k.part("bead", ...(c.arr("place.low") as Vec2).flatMap((m) => [-x!, x!].flatMap((dx) => Array.from({ length: n + 1 }, (_, i) => k.translate(one, [m + dx, y!, z0! + i * step])))));
  },
  C_lid(c) {
    const k = c.kit, [x0, x1, y, z0, z1] = c.arr("lid.slab") as number[], [low, high] = c.arr("lid.insulation") as Vec2, r = c.p("lid.sleeve"), edge = cutEdge([[x1!, 0], [x1!, y!], [x0!, y!], [x0!, 0]], (c.arr("place.high") as Vec2).map((x): Vec2 => [x, r])), layer = (a: number, b: number) => k.translate(k.extrude(edge, b - a), [0, 0, a]);
    return [k.part("lid_steel", ...behind(c, layer(z0!, z1!))), k.part("insulation", ...behind(c, layer(low, high)))];
  },
  C_names(c) {
    const k = c.kit, [half, y0, y1] = c.arr("names.plate") as Vec3, bore = c.p("tube.bore") / 2, [round] = c.arr("tube.outer") as Vec2, g = c.p("look.gap"), paper: Mesh[] = [], ink: Mesh[] = [];
    for (const [key, where] of [["names.low", "place.low"], ["names.high", "place.high"]] as const) { const [cut, a, b] = c.arr(key) as Vec3, up = Math.sign(b - a); (c.arr(where) as Vec2).forEach((x, i) => {
      paper.push(...aside(k, x, slab(k, [-half, y0, Math.min(a, b)], [half, y1, Math.max(a, b)], c.p("look.edge"))));
      ink.push(...behind(c, ...aside(k, x, wall(k, bore, round, Math.min(cut, a) + (up > 0 ? 0 : g), Math.max(cut, a) - (up > 0 ? g : 0)))), ...word(c, i ? "LIGHT" : "HEAVY", (a + b) / 2).map((m) => k.translate(m, [x, y0, 0])));
    }); }
    return [k.part("name_plate", ...paper), k.part("ink", ...ink)];
  },
  C_small(c) {
    const k = c.kit, [lw, ld, low] = c.arr("small.lid") as Vec3, [t0, t1] = c.arr("small.tubes") as Vec2, bore = c.p("tube.bore") / 2, [round] = c.arr("tube.outer") as Vec2, [cw, c0, c1, z0, z1] = c.arr("small.core") as number[], [p0, p1, top] = c.arr("small.pool") as Vec3;
    const [wide, d0, d1] = c.arr("small.drive") as Vec3, [mr, m1] = c.arr("small.motor") as Vec2, [sr, h, l, s1] = c.arr("small.stem") as number[], [bx, end, thick, a0, a1, b0, b1] = c.arr("small.brackets") as number[], g = c.p("look.gap"), at = places(c);
    const bracket = (s: -1 | 1, from: number, to: number) => { const x = s * bx!, span = (u: number, v: number, w0: number, w1: number) => slab(k, [Math.min(u, v), 0, w0], [Math.max(u, v), thick!, w1]); return [span(x - thick!, x + thick!, from, to), span(x, x + s * end!, from, from + 2 * thick!), span(x, x + s * end!, to - 2 * thick!, to)]; };
    return [small(c, "lid_steel", k.translate(k.extrude(cutEdge([[lw, 0], [lw, ld], [-lw, ld], [-lw, 0]], at.map((x): Vec2 => [x, round + g])), -low - g), [0, 0, low])),
      small(c, "tube_steel", ...at.flatMap((x) => aside(k, x, wall(k, bore, round, t0, t1 - low / 2, SMALL)))),
      small(c, "fuel_zone", slab(k, [-cw!, c0!, z0!], [cw!, c1!, z1!])), small(c, "lead_hot", slab(k, [-cw!, p0, t0], [cw!, p1, top])),
      small(c, "housing_paint", ...at.flatMap((x) => aside(k, x, wall(k, round, wide, d0 + g, d1, SMALL), bar(k, mr, d1 + g, m1, [0, 0], SMALL)))),
      small(c, "stem_steel", bar(k, sr!, h!, s1!, [at[0], 0], SMALL / 2), bar(k, sr!, l!, s1!, [at[1], 0], SMALL / 2)),
      small(c, "ink", ...bracket(-1, a0!, a1!), ...bracket(1, b0!, b1!))];
  },
  C_small_heavy: (c) => smallRod(c, "absorber_dense"), C_small_light: (c) => smallRod(c, "absorber_light"),
  C_small_tungsten: (c) => { const [r, , z1, z2] = c.arr("small.rod") as number[]; return small(c, "tungsten_gold", wall(c.kit, smallHole(c), r!, z1! + c.p("look.gap"), z2!, HAND / 2)); },
};
const smallHole = (c: Ctx) => (c.arr("small.stem") as number[])[0]! + c.p("look.edge");
const smallRod = (c: Ctx, colour: string) => { const [r, z0, z1] = c.arr("small.rod") as number[]; return small(c, colour, wall(c.kit, smallHole(c), r!, z0!, z1!, HAND / 2)); };
