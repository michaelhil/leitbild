// A tall hall with orange end bays and roof band, white panels between and slim white steel before the orange; a low hall before one end, an annex at one side.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";

/** A plain block between two corners. */
const block = (c: Ctx, [x0, x1]: Vec2, [y0, y1]: Vec2, [z0, z1]: Vec2) => c.kit.translate(c.kit.box(x1 - x0, y1 - y0, z1 - z0), [(x0 + x1) / 2, (y0 + y1) / 2, z0]);
const about = (middle: number, size: number): Vec2 => [middle - size / 2, middle + size / 2];
/** A roof's grey top: it ends a little inside the edge, and its surface is the roof's height. */
const felt = (c: Ctx, x: Vec2, y: Vec2, roof: number) => { const [thick, inside] = c.arr("main.felt") as Vec2; return block(c, [x[0] + inside, x[1] - inside], [y[0] + inside, y[1] - inside], [roof - thick, roof]); };
/** The plans of the low front and the annex: both begin at the tall hall's outline. */
const front = (c: Ctx): { x: Vec2; y: Vec2 } => { const end = -c.p("main.length") / 2; return { x: [end - c.p("front.length"), end], y: about(c.p("front.aside"), c.p("front.width")) }; };
const annex = (c: Ctx): { x: Vec2; y: Vec2 } => { const side = c.p("main.width") / 2; return { x: about(c.p("annex.along"), c.p("annex.length")), y: [side, side + c.p("annex.width")] }; };

/** One side of the tall hall: how long it is, its bays, the height of the level joint in its panels if it has one, and a block on it from `a` to `b` along the side, from `out` to `into` metres behind the outline. */
interface Side { long: number; bays: number; joint?: number; at: (a: number, depth: number, z: number) => Vec3; put: (a: Vec2, depth: Vec2, z: Vec2) => Mesh; hidden: (a: Vec2) => number }
const sides = (c: Ctx): Side[] => {
  const L = c.p("main.length"), W = c.p("main.width"), foot = c.p("main.foot"), low = annex(c).x, top = c.p("main.roof") - c.p("bays.band"), half = (from: number) => (from + top) / 2;
  return ([[1, 0], [-1, 0], [0, 1], [0, -1]] as Vec2[]).map(([sx, sy]) => {
    const out = (sx ? L : W) / 2, s = sx || sy, span = ([o, i]: Vec2): Vec2 => (s > 0 ? [out - i, out - o] : [o - out, i - out]);
    return { long: sx ? W : L, bays: c.p(sx ? "bays.short" : "bays.long"), joint: sx < 0 ? half(c.p("front.roof")) : sy > 0 ? half(c.p("bays.plinth")) : undefined, at: (a, d, z) => (sx ? [s * (out - d), a, z] : [a, s * (out - d), z]), put: (a, d, z) => (sx ? block(c, span(d), a, z) : block(c, a, span(d), z)),
      // what a lower neighbour hides of this stretch: up to its roof
      hidden: ([a, b]) => (sx < 0 ? c.p("front.roof") : sy > 0 && a >= low[0] && b <= low[1] ? c.p("annex.roof") : foot) };
  });
};
export const components: GroupModule["components"] = {
  // a cross in plan: the corners are the orange bays'. Where a lower neighbour hides a whole bay it is filled out to the outline, so that no slot stays between the two
  C_walls: (c) => {
    const { kit } = c, deep = (c.arr("main.depths") as Vec3)[2], foot = c.p("main.foot"), top = c.p("main.roof") - c.p("bays.band"), X = c.p("main.length") / 2, Y = c.p("main.width") / 2, x = X - c.p("main.length") / c.p("bays.long"), y = Y - c.p("main.width") / c.p("bays.short"), a = X - deep, b = Y - deep;
    const cross: Vec2[] = [[a, -y], [a, y], [x, y], [x, b], [-x, b], [-x, y], [-a, y], [-a, -y], [-x, -y], [-x, -b], [x, -b], [x, -y]];
    return kit.part("wall_dark", kit.translate(kit.extrude(cross, top - foot), [0, 0, foot]), ...sides(c).flatMap((s) => { const bay = s.long / s.bays; return Array.from({ length: s.bays - 2 }, (_, i): Vec2 => [-s.long / 2 + (i + 1) * bay, -s.long / 2 + (i + 2) * bay]).filter((p) => s.hidden(p) > foot).map((p) => s.put(p, [0, deep], [foot, s.hidden(p) - (c.arr("main.felt") as Vec2)[0]])); }));
  },
  C_panels: (c) => {
    const [, face, wall] = c.arr("main.depths") as Vec3, top = c.p("main.roof") - c.p("bays.band"), gap = c.p("bays.joint"), split = c.p("bays.split");
    return c.kit.part("sheet_white", ...sides(c).flatMap((s) => { const bay = s.long / s.bays; return Array.from({ length: s.bays - 2 }, (_, i): Mesh[] => {
      const a: Vec2 = [-s.long / 2 + (i + 1) * bay + gap / 2, -s.long / 2 + (i + 2) * bay - gap / 2], from = Math.max(c.p("bays.plinth"), s.hidden(a));
      return (s.joint ? [[from, s.joint - split / 2], [s.joint + split / 2, top]] as Vec2[] : [[from, top] as Vec2]).map((z) => s.put(a, [face, wall], z)); }).flat(); }));
  },
  // the band all round and the four corners, one bay each way
  C_orange_bays: (c) => {
    const d = (c.arr("main.depths") as Vec3)[0], L = c.p("main.length"), W = c.p("main.width"), roof = c.p("main.roof"), low = roof - c.p("bays.band"), bx = L / c.p("bays.long"), by = W / c.p("bays.short"), thick = (c.arr("main.felt") as Vec2)[0];
    const reach = (half: number, bay: number, s: number): Vec2 => (s > 0 ? [half - bay, half - d] : [d - half, bay - half]);
    return c.kit.part("sheet_orange", block(c, about(0, L - 2 * d), about(0, W - 2 * d), [low, roof - thick]), ...[-1, 1].flatMap((sx) => [-1, 1].map((sy) => block(c, reach(L / 2, bx, sx), reach(W / 2, by, sy), [c.p("main.foot"), low]))));
  },
  // posts at every bay in the band, whole posts beside the end bays and at the corners; in the end bays level bars and one diagonal a field
  C_bracing: (c) => {
    const { kit } = c, [sheet] = c.arr("main.depths") as Vec3, [wide, r] = c.arr("bracing.size") as Vec2, n = c.p("bracing.fields"), low = c.p("main.roof") - c.p("bays.band"), top = c.p("main.roof") - 2 * (c.arr("main.felt") as Vec2)[0], foot = c.p("main.foot"), L = c.p("main.length") / 2, W = c.p("main.width") / 2;
    const angle: Vec2[] = [[0, 0], [wide, 0], [wide, sheet], [sheet, sheet], [sheet, wide], [0, wide]], corners = [0, 1, 2, 3].map((i) => { const [sx, sy] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i] as Vec2; return kit.translate(kit.rotate(kit.extrude(angle, top - foot), [0, 0, 1], (i * Math.PI) / 2), [sx * L, sy * W, foot]); });
    return kit.part("steel_white", ...corners, ...sides(c).flatMap((s) => {
      const bay = s.long / s.bays, line = (i: number) => -s.long / 2 + i * bay, out: Mesh[] = [];
      for (let i = 1; i < s.bays; i++) { const whole = i === 1 || i === s.bays - 1; out.push(s.put(about(line(i), wide), [0, sheet], [whole ? s.hidden([line(i), line(i)]) : low, top])); }
      for (const [i, way] of [[0, 1], [s.bays - 1, -1]] as Vec2[]) { const a: Vec2 = [line(i) + (i ? wide / 2 : wide), line(i + 1) - (i ? wide : wide / 2)];
        for (let k = 0; k < n; k++) { const z0 = (k * low) / n, z1 = ((k + 1) * low) / n; if (z1 <= s.hidden(a)) continue;
          out.push(s.put(a, [0, sheet], [z1 - wide / 2, z1 + wide / 2])); const up = (k % 2 ? -1 : 1) * way > 0;
          out.push(kit.tubePath([s.at(a[0], sheet - r, up ? z0 : z1), s.at(a[1], sheet - r, up ? z1 : z0)], r, { segments: c.p("fine.brace") })); } }
      return out; }));
  },
  C_roof: (c) => c.kit.part("roof_grey", felt(c, about(0, c.p("main.length")), about(0, c.p("main.width")), c.p("main.roof"))),
  C_low_front: (c) => {
    const { x, y } = front(c), roof = c.p("front.roof"), [high, out] = c.arr("front.band") as Vec2, thick = (c.arr("main.felt") as Vec2)[0];
    return [c.kit.part("sheet_white", block(c, x, y, [c.p("main.foot"), roof - high])), c.kit.part("sheet_orange", block(c, [x[0] - out, x[1]], [y[0] - out, y[1] + out], [roof - high, roof - thick])), c.kit.part("roof_grey", felt(c, x, y, roof))];
  },
  C_openings: (c) => {
    const { x, y } = front(c), [n, side, apart, sill] = c.arr("openings.windows") as number[], [mid, wide, high] = c.arr("openings.gate") as Vec3, out = c.p("openings.proud"), edge = c.p("front.roof") - (c.arr("front.band") as Vec2)[0], face: Vec2 = [y[0] - out, y[0]];
    return [c.kit.part("glass_dark", ...Array.from({ length: n! }, (_, i) => block(c, [x[0] - out, x[0]], about((y[0] + y[1]) / 2 + (i - (n! - 1) / 2) * apart!, side!), [sill!, sill! + side!]))),
      c.kit.part("gate_dark", block(c, about(mid, wide), face, [0, high])), c.kit.part("wall_dark", block(c, about(mid, wide), face, [high, edge]))];
  },
  C_annex: (c) => {
    const { x, y } = annex(c), roof = c.p("annex.roof"), [high, out] = c.arr("annex.band") as Vec2, thick = (c.arr("main.felt") as Vec2)[0];
    return [c.kit.part("sheet_white", block(c, x, y, [c.p("main.foot"), roof - high])), c.kit.part("sheet_orange", block(c, [x[0] - out, x[1] + out], [y[0], y[1] + out], [roof - high, roof - thick])), c.kit.part("roof_grey", felt(c, x, y, roof))];
  },
};
