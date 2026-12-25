// Bus, star point, arresters, portal and span, drawn from the list of conductors in generator/yard.ts. The ends at the transformers are read from the transformer's
// own numbers. Sizes are in params/unit.toml.
import { join } from "node:path";
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { loadParams } from "../../../generator/params.ts";
import { components as large } from "../../generator-step-up-transformer/src/transformer.ts";
import { insulator, lifted, portal, post, stand, strung, unit, wires, type Conductor } from "../../../generator/yard.ts";

const numbers = (asset: string) => { const t = loadParams(join(import.meta.dir, "..", "..", asset, "params"), ["transformer"]); return { p: (n: string) => t.num(n), arr: (n: string) => t.arr(n) }; };
const transformer = numbers("generator-step-up-transformer"), smaller = numbers("unit-auxiliary-transformer");
const all = (c: Ctx) => unit(c, transformer);
const housed = (c: Ctx, live: Conductor[], segments: number) => c.kit.part("housing_light", ...live.map((w) => c.kit.tubePath(w.line, w.r, { segments })));

export const components: GroupModule["components"] = {
  /** Three tubes, and steel frames under them. */
  C_bus(c) {
    const k = c.kit, at = c.arr("bus.at") as number[], [t, deep] = c.arr("bus.frame") as Vec2, under = c.p("bus.high") - c.arr("bus.radii")[0]!, x0 = at[0]!, x1 = at.at(-1)!;
    return [housed(c, all(c).tubes, 20), k.part("galvanized", ...(c.arr("bus.frames") as number[]).flatMap((y) => [k.translate(k.box(x1 - x0 + 2 * t, t, deep), [(x0 + x1) / 2, y, under - deep]), ...[x0, x1].map((x) => k.translate(k.box(t, t, under - deep), [x, y, 0]))]))];
  },
  C_taps: (c) => housed(c, all(c).taps, 14),
  C_star_point(c) {
    const k = c.kit, [x, z] = c.arr("star.at") as Vec2, [high, core, shed, sheds] = c.arr("star.foot") as [number, number, number, number], side = c.arr("post.stand")[0]!, low = z - c.p("star.radius") - high, feet = all(c).star.filter((w) => w.line.length === 3).map((w) => w.line[2]![1]);
    return [wires(c, all(c).star, 8), ...feet.flatMap((y) => lifted(c, [...stand(c, side, low), k.part("porcelain", k.translate(insulator(k, { core, shed, sheds, sides: 10 }, high), [0, 0, low]))], [x, y, 0]))];
  },
  C_arresters(c) {
    const [x, z] = c.arr("gate.arrester") as Vec2, side = c.arr("post.stand")[0]!, low = z - c.p("post.high") - c.arr("post.head")[1]!;
    return (c.arr("cell.at") as number[]).flatMap((y) => lifted(c, post(c, side, low), [x, y, 0]));
  },
  C_portal: (c) => { const [x, half, over] = c.arr("gate.at") as Vec3; return portal(c, x, half, over); },
  C_wires(c) {
    const u = all(c), rods = (c.arr("line.hang") as number[]).map((h) => h - c.p("line.string") - c.p("portal.beam") / 2);
    return [wires(c, u.high, 6), ...strung(c, u.strings, rods), c.kit.part("galvanized", ...u.earth.map((w) => c.kit.tubePath(w.line, w.r, { segments: 5 })))];
  },
  /** The pit and the wall on the left of every transformer, by the transformers' own drawing and numbers (alone they show them as their surroundings), and the last walls. */
  C_cells(c) {
    const k = c.kit, cell = (read: typeof transformer, x: number, y: number) => { const of = { ...c, ...read }; return lifted(c, [large.C_pit!(of), large.C_fire_wall!(of)].flat() as Part[], [x, y, 0]); };
    return [...(c.arr("cell.all") as number[]).flatMap((y) => cell(transformer, 0, y)), ...(c.arr("house.at") as number[]).flatMap((y) => cell(smaller, c.p("house.along"), y)),
      ...(c.arr("cell.walls") as unknown as number[][]).map(([x, y, long, t, high]) => k.part("concrete", k.translate(k.box(long!, t!, high!), [x!, y!, 0])))];
  },
};
