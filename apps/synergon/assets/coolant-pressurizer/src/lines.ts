// The pipes and the valves on them. Every pipe ends in a flange: the real ones go on. Sizes are in params/lines.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, aim, bends, bolts, pipe, ringOf, turned } from "../../../generator/skin.ts";
import { holdDown } from "../../../generator/machine-dress.ts";
import { rootValve, wallClip } from "../../../generator/vessel-dress.ts";
import { NECK, ROD, SMALL } from "./lib/head.ts";

/** A pipe of 6 inches along its points. */
const six = (c: Ctx, path: Vec3[]) => { const [ro, ri] = c.arr("lines.six") as Vec2, [bend] = c.arr("lines.bend") as Vec2; return pipe(c.kit, bends(path, bend), ro, ri, SMALL); };
/** Its flange with nuts behind, the face at `p` looking along `d`. */
function flange(c: Ctx, p: Vec3, d: Vec3): Mesh {
  const k = c.kit, [ro] = c.arr("lines.six") as Vec2, [R, t] = c.arr("lines.flange") as Vec2, [pitch, flats, h] = c.arr("lines.flange_bolts") as Vec3, n = c.p("lines.flange_count"), e = c.p("fits.edge") / 2;
  return aim(k, k.translate(k.merge(ringOf(k, ro - e, R, 0, t, NECK, e), bolts(k, n, pitch, 0, flats, h, { down: true, start: TAU / n / 2 })), [0, 0, -t]), p, d);
}
/** The points of a line that lies in one upright plane, turned to a direction. */
const turnedTo = (line: Vec2[], a: number) => line.map(([r, z]): Vec3 => [r * Math.cos(a), r * Math.sin(a), z]);
/** One safety valve on its line, which stands in the direction `a`. */
function valve(c: Ctx, a: number): { body: Mesh; bonnet: Mesh } {
  const k = c.kit, [r, z] = (c.arr("safety.path") as Vec2[]).at(-1)!, lower = c.arr("safety.body") as Vec2[], upper = c.arr("safety.bonnet") as Vec2[], [ro, far, high, R, t] = c.arr("safety.outlet") as number[], [pitch, flats, h] = c.arr("lines.flange_bolts") as Vec3, n = c.p("lines.flange_count"), e = c.p("fits.edge") / 2;
  const solid = (line: Vec2[]) => turned(k, [[0, line[0]![1]], ...line, [0, line.at(-1)![1]]], SMALL * 3 / 2), out = aim(k, turned(k, [[0, 0], [ro!, 0], [ro!, far! - t!], [R! - e, far! - t!], [R!, far! - t! + e], [R!, far! - e], [R! - e, far!], [0, far!]], SMALL), [0, 0, high!], [1, 0, 0]);
  const put = (m: Mesh) => k.translate(k.rotate(m, [0, 0, 1], a), [r * Math.cos(a), r * Math.sin(a), z + c.p("safety.gap")]);
  return { body: put(k.merge(solid(lower), out, bolts(k, n, pitch, lower[1]![1], flats, h, { start: TAU / n / 2 }))), bonnet: put(solid(upper)) };
}

export const components: GroupModule["components"] = {
  C_surge_line(c) {
    const k = c.kit, path = (c.arr("surge_line.path") as Vec2[]).map(([x, z]): Vec3 => [x, 0, z]), ro = c.p("surge.pipe") / 2, ri = c.p("surge.bore") / 2, [, bend] = c.arr("lines.bend") as Vec2, [R, t, pitch, flats, h] = c.arr("surge_line.flange") as number[], n = c.p("surge_line.bolts"), e = c.p("fits.edge");
    return k.part("stainless", pipe(k, bends(path, bend, ROD), ro, ri, NECK), aim(k, k.translate(k.merge(ringOf(k, ro - e, R!, 0, t!, NECK, e), bolts(k, n, pitch!, 0, flats!, h!, { down: true, start: TAU / n / 2 })), [0, 0, -t!]), path.at(-1)!, [1, 0, 0]));
  },
  /** Beads in the level part of the surge line: they show which way its water runs. */
  C_beads(c) { const k = c.kit, [r, first, apart] = c.arr("surge_line.bead") as Vec3, z = (c.arr("surge_line.path") as Vec2[]).at(-1)![1]; return k.part("drop_blue", ...Array.from({ length: c.p("surge_line.beads") }, (_, i) => k.translate(k.sphere(r, { segments: ROD * 2 }), [first + i * apart, 0, z]))); },
  C_spray_line(c) { const path = c.arr("spray_line.path") as Vec3[]; return c.kit.part("stainless", six(c, path), flange(c, path.at(-1)!, [0, 0, -1])); },
  C_relief_line(c) { const path = c.arr("relief_line.path") as Vec3[]; return c.kit.part("stainless", six(c, path), flange(c, path.at(-1)!, [1, 0, 0])); },
  /** Waits in the relief line and slides out of its end as far as steam is let off. */
  C_plume(c) {
    const k = c.kit, [r, long, from] = c.arr("relief_line.plume") as Vec3, z = (c.arr("relief_line.path") as Vec3[]).at(-1)![2], n = 5;
    // a row of puffs rather than a rod
    return k.part("steam_white", ...Array.from({ length: n }, (_, i) => k.place(k.scale(k.sphere(r, { segments: ROD * 2 }), [long / n / r, 1, 1]), [from + (i + .5) / n * long, 0, z])));
  },
  C_safety_lines(c) { const line = c.arr("safety.path") as Vec2[]; return c.kit.part("stainless", ...(c.arr("safety.angles") as number[]).flatMap((a) => { const path = turnedTo(line, a); return [six(c, path), flange(c, path.at(-1)!, [0, 0, 1])]; })); },
  C_safety_valves(c) { const all = (c.arr("safety.angles") as number[]).map((a) => valve(c, a)); return [c.kit.part("valve_paint", ...all.map((v) => v.body)), c.kit.part("valve_bonnet", ...all.map((v) => v.bonnet))]; },
  C_level_lines(c) {
    const k = c.kit, a = c.p("level.angle"), wall = c.p("shell.inside") / 2 + c.p("shell.wall"), [low, high] = c.arr("level.taps") as Vec2, [ro, ri] = c.arr("level.pipe") as Vec2, [inner, outer, foot] = c.arr("level.out") as Vec3, [rp, hp] = c.arr("level.pot") as Vec2, [w, d, h, post] = c.arr("level.instrument") as number[], mid = (inner + outer) / 2, floor = (c.arr("skirt.heights") as number[])[0]!, e = c.p("fits.edge");
    const tube = (path: Vec3[]) => pipe(k, bends(path, 4 * ro), ro, ri, ROD * 2), turn = (m: Mesh) => k.rotate(m, [0, 0, 1], a);
    const pipes = [tube([[wall, 0, low], [inner, 0, low], [inner, 0, foot]]), tube([[wall, 0, high], [outer - rp + e, 0, high]]), tube([[outer, 0, high - hp + e], [outer, 0, foot]]), k.translate(k.cylinder(rp, 2 * hp, { segments: SMALL, bevel: 2 * e }), [outer, 0, high - hp])];
    const box = k.translate(k.box(w!, d!, h!, { bevel: 2 * e }), [mid, 0, foot - h!]), leg = k.translate(k.cylinder(post!, foot - h! + e - floor, { segments: SMALL / 2 }), [mid, 0, floor]);
    // a shut-off valve at each tap, clips that hold the long pipe to the vessel, the plate the post stands on
    const g = c.p("fits.gap"), [rv, lv, hv, wv] = c.arr("level.valve") as number[], from = wall + (c.arr("dress.tap_pad") as Vec2)[1] + g, valves = [low, high].map((z) => { const v = rootValve(k, { pipe: ro - g, r: rv!, long: lv!, high: hv!, wheel: wv! }); return [v.body, v.small].map((m) => k.translate(m, [from, 0, z])); });
    const [tall, thin] = c.arr("level.clip") as Vec2, clips = (c.arr("level.clips") as number[]).map((z) => k.translate(wallClip(k, { wall: wall + g, at: outer, r: ro - g / 2, high: tall, thick: thin, sunk: 0 }), [0, 0, z]));
    const [side, tf, flats, up] = c.arr("level.foot") as number[], plate = k.translate(k.box(side!, side!, tf!, { bevel: tf! / 4 }), [mid, 0, floor]), held = [1, -1].flatMap((sx) => [1, -1].map((sy) => k.translate(holdDown(k, flats!, up!), [mid + sx * side! / 3, sy * side! / 3, floor + tf!])));
    return [k.part("stainless", ...pipes.map(turn), ...clips.map(turn), ...valves.map((v) => turn(v[0]!))), k.part("instrument", turn(box), turn(leg), turn(plate)), k.part("stud_steel", ...held.map(turn)), k.part("valve_paint", ...valves.map((v) => turn(v[1]!)))];
  },
};
