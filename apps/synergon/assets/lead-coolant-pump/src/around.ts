// What stands round the pump, drawn behind the cut (Y above 0) so that the pump is seen whole: a slice of the vessel with its lid, the steam generator, the lead in both, the
// beads that run with it, and the board with its three pointers. Nothing here is a part of the pump. Sizes: params/around.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, polar } from "../../../generator/skin.ts";
import { arcBlock, pipe } from "../../../generator/lattice.ts";
import { BIG, HAND, SMALL, slab } from "./lib/shapes.ts";

const HALF = BIG / 2;
/** Where the steam generator's and the vessel's own axis stand, seen from the pump's. */
function places(c: Ctx) {
  const R = c.p("vessel.pump_at"), G = c.p("vessel.generator_at"), a = c.p("vessel.between"), dx = R - G * Math.cos(a), dy = G * Math.sin(a), far = Math.hypot(dx, dy), out = Math.PI - Math.atan2(dy, -dx);
  return { generator: -far, middle: [-R * Math.cos(out), -R * Math.sin(out)] as Vec2 };
}
/** From where to where a round of radius `r` about the vessel's axis lies in the slice: from the cut to its left end. */
const reach = (c: Ctx, r: number): Vec2 => { const [mx, my] = places(c).middle; return [Math.asin(-my / r), Math.acos((c.p("vessel.slice") - mx) / r)]; };
/** The slice seen from above, out to the radius `r` about the vessel's axis, with a half round left free for the steam generator and one for the pump. */
function slice(c: Ctx, r: number, generator: number, pump: number): Vec2[] {
  const { generator: x, middle: [mx, my] } = places(c), [a0, a1] = reach(c, r), arc = (cx: number, cy: number, q: number, from: number, to: number, n: number) => Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = from + (to - from) * i / n; return [cx + q * Math.cos(a), cy + q * Math.sin(a)]; });
  const flat = ([p, q]: Vec2): Vec2 => [p, Math.max(0, q)];
  return [[c.p("vessel.slice"), 0], ...arc(x, 0, generator, Math.PI, 0, HALF).map(flat), ...arc(0, 0, pump, Math.PI, 0, HALF).map(flat), ...arc(mx, my, r, a0, a1, HAND).map(flat)];
}
const moved = (c: Ctx, m: Mesh, [x, y]: Vec2) => c.kit.translate(m, [x, y, 0]);
/** A piece of a ring about the vessel's axis, as far as the slice goes. */
const rim = (c: Ctx, r0: number, r1: number, z0: number, z1: number) => { const [a0, a1] = reach(c, r0); return moved(c, arcBlock(r0, r1, z0, z1, a0, a1, HAND), places(c).middle); };
/** Half a ring behind the cut, about a place on it. */
const half = (c: Ctx, x: number, r0: number, r1: number, z0: number, z1: number) => moved(c, arcBlock(r0, r1, z0, z1, 0, Math.PI, HALF), [x, 0]);
/** The same a little further back, for lead that beads run before; as much smaller, so that it keeps off the wall behind it. */
const behind = (c: Ctx, x: number, r0: number, r1: number, z0: number, z1: number) => { const d = c.p("lead.behind"); return c.kit.translate(half(c, x, r0, r1 - d, z0, z1), [0, d, 0]); };
const plate = (c: Ctx, outline: Vec2[], z: number, t: number) => c.kit.translate(c.kit.extrude(outline, t), [0, 0, z]);

/** Letters and figures as strokes on a grid of 4 by 6. */
const STROKES: Record<string, number[][]> = {
  A: [[0, 0, 0, 4, 2, 6, 4, 4, 4, 0], [0, 2, 4, 2]], B: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3, 0, 3], [3, 3, 4, 2, 4, 1, 3, 0, 0, 0]], C: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1]], D: [[0, 0, 0, 6, 2, 6, 4, 4, 4, 2, 2, 0, 0, 0]],
  E: [[4, 6, 0, 6, 0, 0, 4, 0], [0, 3, 3, 3]], H: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 3, 4, 3]], I: [[2, 0, 2, 6]], K: [[0, 0, 0, 6], [4, 6, 0, 3, 4, 0]], M: [[0, 0, 0, 6, 2, 3, 4, 6, 4, 0]], O: [[1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 1, 3, 0, 1, 0]],
  P: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3, 0, 3]], R: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3, 0, 3], [2, 3, 4, 0]], S: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 4, 1, 3, 3, 3, 4, 2, 4, 1, 3, 0, 1, 0, 0, 1]], T: [[0, 6, 4, 6], [2, 6, 2, 0]], U: [[0, 6, 0, 1, 1, 0, 3, 0, 4, 1, 4, 6]], W: [[0, 6, 1, 0, 2, 3, 3, 0, 4, 6]],
  "0": [[1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 1, 3, 0, 1, 0]], "1": [[1, 4, 2, 6, 2, 0]], "5": [[4, 6, 0, 6, 0, 4, 3, 4, 4, 3, 4, 1, 3, 0, 0, 0]], "-": [[1, 3, 3, 3]],
};
/** Words on the board, from `x` to the right (or, `end`, ending there, or with their middle there), their middle at height `z`. */
function words(c: Ctx, text: string, x: number, z: number, at: "start" | "middle" | "end" = "start"): Mesh[] {
  const k = c.kit, [w, h, t, out] = c.arr("board.letters") as number[], step = c.p("board.advance"), long = (text.length - 1) * step + 4 * w!, x0 = x - (at === "end" ? long : at === "middle" ? long / 2 : 0);
  return [...text].flatMap((letter, i) => letter === " " ? [] : STROKES[letter]!.flatMap((line) => Array.from({ length: line.length / 2 - 1 }, (_, n) => {
    const a: Vec2 = [line[2 * n]! * w!, line[2 * n + 1]! * h!], b: Vec2 = [line[2 * n + 2]! * w!, line[2 * n + 3]! * h!], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return k.translate(k.rotate(k.translate(k.box(l + t!, out!, t!), [0, -out! / 2, -t! / 2]), [0, 1, 0], -Math.atan2(b[1] - a[1], b[0] - a[0])), [x0 + i * step + (a[0] + b[0]) / 2, 0, z - 3 * h! + (a[1] + b[1]) / 2]);
  })));
}
/** A pointer on its rail, drawn at nought: pointed on both sides towards the marks. */
function pointer(c: Ctx, i: number, colour: string) {
  const k = c.kit, x = (c.arr("board.columns") as number[])[i]!, [w, h, t] = c.arr("board.pointer") as Vec3, [z] = c.arr("board.scale") as Vec2, out = (c.arr("board.rail") as number[])[3]!;
  return k.part(colour, k.translate(k.rotate(k.extrude([[-w, 0], [-w + h, -h], [w - h, -h], [w, 0], [w - h, h], [-w + h, h]], t), [1, 0, 0], TAU / 4), [x, c.p("board.back") - out - c.p("look.gap"), z]));
}
const balls = (c: Ctx, places: Vec3[]) => { const one = c.kit.sphere(c.p("beads.size"), { segments: SMALL }); return c.kit.part("bead", ...places.map((p) => c.kit.translate(one, p))); };
/** From the lowest to the highest, one step apart. */
const row = (c: Ctx, from: number, to: number) => { const d = c.p("beads.step"), n = Math.round((to - from) / d) + 1; return Array.from({ length: n }, (_, i) => from + i * d); };

/** The same on both sides of the shaft. */
const pairs = (c: Ctx, key: "beads.well" | "beads.out") => { const y = c.p("beads.front"), [x, z0, z1] = c.arr(key) as Vec3; return balls(c, row(c, z0, z1).flatMap((z): Vec3[] => [[-x, y, z], [x, y, z]])); };

export const components: GroupModule["components"] = {
  C_vessel(c) { const [ri, ro, low] = c.arr("vessel.wall") as Vec3, [r, z0, z1] = c.arr("vessel.flange") as Vec3; return c.kit.part("vessel_steel", rim(c, ri, ro, low, z0), rim(c, ri, r, z0, z1)); },
  C_lid(c) {
    const [z0, t] = c.arr("lid.height") as Vec2, [pump, generator, sleeve] = c.arr("lid.openings") as Vec3, R = (c.arr("vessel.flange") as Vec3)[0], x = places(c).generator, outline = slice(c, R, generator, pump), [s0, step, thin, far] = c.arr("lid.shields") as number[], g = c.p("look.gap");
    const shields = Array.from({ length: c.p("lid.shield_count") }, (_, i) => plate(c, slice(c, far!, generator, pump), s0! - i * step!, thin!));
    return [c.kit.part("lid_steel", plate(c, outline, z0, t), plate(c, outline, -t, t - g), rim(c, R - t, R - g, z0 + t, -t), half(c, 0, pump, pump + sleeve, z0 + t, -t), half(c, x, generator, generator + sleeve, z0 + t, -t)), c.kit.part("shield_steel", ...shields)];
  },
  C_steam_generator(c) {
    const { generator: x } = places(c), [ro, ri, low] = c.arr("generator.shell") as Vec3, [cover, z0, z1] = c.arr("generator.cover") as Vec3, [w0, w1, wide] = c.arr("column.window") as Vec3, [t, slit] = c.arr("generator.duct") as Vec2, [well] = c.arr("column.r") as Vec2, g = c.p("look.gap"), n = HALF, open = Math.asin(wide / ro);
    // the shell, open towards the pump from the cut to the duct's side
    const angles = [0, open, ...Array.from({ length: n }, (_, i) => open + (Math.PI - open) * (i + 1) / n)], piece = (z2: number, z3: number, from: number) => arcBlock(ri, ro, z2, z3, from, Math.PI, n), shell = [piece(low, w0, angles[0]!), piece(w0 - g, w1 + g, open), piece(w1, z0, 0)].map((m) => moved(c, m, [x, 0]));
    // the duct: floor, ceiling and side, up to a slit round the pump's column
    const y1 = wide + t, near = (y: number) => x + Math.sqrt(ro * ro - y * y) - t, end = (y: number) => -Math.sqrt((well + slit) ** 2 - y * y), ys = Array.from({ length: HAND / 4 + 1 }, (_, i) => y1 * i / (HAND / 4)), deck: Vec2[] = [...ys.map((y): Vec2 => [near(y), y]), ...ys.slice().reverse().map((y): Vec2 => [end(y), y])];
    const duct = [plate(c, deck, w0 - t, t), plate(c, deck, w1, t), slab(c.kit, [near(wide), wide, w0 - g], [end(y1), y1, w1 + g])];
    const [b0, b1, z2, z3] = c.arr("generator.bundle") as number[], tube = c.p("generator.tube"), [up, round] = c.arr("generator.rows") as Vec2;
    const rings = Array.from({ length: up }, (_, i) => Array.from({ length: round }, (_, j) => { const r = b0! + tube + (b1! - b0! - 2 * tube) * j / (round - 1), z = z2! + tube + (z3! - z2! - 2 * tube) * i / (up - 1); return pipe(Array.from({ length: HAND / 2 + 1 }, (_, q) => polar(r, Math.PI * q / (HAND / 2), z)), tube, 0, SMALL / 2); })).flat();
    return [c.kit.part("generator_steel", ...shell, half(c, x, 0, ro, low - t, low + g), half(c, x, 0, cover, z0, z1), ...duct), c.kit.part("tube_steel", ...rings.map((m) => moved(c, m, [x, 0])))];
  },
  C_cold_lead(c) {
    const [cold] = c.arr("lead.levels") as Vec3, g = c.p("lead.gap"), [ri, , low] = c.arr("vessel.wall") as Vec3, [ro] = c.arr("column.r") as Vec2, [shell] = c.arr("generator.shell") as Vec2,     t = c.p("lead.sheet");
    return c.kit.part("lead_cold", rim(c, ri - g - t, ri - g, low + g, cold - t - g), plate(c, slice(c, ri - g, shell + g, ro + c.p("lead.well")), cold - t, t));
  },
  C_column_lead(c) {
    const [, , level] = c.arr("lead.levels") as Vec3, g = c.p("lead.gap"), bore = (c.arr("column.r") as Vec2)[1], shaft = (c.arr("shaft.tube") as Vec2)[0];
    return c.kit.part("lead_cold", behind(c, 0, shaft + g, bore - g, c.p("lead.well_end"), level));
  },
  C_hot_lead(c) {
    const x = places(c).generator, [, hot] = c.arr("lead.levels") as Vec2, g = c.p("lead.gap"), [, ri, low] = c.arr("generator.shell") as Vec3, [inner, , , top] = c.arr("generator.bundle") as number[], t = c.p("lead.sheet"), over = top! + t * 2;
    return [c.kit.part("lead_hot", behind(c, x, 0, inner! - g, low + g, hot), behind(c, x, inner! + g, ri - g, over, hot)), c.kit.part("lead_warm", behind(c, x, ri - g - t, ri - g, low + g, over - g))];
  },
  C_beads_generator(c) { const [z0, z1] = c.arr("beads.generator") as Vec2, x = places(c).generator, y = c.p("beads.front"); return balls(c, row(c, z0, z1).map((z): Vec3 => [x, y, z])); },
  C_beads_duct(c) { const [x0, x1, z] = c.arr("beads.duct") as Vec3, y = c.p("beads.front"); return balls(c, row(c, x0, x1).map((x): Vec3 => [x, y, z])); },
  C_beads_pump: (c) => pairs(c, "beads.well"), C_outlet_lead: (c) => pairs(c, "beads.out"),
  C_board(c) {
    const k = c.kit, [x0, x1, z0, z1, t] = c.arr("board.plate") as number[], [foot, from] = c.arr("board.feet") as Vec2, low = (c.arr("vessel.wall") as Vec3)[2], [nought, one] = c.arr("board.scale") as Vec2, [least, most, step] = c.arr("board.ends") as Vec3, columns = c.arr("board.columns") as number[], [rail, mark, high, out] = c.arr("board.rail") as number[], [a, b, thick] = c.arr("board.zero") as Vec3, g = c.p("look.gap");
    const at = (share: number) => nought + share * one, count = Math.round((most - least) / step), marks = Array.from({ length: count + 1 }, (_, i) => least + i * step), bar = (x: number, wide: number, z: number, h: number) => slab(k, [x - wide / 2, -out!, z - h / 2], [x + wide / 2, 0, z + h / 2]);
    const [top, second] = c.arr("board.heads") as Vec2, head = (i: number, ...lines: string[]) => lines.flatMap((text, n) => words(c, text, columns[i]!, n ? second : top, "middle"));
    const back = (meshes: Mesh[]) => meshes.map((m) => k.translate(m, [0, c.p("board.back"), 0]));
    return [k.part("board_paint", ...back([slab(k, [x0!, g, z0!], [x1!, t!, z1!]), ...[x0! + from, x1! - from].map((x) => slab(k, [x - foot / 2, t! + g, low], [x + foot / 2, t! + foot, z1! - from]))])),
      k.part("back_red", ...back([slab(k, [a, -out! / 4, at(least) - high!], [b, g / 2, nought])])),
      k.part("ink", ...back([bar((a + b) / 2, b - a, nought, thick), ...columns.flatMap((x) => [bar(x, rail!, (at(least) + at(most)) / 2, at(most) - at(least)), ...marks.map((m) => bar(x, mark!, at(m), high!))]), ...(c.arr("board.numbers") as number[]).flatMap((n) => words(c, String(n), c.p("board.number_x"), at(n), "end")),
        ...head(0, "THIS", "PUMP"), ...head(1, "CORE"), ...head(2, "OTHER", "PUMPS"), ...words(c, "BACKWARDS", a, z0! + from / 3)]))];
  },
  C_pointer_this: (c) => pointer(c, 0, "pointer_this"), C_pointer_core: (c) => pointer(c, 1, "pointer_core"), C_pointer_others: (c) => pointer(c, 2, "pointer_others"),
};
