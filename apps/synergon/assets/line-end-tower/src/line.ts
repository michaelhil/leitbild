// The tower and the wires to the portal, drawn from the list in generator/yard.ts. Sizes are in params/line.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { insulator, span, truss } from "../../../generator/yard.ts";

export const components: GroupModule["components"] = {
  C_tower(c) {
    const k = c.kit, [y, high] = c.arr("line.peaks") as Vec2, [w0, w1] = c.arr("tower.leg") as Vec2, [long, deep] = c.arr("tower.arm") as Vec2, top = c.p("tower.top"), [fl, fa, fp] = c.arr("tower.fields") as Vec3, bars = c.arr("tower.bars") as Vec2, [foot, up] = c.arr("tower.foot") as Vec2, both = [-y, y];
    return [k.part("galvanized", ...both.flatMap((v) => [...truss(k, [0, v, up], [0, v, top], [w0, w1], fl, bars), ...truss(k, [0, v, top + deep], [0, v, high], [w1, c.p("tower.peak")], fp, bars)]), ...truss(k, [0, -long / 2, top + deep / 2], [0, long / 2, top + deep / 2], [deep, deep], fa, bars)),
      k.part("concrete", ...both.flatMap((v) => [-1, 1].flatMap((a) => [-1, 1].map((b) => k.translate(k.box(foot, foot, up), [a * w0 / 2, v + b * w0 / 2, 0])))))];
  },
  C_wires(c) {
    const k = c.kit, { live, strings } = span(c), [core, shed, sheds, sides] = c.arr("post.insulator") as [number, number, number, number], up = c.p("tower.top") , rod = c.arr("tower.bars")[1]!;
    const laid = strings.map(({ from, to }) => { const d = [to[0] - from[0], to[1] - from[1]], long = Math.hypot(d[0]!, d[1]!); return k.translate(k.rotate(k.rotate(insulator(k, { core, shed, sheds, sides }, long), [0, 1, 0], Math.PI / 2), [0, 0, 1], Math.atan2(d[1]!, d[0]!)), from); });
    const ties = strings.filter((s) => s.to[0] > -c.p("line.long") / 2).map(({ from }) => k.tubePath([from, [0, from[1], up]], rod, { segments: 6 }));
    return [k.part("aluminium_bright", ...live.map((w) => k.tubePath(w.line, w.r, { segments: 6 }))), k.part("porcelain", ...laid), k.part("galvanized", ...ties)];
  },
  C_earth_wires: (c) => c.kit.part("galvanized", ...span(c).earth.map((w) => c.kit.tubePath(w.line, w.r, { segments: 5 }))),
};
