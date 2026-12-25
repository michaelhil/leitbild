// One piece of a way of rollers for cable: a portal under its middle, two lattice sides, rollers across, a walkway beside them. It runs along X from 0 to its length, so pieces lie end to end.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";

/** The heights of the lattice sides: their underside and their top, from the height the cable runs at. */
const levels = (c: Ctx): Vec2 => { const run = c.p("way.run"), [deep, over] = c.arr("side.size") as Vec2; return [run + over! - deep!, run + over!]; };
/** The middle lines of the two lattice sides across the way: between them lie the rollers. */
const sides = (c: Ctx): Vec2 => { const half = c.p("way.width") / 2, walk = c.p("walkway.width"), t = (c.arr("side.tubes") as Vec2)[0]!; return [-half + t / 2, half - walk - t / 2]; };
export const components: GroupModule["components"] = {
  C_portal: (c) => {
    const { kit } = c, [apart, post, beam, foot, plate] = c.arr("portal.size") as number[], x = c.p("way.length") / 2, top = levels(c)[0], wide = c.p("way.width");
    return kit.part("steel_grey", ...[-1, 1].flatMap((s) => [kit.translate(kit.box(post!, post!, top - beam! - plate!), [x, (s * apart!) / 2, plate!]), kit.translate(kit.box(foot!, foot!, plate!), [x, (s * apart!) / 2, 0])]), kit.translate(kit.box(post!, wide, beam!), [x, 0, top - beam!]));
  },
  C_sides: (c) => {
    const { kit } = c, long = c.p("way.length"), [low, high] = levels(c), [chord, brace] = c.arr("side.tubes") as Vec2, n = c.p("side.bays"), bay = long / n, all: Mesh[] = [];
    for (const y of sides(c)) { for (const z of [low, high! - chord!]) all.push(kit.translate(kit.box(long, chord!, chord!), [long / 2, y, z!]));
      for (let i = 0; i <= n; i++) all.push(kit.translate(kit.box(brace!, brace!, high! - low! - 2 * chord!), [Math.min(long - brace! / 2, Math.max(brace! / 2, i * bay)), y, low! + chord!]));
      for (let i = 0; i < n; i++) { const [a, b] = i % 2 ? [high! - chord!, low! + chord!] : [low! + chord!, high! - chord!]; all.push(kit.tubePath([[i * bay + brace!, y, a], [(i + 1) * bay - brace!, y, b]], brace! / 2, { segments: c.p("fine.tube") })); } }
    return kit.part("steel_grey", ...all);
  },
  // a level roller and two that lean, so that the cable stays in the middle; under each a beam from side to side
  C_rollers: (c) => {
    const { kit } = c, long = c.p("way.length"), n = c.p("rollers.count"), [r, flat, side, lean] = c.arr("rollers.size") as number[], tilt = c.p("rollers.lean"), run = c.p("way.run"), [a, b] = sides(c), mid = (a + b!) / 2, chord = (c.arr("side.tubes") as Vec2)[0]!, seg = c.p("fine.roller");
    const lying = (w: number) => kit.rotate(kit.translate(kit.cylinder(r!, w, { segments: seg }), [0, 0, -w / 2]), [1, 0, 0], Math.PI / 2), one = [lying(flat!), ...[-1, 1].map((s) => kit.translate(kit.rotate(lying(side!), [1, 0, 0], s * tilt), [0, s * (flat! / 2 + lean!), (side! / 2) * Math.sin(tilt)]))], xs = Array.from({ length: n }, (_, i) => ((i + 1 / 2) * long) / n);
    const beam = kit.box(chord, b! - a - chord, chord);
    return [kit.part("steel_dark", ...xs.flatMap((x) => one.map((m) => kit.translate(m, [x, mid, run - r!])))), kit.part("steel_grey", ...xs.map((x) => kit.translate(beam, [x, mid, run - 2 * r! - 2 * chord])))];
  },
  C_walkway: (c) => {
    const { kit } = c, long = c.p("way.length"), half = c.p("way.width") / 2, wide = c.p("walkway.width"), [thick, high, bar] = c.arr("walkway.size") as Vec3, [posts, bars] = c.arr("walkway.rail") as Vec2, z = levels(c)[0] + (c.arr("side.tubes") as Vec2)[0]!, y = half - bar! / 2;
    return [kit.part("grating", kit.translate(kit.box(long, wide, thick!), [long / 2, half - wide / 2, z])), kit.part("steel_grey", ...Array.from({ length: posts! + 1 }, (_, i) => kit.translate(kit.box(bar!, bar!, high!), [bar! / 2 + (i * (long - bar!)) / posts!, y, z + thick!])), ...Array.from({ length: bars! }, (_, i) => kit.translate(kit.box(long, bar!, bar!), [long / 2, y, z + thick! + (high! * (i + 1)) / bars! - bar!])))];
  },
  C_cable: (c) => { const { kit } = c, r = c.p("cable.radius"), [a, b] = sides(c); return kit.part("cable_black", kit.translate(kit.rotate(kit.cylinder(r, c.p("way.length"), { segments: c.p("fine.roller") }), [0, 1, 0], Math.PI / 2), [0, (a + b!) / 2, c.p("way.run") + r])); },
};
