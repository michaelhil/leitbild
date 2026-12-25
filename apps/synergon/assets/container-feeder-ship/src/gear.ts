// Rudder and propeller, which move; anchors, mooring gear, the thrusters' mouths and the marks on the side, which do not.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../generator/kit.ts";
import type { Vec2 } from "../../../generator/math.ts";
import { lines, sectionAt } from "./lib/lines.ts";
import { across, ahead, at, block, blocks, laid, pair, posts, rail, sixes, type Six } from "./lib/plain.ts";

/** The strokes of a figure on a field one wide and one high, read left to right, its foot at 0. Two strokes of the M lean; they are drawn as its middle post, which is all that shows of them. */
const LEFT = [0, 0, 0, 1], RIGHT = [1, 0, 1, 1], TOP = [0, 1, 1, 1], MID = [0, .5, 1, .5], FOOT = [0, 0, 1, 0], UPPER_L = [0, .5, 0, 1], UPPER_R = [1, .5, 1, 1], LOWER_L = [0, 0, 0, .5], LOWER_R = [1, 0, 1, .5];
const STROKES: Record<string, number[][]> = { "2": [TOP, UPPER_R, MID, LOWER_L, FOOT], "4": [UPPER_L, MID, RIGHT], "5": [TOP, UPPER_L, MID, LOWER_R, FOOT], "6": [TOP, LEFT, MID, LOWER_R, FOOT], "7": [TOP, RIGHT], "8": [TOP, LEFT, RIGHT, MID, FOOT], "9": [TOP, UPPER_L, MID, RIGHT, FOOT], M: [LEFT, RIGHT, TOP, [.5, .4, .5, 1]] };

/** A flat piece lying with its face up: two triangles, for what is thinner than anybody sees. */
const flat = (k: Kit, long: number, broad: number): Mesh => { const { positions, normals, indices } = k.rotate(k.sheet(broad, long), [0, 1, 0], Math.PI / 2); return { positions, normals, indices }; };

export const components: GroupModule["components"] = {
  // in the frame of its stock: the blade hangs below
  C_rudder(c) { const k = c.kit, h = c.p("rudder.height"), [r, up] = c.arr("rudder.stock") as number[]; return k.part("hull_red", k.translate(k.extrude(c.arr("rudder.outline") as Vec2[], h), [0, 0, -h]), k.cylinder(r!, up!, { segments: c.p("propeller.round") })); },
  // in the frame of its shaft, x ahead
  C_propeller(c) {
    const k = c.kit, [r, long, aft, cap] = c.arr("propeller.hub") as number[], n = c.p("propeller.blades"), t = c.p("propeller.thick"), round = c.p("propeller.round");
    const blade = k.rotate(k.rotate(k.translate(k.extrude(c.arr("propeller.blade") as Vec2[], t), [0, 0, -t / 2]), [1, 1, 1], 2 * Math.PI / 3), [0, 0, 1], -c.p("propeller.pitch"));
    const hub = k.translate(ahead(k, k.cylinder(r!, long!, { segments: round })), [-aft!, 0, 0]), end = k.translate(k.rotate(k.cone(r!, cap!, { segments: round }), [0, 1, 0], -Math.PI / 2), [-aft!, 0, 0]);
    return k.part("bronze", hub, end, ...Array.from({ length: n }, (_, i) => k.rotate(blade, [1, 0, 0], 2 * Math.PI * i / n)));
  },
  C_anchors(c) {
    const k = c.kit, l = lines(c), [s, z] = c.arr("anchor.at") as number[], [long, high, thick] = c.arr("anchor.fluke") as number[], [a, b, d] = c.arr("anchor.shank") as number[], [crown, root, tip, off] = c.arr("anchor.shape") as number[];
    // drawn lying, its crown away from the ship's deck: two flukes that narrow upward beside the shank
    const fluke = (side: number) => { const line = [[side * a!, high! / 2], [side * long! / 2, high! / 2], [side * (a! + tip!), -high! / 2], [side * a!, -high! / 2 + root!]] as Vec2[]; return k.extrude(side > 0 ? line : line.slice().reverse(), thick!); };
    const whole = [k.translate(k.box(long!, crown!, thick! * 2), [0, (high! - crown!) / 2, 0]), fluke(1), fluke(-1), k.translate(k.box(a!, b! + high!, d!), [0, -b! / 2, 0])];
    return k.part("gear_dark", ...pair(k, ...whole.map((m) => laid(c, l, k.translate(m, [0, 0, off!]), s!, z!))));
  },
  C_mooring_gear(c) {
    const k = c.kit, [bed, axle] = c.arr("moor.bed") as number[], drums = c.arr("moor.drums") as number[][], cheeks = c.arr("moor.cheeks") as number[][];
    // on its bed a winch is a row of drums, flanges and a warping head on one axle across the ship, held by two cheeks
    const winch = ([a, b, p, , e]: Six) => { const mid = (a + b) / 2; return [block(c, [a, b, p, p + drums.at(-1)![0]!, e, e + bed!]), ...cheeks.map(([y, thick, half]) => block(c, [mid - half!, mid + half!, p + y!, p + y! + thick!, e + bed!, e + axle! + half! / 2])), ...drums.map(([from, to, r]) => k.translate(across(k, k.cylinder(r!, to! - from!, { segments: c.p("moor.round") })), at(c, mid, p + from!, e + axle!)))]; };
    return k.part("gear_dark", ...pair(k, ...sixes(c, "moor.winches").flatMap(winch), ...posts(c, "moor.bollards", c.p("moor.round"))));
  },
  C_thruster_mouths(c) {
    const k = c.kit, l = lines(c), [s, z, r, out] = c.arr("thruster.bow") as number[], [s2, z2, r2, out2] = c.arr("thruster.stern") as number[], round = c.p("propeller.round");
    return k.part("gear_dark", ...pair(k, laid(c, l, k.cylinder(r!, out!, { segments: round }), s!, z!), k.translate(across(k, k.cylinder(r2!, out2!, { segments: round })), at(c, s2!, c.p("skeg.half"), z2!))));
  },
  C_rails: (c) => c.kit.part("paint_white", ...rail(c, "rails.poop", "rails.size"), ...rail(c, "rails.roof", "rails.size")),
  C_hull_marks(c) {
    const k = c.kit, l = lines(c), [broad, thick] = c.arr("marks.tick") as number[], [ls, lz, lr] = c.arr("marks.line") as number[], [bar, wide, disc] = c.arr("marks.sign") as number[], [[ts, tz], [bs, bz]] = c.arr("marks.signs") as number[][], draught = c.p("hull.draught");
    // The draught is read off figures a decimetre high, the foot of each at the draught it names: 2, 4, 6 and 8 between the metres, and at a metre its number and an M.
    // A figure is drawn lying, its foot away from the deck; to port it is read towards the stern, to starboard towards the bow.
    const [tall, stroke, apart, breadth] = c.arr("marks.figure") as number[], [least, most, step] = c.arr("marks.draughts") as number[], half = breadth! / 2;
    const figure = (sign: string, s: number, z: number, way: number, nth: number) => STROKES[sign]!.map(([x0 = 0, y0 = 0, x1 = 0, y1 = 0]) => { const w = Math.abs(x1 - x0) * 2 * half + stroke!, h = Math.abs(y1 - y0) * (tall! - stroke!) + stroke!, x = way * ((x0 + x1 - 1) * half + nth * apart!), y = -((y0 + y1) / 2 * (tall! - stroke!) + stroke! / 2); return laid(c, l, k.translate(flat(k, w, h), [x, y, thick!]), s, z); });
    const figures = (way: number) => (c.arr("marks.places") as number[]).flatMap((s) => Array.from({ length: Math.round((most! - least!) / step!) + 1 }, (_, i) => least! + i * step!).filter((d) => d - draught > sectionAt(l, s).keel + tall! * 3).flatMap((d) => { const dm = Math.round(d * 10); return [...(dm % 10 ? String(dm % 10) : `${dm / 10}M`)].flatMap((sign, nth) => figure(sign, s, d - draught, way, nth)); }));
    const cross = [1, -1].map((side) => laid(c, l, k.rotate(k.box(bar!, wide!, thick!), [0, 0, 1], side * Math.PI / 4), ts!, tz!));
    return k.part("mark_white", ...figures(-1), ...figures(1).map((m) => k.mirrorY(m)), ...pair(k, ...cross, laid(c, l, k.cylinder(lr!, thick!, { segments: c.p("propeller.round") }), ls!, lz!), laid(c, l, k.box(lr! * 3, broad! / 2, thick!), ls!, lz!), laid(c, l, k.cylinder(disc!, thick!, { segments: c.p("propeller.round") }), bs!, bz!)));
  },
};
