// What stands round the vessel, and what is drawn only to be understood: water and steam as colours on the walls, beads that go round, and the
// scale of the level drawn large beside it. Nothing here is a part. Sizes are in params/around.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { arcBlock, lattice, pipe } from "../../../generator/lattice.ts";
import { TAU, cellPlate, polar, turned } from "../../../generator/skin.ts";
import { ROD, SIDES, SMALL, middle, openings, outOf, towards } from "./lib/ball.ts";
import { walls } from "./lib/walls.ts";
import { girths, weldEnd } from "../../../generator/vessel-dress.ts";

/** The seven strokes a figure is made of: top, upper right, lower right, bottom, lower left, upper left, middle. */
const STROKES: Record<string, string> = { "0": "abcdef", "1": "bc", "2": "abged", "5": "afgcd", "8": "abcdefg" };
/** A number as flat figures on the board, its middle at height `z`, from `x` to the right. */
function figures(c: Ctx, text: string, x: number, y: number, z: number): Mesh[] {
  const k = c.kit, [h, w, s, room] = c.arr("scale.digit") as number[], out = (c.arr("scale.line") as number[])[4]!, half = h! / 2, tall = half - s! * 3 / 2, up = s! / 2, low = -half + s!, flat = (z0: number): [number, number, number, number] => [0, w!, z0, s!];
  const all: Record<string, [number, number, number, number]> = { a: flat(half - s!), g: flat(-up), d: flat(-half), b: [w! - s!, s!, up, tall], f: [0, s!, up, tall], c: [w! - s!, s!, low, tall], e: [0, s!, low, tall] };
  return [...text].flatMap((figure, i) => [...STROKES[figure]!].map((name) => { const [x0, wide, z0, high] = all[name]!; return k.translate(k.box(wide, out, high), [x + i * (w! + room!) + x0 + wide / 2, y - out / 2, z + z0]); }));
}
const HALF = SMALL * 2;   // pieces of a half round
/** Points of a half round behind the cut. */
const behind = (c: Ctx, i: number, n: number) => { const e = c.p("water.ends"); return e + (Math.PI - 2 * e) * i / n; };
/** The colour of the reactor's water on the wall of one side of the head and of its nozzle; `x`: -1 the hot side, 1 the cold one. */
function coolant(c: Ctx, x: number): Mesh[] {
  const k = c.kit, [R] = c.arr("head.ball") as Vec2, [plate, gap] = c.arr("head.divider") as Vec2, beside = plate / 2 + gap, clear = c.p("water.clear"), [off, t] = c.arr("water.sheet") as Vec2, o = x < 0 ? openings(c).into : openings(c).out, [, end] = c.arr("head.neck") as Vec2, [stub] = c.arr("pipes.stub") as Vec2, [, , zc] = middle(c), e = c.p("water.ends"), n = SMALL, quarter = TAU / 4;
  const at = (i: number, j: number): Vec3 => { const a = e + (quarter - 2 * e) * i / n; return towards(e + (quarter - 2 * e) * j / n, x < 0 ? Math.PI - a : a); }, wide = Math.sqrt(1 - (o.bore / R) ** 2);
  const ball = lattice(n, n, (i, j, s) => { const d = at(i, j), r = R - clear - (s ? 0 : t); return [x * Math.max(beside, x * d[0] * r), d[1] * r, zc + d[2] * r]; }, { open: (i, j) => { const d = at(i + 0.5, j + 0.5); return d[0] * o.along[0] + d[1] * o.along[1] + d[2] * o.along[2] > wide; } });
  return [ball, outOf(c, arcBlock(o.bore - off - t, o.bore - off, R * wide, end + stub, e, Math.PI - e, n), o.along)];
}
/** A bead: a rod with two points, in the middle of its own length. */
const bead = (c: Ctx, of: "beads.shape" | "beads.sinking") => { const [r, l] = c.arr(of) as Vec2; return turned(c.kit, [[0, -l / 2], [r, -l / 2 + r], [r, l / 2 - r], [0, l / 2]], ROD + 2, { crease: 60 }); };
const row = (c: Ctx, x: number, from: number, n: number, of: "beads.shape" | "beads.sinking" = "beads.shape") => { const one = bead(c, of), d = c.p("beads.apart"); return Array.from({ length: n }, (_, i) => c.kit.translate(one, [x, 0, from + i * d])); };

/** An arrow at the left edge of the board; `y`: its far face. */
function arrowAt(c: Ctx, y: number, z: number): Mesh {
  const k = c.kit, [x] = c.arr("scale.place") as Vec3, [w] = c.arr("scale.board") as Vec3, [l, h, t] = c.arr("scale.pointer") as Vec3, tip = x - w / 2;
  return k.place(k.extrude([[tip - l, -h / 2], [tip, 0], [tip - l, h / 2]], t), [0, y, z], [TAU / 4, 0, 0]);
}

export const components: GroupModule["components"] = {
  C_ground(c) { const k = c.kit, [x0, x1, half, t] = c.arr("floor.size") as number[]; return k.part("concrete", k.translate(k.box(x1! - x0!, 2 * half!, t!, { bevel: 2 * c.p("fits.edge") }), [(x0! + x1!) / 2, 0, c.p("floor.height") - t!])); },
  C_platform(c) {
    const k = c.kit, top = c.p("platform.height"), floor = c.p("floor.height"), [half, y0, y1, t] = c.arr("platform.size") as number[], w = c.p("platform.post"), posts = [-1, 1].flatMap((x) => [y0! - w, y1! + w].map((y): Vec3 => [x * (half! - w), y, floor]));
    // a grating in a frame, on posts with a plate under each
    const [nx, ny] = c.arr("platform.grating") as Vec2, [bar, deep] = c.arr("platform.bearing") as Vec2, [side, tf] = c.arr("platform.foot") as Vec2, e = c.p("fits.edge"), across = (n: number, from: number, to: number) => (i: number) => from + Math.floor(i / 2) * (to - from - bar) / n + (i % 2) * bar, gx = across(nx, -half! + w, half! - w), gy = across(ny, y1! + w, y0! - w);
    const net = cellPlate(k, 2 * nx + 1, 2 * ny + 1, (i, j) => i % 2 === 0 || j % 2 === 0, (i, j, s) => [gx(i), gy(j), top - (s ? 0 : t!)]);
    const rails = [y0! - w / 2, y1! + w / 2].map((y) => k.translate(k.box(2 * half!, w, deep, { bevel: e }), [0, y, top - deep])), ends = [-1, 1].map((x) => k.translate(k.box(w, y0! - y1! - 2 * w, deep, { bevel: e }), [x * (half! - w / 2), (y0! + y1!) / 2, top - deep]));
    return k.part("platform_steel", net, ...rails, ...ends, ...posts.flatMap((p) => [k.translate(k.box(w, w, top - deep / 2 - floor), p), k.translate(k.box(side, side, tf, { bevel: tf / 4 }), p)]));
  },
  C_pipes(c) {
    const k = c.kit, [long, short] = c.arr("pipes.stub") as Vec2, [thick, thin] = c.arr("pipes.walls") as Vec2, [, end] = c.arr("head.neck") as Vec2, g = c.p("fits.gap"), o = openings(c), [bore, , , , out] = c.arr("feed_nozzle.shape") as number[];
    // each piece begins with the weld to its nozzle and ends as a welder finds it
    const [wide, proud] = c.arr("pipes.weld") as Vec2, stub = (r: number, wall: number, from: number, to: number, seg: number) => k.merge(k.translate(weldEnd(k, { bore: r, pipe: r + wall, long: to - from, land: c.p("pipes.land"), slope: c.p("pipes.slope"), seg }), [0, 0, from]), girths(k, [[r + wall, from + wide]], wide, proud, seg));
    const loop = [o.into, o.out].map((x) => outOf(c, stub(x.bore, thick, end + g, end + long, SIDES * 2), x.along));
    return k.part("pipe_steel", ...loop, k.translate(k.rotate(stub(bore!, thin, out! + g, out! + short, SIDES * 2), [0, 1, 0], TAU / 4), [0, 0, c.p("feed_nozzle.height")]));
  },
  C_coolant(c) { return [c.kit.part("coolant_hot", ...coolant(c, -1)), c.kit.part("coolant_cold", ...coolant(c, 1))]; },
  /** On the wall up to the top of the narrow range; the steam in front of it hides what lies above the surface. */
  C_sinking_water(c) {
    const { low, high } = walls(c), [z1, z2] = c.arr("shell.cone") as Vec2, [off, t] = c.arr("water.sheet") as Vec2, zn = c.p("feed_nozzle.height"), slot = c.p("feed_nozzle.slot"), line: Vec2[] = [[low.in, off], [low.in, z1], [high.in, z2], [high.in, zn - slot], [high.in, zn + slot], [high.in, c.p("water.bottom") + c.p("water.span")]];
    return c.kit.part("water_blue", lattice(HALF, line.length - 1, (i, j, s) => polar(line[j]![0] - off - (s ? 0 : t), behind(c, i, HALF), line[j]![1]), { open: (i, j) => j === 3 && i < 2 }));   // open where the feedwater pipe comes in
  },
  /** Drawn with the surface at the bottom of the narrow range; its joint lifts it. */
  C_water_surface(c) {
    const k = c.kit, { high } = walls(c), z = c.p("water.bottom"), [r0, r1, thick] = c.arr("water.surface") as Vec3, [off, t] = c.arr("water.sheet") as Vec2, R = high.in - 2 * off - t, a = behind(c, 0, 1), b = behind(c, 1, 1);
    return [k.part("water_top", arcBlock(r0, r1, z - thick, z, a, b, HALF)), k.part("steam_pale", arcBlock(R - t, R, z, z + c.p("water.above"), a, b, HALF))];
  },
  C_beads_down(c) { const [x, top] = c.arr("beads.down") as Vec2, n = c.p("beads.down_count"), low = top - (n - 1) * c.p("beads.apart"); return c.kit.part("bead_blue", ...[-x, x].flatMap((at) => row(c, at, low, n, "beads.sinking"))); },
  C_beads_up(c) { const [low, above, x] = c.arr("beads.up") as Vec3, [lane, high] = c.arr("beads.up_count") as Vec2; return c.kit.part("bead_white", ...row(c, 0, low, lane), ...[-x, 0, x].flatMap((at) => row(c, at, above, high))); },
  C_level_scale(c) {
    const k = c.kit, L = c.p("scale.length"), [x, y, z] = c.arr("scale.place") as Vec3, [w, t, more] = c.arr("scale.board") as Vec3, [long, high, longRed, highRed, out] = c.arr("scale.line") as number[], floor = c.p("floor.height"), [arrow, , thick] = c.arr("scale.pointer") as Vec3, wire = c.p("scale.wire"), wall = walls(c).high.out;
    const line = (share: number, l: number, h: number) => k.translate(k.box(l, out!, h), [x - w / 2 + l / 2, y - out! / 2, z + share * L - h / 2]), left = x - w / 2 - arrow, limits = c.arr("scale.limits") as number[], numbers = c.arr("scale.numbers") as number[], pale = c.p("scale.kept");
    const red = (n: number) => limits.some((s) => Math.abs(s - n) < c.p("fits.gap")), write = (some: number[]) => some.flatMap((n) => figures(c, String(Math.round(n * 100)), x - w / 2 + longRed! + (c.arr("scale.digit") as number[])[3]!, y, z + n * L));
    const rods = [0, 1].map((s) => pipe([[wall + wire, y, c.p("water.bottom") + s * c.p("water.span")], [left, y, z + s * L]], wire, 0, ROD));
    return [k.part("scale_white", k.translate(k.box(w, t, L + 2 * more), [x, y + t / 2, z - more])), k.part("scale_dark", ...Array.from({ length: 10 + 1 }, (_, i) => line(i / 10, long!, high!)), ...write(numbers.filter((n) => !red(n))), ...rods, k.translate(k.cylinder(c.p("scale.post"), z - more - floor, { segments: SMALL }), [x, y + t / 2, floor])),
      k.part("limit_red", ...limits.map((s) => line(s, longRed!, highRed!)), ...write(numbers.filter(red))), k.part("pointer_pale", arrowAt(c, y + thick + c.p("fits.gap"), z + pale * L))];
  },
  /** An arrow at the left edge of the board, drawn at 0 %. */
  C_level_pointer(c) {
    const [, y, z] = c.arr("scale.place") as Vec3; return c.kit.part("pointer_ochre", arrowAt(c, y, z));
  },
};
