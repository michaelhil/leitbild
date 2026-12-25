// The ends of the pipe; and what is no part of the valve but shows what happens: arrows of water, arrows of escaping air, and the board with level, demand and stem on one scale.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { cellPlate, ringOf } from "../../../generator/skin.ts";
import type { Mesh } from "../../../generator/kit.ts";
import { BIG, X, along } from "./lib/shapes.ts";

type Four = [number, number, number, number]; type Six = [number, number, number, number, number, number];
/** A closed skin turned inside out: a hollow in what lies round it. */
const inward = (m: Mesh): Mesh => ({ ...m, normals: m.normals.map((x) => -x), indices: m.indices.map((_, i, all) => all[i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i]!) });
/** A flat shape [outwards, up], as thick as from `y0` to `y1`. */
const flat = (c: Ctx, shape: Vec2[], y0: number, y1: number) => c.kit.translate(c.kit.rotate(c.kit.extrude(shape, y1 - y0), X, Math.PI / 2), [0, y1, 0]);
/** Where the arrows at one end of the body begin, along the water. */
const starts = (c: Ctx) => { const half = c.p("valve.length") / 2, [first] = c.arr("arrows.at") as Vec2; return [-half - c.p("pipe.stub") + first, half + first]; };

/** The three words of the board, in dots: seven rows of five. No two dots touch by a corner only. */
const FONT: Record<string, string[]> = {
  L: ["X....", "X....", "X....", "X....", "X....", "X....", "XXXXX"], E: ["XXXXX", "X....", "X....", "XXXX.", "X....", "X....", "XXXXX"], V: ["X...X", "X...X", "X...X", "X...X", "XX.XX", ".XXX.", "..X.."],
  D: ["XXXX.", "X..XX", "X...X", "X...X", "X...X", "X..XX", "XXXX."], M: ["X...X", "XX.XX", "XXXXX", "X.X.X", "X...X", "X...X", "X...X"], A: ["XXXXX", "X...X", "X...X", "XXXXX", "X...X", "X...X", "X...X"],
  N: ["X...X", "XX..X", "XXX.X", "X.XXX", "X..XX", "X...X", "X...X"], S: ["XXXXX", "X....", "X....", "XXXXX", "....X", "....X", "XXXXX"], T: ["XXXXX", "..X..", "..X..", "..X..", "..X..", "..X..", "..X.."],
};
const word = (c: Ctx, text: string, x: number, z: number, dot: number, y0: number, y1: number) => {
  const wide = 6, cols = text.length * wide - 1, rows = 7;
  return cellPlate(c.kit, cols, rows, (i, j) => FONT[text[Math.floor(i / wide)]!]![rows - 1 - j]![i % wide] === "X", (i, j, s) => [x + (i - cols / 2) * dot, s ? y0 : y1, z + j * dot]);
};
/** One arrow of the board, at the nought of its scale, pointing to the right or to the left. */
const pointer = (material: string, column: number, way: 1 | -1) => (c: Ctx) => {
  const [half, high, y0, y1] = c.arr("board.arrow") as Four, x = c.arr("board.columns")[column]!, z = c.p("board.nought"), at = (u: number, v: number): Vec2 => [x + way * u * half, z + v * high / 2], shape = [at(-1, -1), at(0.5, -1), at(1, 0), at(0.5, 1), at(-1, 1)];
  return c.kit.part(material, flat(c, way > 0 ? shape : shape.reverse(), y0, y1));
};

export const components: GroupModule["components"] = {
  C_feedwater_pipe(c) {
    const k = c.kit, od = c.p("pipe.size"), id = c.p("pipe.bore"), stub = c.p("pipe.stub"), half = c.p("valve.length") / 2, gap = c.p("valve.gap"), [, step] = c.arr("arrows.at") as Vec2, [long, high, thick] = c.arr("arrows.size") as Vec3, room = gap * 4, all = (c.p("arrows.count") - 1) * step + long + room * 2;
    // in its wall, behind the cut, hollows in which the arrows wait
    const hollows = starts(c).map((x) => inward(k.translate(k.box(all, thick + room, high + room * 2), [x - room + all / 2, c.p("arrows.wall"), -high / 2 - room])));
    return k.part("pipe_steel", ...[-half - stub, half + gap].map((x) => along(k, ringOf(k, id / 2, od / 2, 0, stub - gap, BIG), x)), ...hollows);
  },
  C_water(c) {
    const [, step] = c.arr("arrows.at") as Vec2, [long, high, thick] = c.arr("arrows.size") as Vec3, y = c.p("arrows.wall"), n = c.p("arrows.count");
    return c.kit.part("water_blue", ...starts(c).flatMap((x0) => Array.from({ length: n }, (_, i) => { const x = x0 + i * step; return flat(c, [[x, -high / 2], [x + long, 0], [x, high / 2]], y - thick / 2, y + thick / 2); })));
  },
  C_escaping_air(c) {
    const [wide, high, thick, step] = c.arr("air.size") as Four, n = c.p("air.count"), [vx, vy] = c.arr("casing.vent") as Vec2, z = c.arr("casing.heights")[4]! + thick;
    return c.kit.part("air_yellow", ...Array.from({ length: n }, (_, i) => { const x = vx + (i - (n - 1) / 2) * step; return flat(c, [[x - wide / 2, z], [x + wide / 2, z], [x, z + high]], vy - thick / 2, vy + thick / 2); }));
  },
  C_board(c) {
    const k = c.kit, gap = c.p("valve.gap"), [x0, x1, y0, y1, z0, z1] = c.arr("board.plate") as Six, [pw, py, pl, ph, px] = c.arr("board.post") as [number, number, number, number, number], floor = -c.p("pipe.floor"), mid = (x0 + x1) / 2, nought = c.p("board.nought"), scale = c.p("board.scale"), [h, t, red] = c.arr("board.line") as Vec3, n = c.p("board.lines"), columns = c.arr("board.columns") as Vec3, half = c.p("board.half"), [dot, lz, lt] = c.arr("board.letters") as Vec3, front = y0 - gap;
    const plate = k.translate(k.box(x1 - x0, y1 - y0, z1 - z0), [mid, (y0 + y1) / 2, z0]), post = k.translate(k.box(pw * 2, py - y1 - gap, z1 - pl - floor - ph - gap), [px, (py + y1 + gap) / 2, floor + ph + gap]), foot = k.translate(k.box(pl, pl, ph), [px, pl / 2 + gap, floor]);
    const at = (from: number, to: number, z: number, high: number) => k.translate(k.box(to - from, t, high), [(from + to) / 2, front - t / 2, z - high / 2]), trip = nought + scale * c.p("board.trip");
    // one set of lines for the level, one for demand and stem together
    const lines = Array.from({ length: n + 1 }, (_, i) => nought + scale * i / n).flatMap((z) => [at(columns[0] - half, columns[0] + half, z, h), at(columns[1] - half, columns[2] + half, z, h)]);
    return [k.part("board_dark", plate), k.part("board_post", post, foot), k.part("board_line", ...lines, ...["LEVEL", "DEMAND", "STEM"].map((w, i) => word(c, w, columns[i]!, lz, dot, front - lt, front))), k.part("trip_red", at(columns[0] - half, columns[0] + half, trip, red))];
  },
  C_level_arrow: pointer("water_blue", 0, 1), C_demand_arrow: pointer("demand_orange", 1, 1), C_stem_arrow: pointer("pointer_red", 2, -1),
};
