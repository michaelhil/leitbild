// A cantilever sliding gate: a leaf on a deep bottom beam that hangs on rollers between the two frames of its portal, with a braced tail as counterweight.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec3 } from "../../../generator/math.ts";

const block = (c: Ctx, [x0, y0, z0]: Vec3, [x1, y1, z1]: Vec3, bevel = 0): Mesh => c.kit.translate(c.kit.box(x1 - x0, y1 - y0, z1 - z0, { bevel }), [(x0 + x1) / 2, (y0 + y1) / 2, z0]);
export const components: GroupModule["components"] = {
  // shut, the leaf spans the opening and its tail reaches past the portal on +y
  C_leaf: (c) => {
    const { kit } = c, half = c.p("gate.opening") / 2, tail = c.p("gate.tail"), z0 = c.p("gate.ground_gap"), z1 = c.p("gate.height"), [bw, bh] = c.arr("leaf.beam") as number[], f = c.p("leaf.frame"), r = c.p("leaf.bar"), e = c.p("leaf.edge"), h = f / 2, end = half + tail;
    const frame = [block(c, [-bw! / 2, -half, z0], [bw! / 2, end, z0 + bh!], e), block(c, [-h, -half, z1 - f], [h, half, z1], e), block(c, [-h, -half, z0 + bh!], [h, f - half, z1 - f], e), block(c, [-h, half - f, z0 + bh!], [h, half, z1 - f], e)];
    // the brace of the tail, from the leaf's upper corner down to the beam's end
    const brace = kit.loft([[half, z1 - f, z1], [end, z0 + bh!, z0 + bh! + f]].map(([y, a, b]): Vec3[] => [[-h, y!, a!], [h, y!, a!], [h, y!, b!], [-h, y!, b!]]));
    const n = Math.round((2 * half - 2 * f) / c.p("fine.bar_pitch")), step = (2 * half - 2 * f) / n;
    const bars = Array.from({ length: n - 1 }, (_, i) => { const y = -half + f + (i + 1) * step; return block(c, [-r, y - r * c.p("fine.bar_wide"), z0 + bh!], [r, y + r * c.p("fine.bar_wide"), z1 - f]); });
    return kit.part("gate_grey", ...frame, brace, ...bars);
  },
  C_portal: (c) => {
    const { kit } = c, half = c.p("gate.opening") / 2, high = c.p("gate.height") + c.p("portal.over"), [side, clear, along] = c.arr("portal.posts") as number[], e = c.p("leaf.edge"), at = half + c.p("portal.behind"), out: Mesh[] = [];
    for (const y of [at, at + along!]) { for (const s of [-1, 1]) out.push(block(c, [Math.min(s * clear!, s * (clear! + side!)), y, 0], [Math.max(s * clear!, s * (clear! + side!)), y + side!, high], e)); out.push(block(c, [-clear! - side!, y, high], [clear! + side!, y + side!, high + side!], e)); }
    // the feet whose rollers run inside the leaf's beam
    const [fw, fl, fh] = c.arr("portal.rollers") as Vec3; for (const y of [at, at + along!]) out.push(block(c, [-fw / 2, y + side! / 2 - fl / 2, 0], [fw / 2, y + side! / 2 + fl / 2, fh], e));
    return kit.part("post_dark", ...out);
  },
  C_closing_post: (c) => {
    const { kit } = c, half = c.p("gate.opening") / 2, high = c.p("gate.height") + c.p("portal.over"), [side] = c.arr("portal.posts") as number[], gap = c.p("portal.stop_gap"), e = c.p("leaf.edge");
    return kit.part("post_dark", block(c, [-side! / 2, -half - gap - side!, 0], [side! / 2, -half - gap, high], e));
  },
};
