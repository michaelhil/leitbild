// What stands round the assembly, drawn behind the cut (Y above 0): the plate under the core, two neighbours, the lead as thin coloured sheets, the fingers of the lid's plug with their
// thermometers, slag, and at the left the foot once more, larger. None of it but the fingers is a part of the assembly. Sizes: params/around.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, pierced } from "../../../generator/skin.ts";
import { arc, aside, back, bands, behind, BIG, cutEdge, FINE, halfSix, holes, larger, lathe, lengths, net, ROD, round, slab, SMALL, upright } from "./lib/shapes.ts";

/** The two neighbours, to the right and to the left. */
const beside = (c: Ctx, ...meshes: Mesh[]): Mesh[] => [-1, 1].flatMap((s) => aside(c.kit, s * c.p("place.pitch"), ...meshes));
/** The same in the larger picture of the foot. */
const close = (c: Ctx, ...meshes: Mesh[]): Mesh[] => { const [x, z] = c.arr("close.at") as Vec2; return meshes.map((m) => c.kit.translate(larger(m, c.p("close.scale")), [x, 0, z])); };
const profile = (c: Ctx, key: string) => c.arr(key) as Vec2[];
/** The back half of a six-sided piece with a round bore. */
const halfNut = (c: Ctx, flats: number, bore: number, z0: number, z1: number) => upright(c.kit, cutEdge(halfSix(flats), [[0, bore]], BIG / 2), z0, z1);
const halfFoot = (c: Ctx): Mesh[] => {
  const k = c.kit, [flats, bore, z0, z1] = c.arr("foot.neck") as number[], [w, r, b0, b1] = c.arr("foot.bars") as number[], row = c.p("rod.pitch") * Math.sqrt(3) / 2, n = c.p("rod.rings");
  return [back(k, [...profile(c, "foot.outer"), ...profile(c, "foot.inner")]), halfNut(c, flats!, bore!, z0!, z1!), ...Array.from({ length: 2 * n + 1 }, (_, i) => (i - n) * row).filter((x) => Math.abs(x) + w! < r!).map((x) => slab(k, [x - w! / 2, 0, b0!], [x + w! / 2, Math.sqrt(r! * r! - (Math.abs(x) + w! / 2) ** 2), b1!]))];
};
/** With the holes no further than `deep` from the cut. */
const halfStrainer = (c: Ctx, deep: number): Mesh[] => { const [, z0, z1] = c.arr("strainer.disc") as Vec3; return bands(c, holes(c, deep)).map((o) => upright(c.kit, o, z0, z1)); };
/** The back half of the plate under the core with a hole at each of these places, wider where the claws have their room. */
const plate = (c: Ctx, half: number, deep: number, at: number[]): Mesh[] => {
  const [r, room] = c.arr("plate.holes") as Vec2, z = c.arr("plate.high") as number[], far: Vec2[] = [[half, 0], [half, deep], [-half, deep], [-half, 0]];
  return [r, room, r].map((hole, i) => upright(c.kit, cutEdge(far, at.map((x): Vec2 => [x, hole])), z[i]!, z[i + 1]!));
};
const claws = (c: Ctx): Mesh[] => { const [nose, end, wide, z0, z1] = c.arr("latch.claw") as number[]; return [-1, 1].map((s) => slab(c.kit, [s > 0 ? nose! : -end!, 0, z0!], [s > 0 ? end! : -nose!, wide! / 2, z1!], c.p("look.edge"))); };
/** One length of the rods of a neighbour, as one sees it at the cut: half tubes, and whole rods in the next row. What is behind those is not seen and not drawn. */
function row(c: Ctx, i: number): Mesh[] {
  const k = c.kit, [ro, ri] = c.arr("rod.r") as Vec2, [z0, z1] = lengths(c)[i]!, p = c.p("rod.pitch"), near = net(p, c.p("rod.rings")).filter(([, y]) => y > -p / 4 && y < 3 * p / 4), full = i === 0 || i === c.p("rod.steps") + 1;
  return near.flatMap(([x, y]) => y > p / 4 ? [k.translate(upright(k, round(ro, ROD), z0, z1), [x, y, 0])] : behind(c, ...aside(k, x, upright(k, full ? arc(ro, ROD) : cutEdge(arc(ro, ROD), [[0, ri]], ROD), z0, z1))));
}
/** Strokes of the letters, on a net of four by six. */
const STROKES: Record<string, number[][]> = {
  E: [[4, 6, 0, 6, 0, 0, 4, 0], [0, 3, 3, 3]], F: [[4, 6, 0, 6, 0, 0], [0, 3, 3, 3]], H: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 3, 4, 3]], I: [[2, 0, 2, 6]], L: [[0, 6, 0, 0, 4, 0]], N: [[0, 0, 0, 6, 4, 0, 4, 6]], P: [[0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3, 0, 3]], U: [[0, 6, 0, 1, 1, 0, 3, 0, 4, 1, 4, 6]],
  O: [[1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 1, 3, 0, 1, 0]], S: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 4, 1, 3, 3, 3, 4, 2, 4, 1, 3, 0, 1, 0, 0, 1]], T: [[0, 6, 4, 6], [2, 6, 2, 0]], " ": [],
};
/** A word on the face of a board, towards the reader. */
function word(c: Ctx, text: string, x: number, y: number, z: number): Mesh[] {
  const k = c.kit, [w, h, t, out, step] = c.arr("board.letters") as number[], x0 = x - ((text.length - 1) * step! + 4 * w!) / 2;
  return [...text].flatMap((letter, i) => STROKES[letter]!.flatMap((line) => Array.from({ length: line.length / 2 - 1 }, (_, n) => {
    const a: Vec2 = [line[2 * n]! * w!, line[2 * n + 1]! * h!], b: Vec2 = [line[2 * n + 2]! * w!, line[2 * n + 3]! * h!], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return k.translate(k.rotate(k.translate(k.box(l + t!, out!, t!), [0, 0, -t! / 2]), [0, 1, 0], -Math.atan2(b[1] - a[1], b[0] - a[0])), [x0 + i * step! + (a[0] + b[0]) / 2, y - out! / 2, z - 3 * h! + (a[1] + b[1]) / 2]);
  })));
}
/** A flat shape on the face of the scale, towards the reader: across and up, `t` thick, `out` in front of the board. */
const flat = (c: Ctx, shape: Vec2[], t: number, out: number): Mesh => { const k = c.kit; return k.translate(k.rotate(k.extrude(shape, t), [1, 0, 0], TAU / 4), [0, c.arr("scale.deep")[0]! - out, c.arr("scale.lines")[0]!]); };
/** Piece `n` of the slag that comes, in its place under the strainer: from just behind the cut to the wall of the foot. */
function layer(c: Ctx, n: number): Mesh {
  const i = c.arr("layer.order")[n]! - 1, edges = c.arr("layer.edges") as number[], r = edges.at(-1)!, gap = c.p("layer.gap"), front = c.p("layer.front"), a = edges[i]! + gap / 2, b = edges[i + 1]! - gap / 2, top = c.arr("strainer.disc")[1]! - gap;
  return upright(c.kit, [[a, front], [b, front], ...Array.from({ length: ROD + 1 }, (_, j): Vec2 => { const x = b + (a - b) * j / ROD; return [x, Math.max(front + gap, Math.sqrt(Math.max(0, r * r - x * x))) + gap]; })], top - c.arr("layer.thick")[i]!, top);
}
/** Stored below, behind the board; its joint lifts it to the strainer. */
const slag = (c: Ctx, n: number) => c.kit.part("slag_brown", ...behind(c, c.kit.translate(layer(c, n), [0, 0, -c.p("layer.way")])));
const slagClose = (c: Ctx, n: number) => { const [m] = close(c, layer(c, n)); return c.kit.part("slag_brown", ...behind(c, c.kit.translate(m!, [0, 0, -c.p("close.way")]))); };
const sheet = (c: Ctx, half: number, z0: number, z1: number) => { const [, y0, y1] = c.arr("lead.back") as Vec3; return slab(c.kit, [-half, y0, z0], [half, y1, z1]); };
const tip = (c: Ctx, ...x: number[]) => { const k = c.kit, [r, z0, z1] = c.arr("finger.tip") as Vec3, [, y] = c.arr("finger.tube") as number[]; return k.part("sensor_pale", ...x.map((at) => k.translate(lathe(k, [[0, z0], [r / 2, z0], [r, z0 + r / 2], [r, z1 - r / 2], [r / 2, z1], [0, z1]], SMALL), [at, y!, 0]))); };

export const components: GroupModule["components"] = {
  C_plate(c) { const [half, deep] = c.arr("plate.size") as Vec2, p = c.p("place.pitch"); return c.kit.part("plate_steel", ...behind(c, ...plate(c, half, deep, [-p, 0, p]))); },
  C_next(c) {
    const k = c.kit, [out, inn] = c.arr("can.flats") as Vec2, [z0, z1] = c.arr("can.high") as Vec2, [bore, h0, h1] = c.arr("head.block") as Vec3, [f0, f1] = c.arr("rod.fuel") as Vec2, pellets = net(c.p("rod.pitch"), c.p("rod.rings")).filter(([, y]) => Math.abs(y) < c.arr("rod.r")[0]!);
    return [k.part("can_steel", ...behind(c, ...beside(c, upright(k, [...halfSix(out), ...halfSix(inn).reverse()], z0, z1)))), k.part("foot_steel", ...behind(c, ...beside(c, ...halfFoot(c), ...halfStrainer(c, 0)))),
      k.part("head_steel", ...behind(c, ...beside(c, halfNut(c, out, bore, h0, h1), back(k, profile(c, "head.collar"))))), k.part("fuel_dark", ...behind(c, ...beside(c, ...pellets.map(([x]) => k.translate(upright(k, arc(c.p("pellet.r"), ROD), f0, f1), [x, 0, 0])))))];
  },
  ...Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`C_next_${i + 1}`, (c: Ctx) => c.kit.part("rod_steel", ...beside(c, ...row(c, i)))])),
  C_lead_below(c) { const [half] = c.arr("lead.back") as Vec3, [z0, z1] = c.arr("lead.below") as Vec2; return c.kit.part("lead_cold", sheet(c, half, z0, z1), ...behind(c, ...beside(c, back(c.kit, profile(c, "lead.inside"))))); },
  C_lead_in(c) { return c.kit.part("lead_cold", ...behind(c, back(c.kit, profile(c, "lead.inside")))); },
  C_lead_out(c) { const [r0, r1, z0, z1] = c.arr("lead.out") as number[]; return c.kit.part("lead_hot", ...behind(c, back(c.kit, [[r0!, z0!], [r1!, z0!], [r1!, z1!], [r0!, z1!]]))); },
  C_plume(c) { const [half, z0, z1] = c.arr("lead.plume") as Vec3; return c.kit.part("lead_hot", sheet(c, half, z0, z1)); },
  C_plume_next(c) { const [half, z0, z1] = c.arr("lead.plume") as Vec3, [r0, r1, a, b] = c.arr("lead.out") as number[]; return c.kit.part("lead_hot", ...beside(c, sheet(c, half, z0, z1), ...behind(c, back(c.kit, [[r0!, a!], [r1!, a!], [r1!, b!], [r0!, b!]])))); },
  C_lead_mixed(c) { const [half] = c.arr("lead.back") as Vec3, [z0, z1] = c.arr("lead.mixed") as Vec2; return c.kit.part("lead_hot", sheet(c, half, z0, z1)); },
  C_plug_fingers(c) {
    const k = c.kit, [r, from, z0, z1] = c.arr("finger.post") as number[], [t, y, t0, t1] = c.arr("finger.tube") as number[], [half, y0, y1, b0, b1] = c.arr("finger.beam") as number[], p = c.p("place.pitch");
    const one = [...[1, 5, 9].map((n) => { const a = n * TAU / 12; return k.translate(upright(k, round(r!, FINE), z0!, z1!), [from! * Math.cos(a), from! * Math.sin(a), 0]); }), k.translate(upright(k, round(t!, FINE), t0!, t1!), [0, y!, 0])];
    return k.part("finger_steel", slab(k, [-half!, y0!, b0!], [half!, y1!, b1!], c.p("look.edge")), ...[-p, 0, p].flatMap((x) => aside(k, x, ...one)));
  },
  C_tip: (c) => tip(c, 0),
  C_tip_next: (c) => { const p = c.p("place.pitch"); return tip(c, -p, p); },
  C_board(c) {
    const k = c.kit, [y0, y1] = c.arr("board.deep") as Vec2, boards = [["board.low", "THIS ONE"], ["board.close", "FOOT"]].map(([key, text]) => ({ at: c.arr(key!) as number[], text: text! }));
    return [k.part("board_paint", ...boards.map(({ at: [x0, x1, z0, z1] }) => slab(k, [x0!, y0, z0!], [x1!, y1, z1!], c.p("look.edge")))), k.part("ink", ...boards.flatMap(({ at: [x0, x1, z0, z1], text }) => word(c, text, (x0! + x1!) / 2, y0, (z0! + z1!) / 2)))];
  },
  C_scale(c) {
    const k = c.kit, [y0, y1] = c.arr("scale.deep") as Vec2, [x0, x1, z0, z1] = c.arr("scale.board") as number[], [zero, step] = c.arr("scale.lines") as Vec2, [low, high] = c.arr("scale.reach") as Vec2, [a, b, thin, thick, far] = c.arr("scale.line") as number[], out = c.arr("board.letters")[3]!, middle = (x0! + x1!) / 2, [up, down] = c.arr("scale.words") as Vec2;
    const lines = Array.from({ length: high - low + 1 }, (_, i) => low + i).map((n) => { const h = (n ? thin! : thick!) / 2, z = zero + n * step; return k.translate(k.box((n ? b! : far!) - a!, out, 2 * h), [(a! + (n ? b! : far!)) / 2, y0 - out / 2, z - h]); });
    return [k.part("board_paint", slab(k, [x0!, y0, z0!], [x1!, y1, z1!], c.p("look.edge"))), k.part("ink", ...lines, ...word(c, "PULL", middle, y0, up), ...word(c, "PUSH", middle, y0, down))];
  },
  C_scale_most(c) { const [, , h, a, b] = c.arr("scale.hand") as number[], [, , out, , t] = c.arr("scale.deep") as number[]; return c.kit.part("hand_red", flat(c, [[a!, 0], [b!, -h! / 2], [b!, h! / 2]], t!, out!)); },
  C_scale_hand(c) { const [a, b, h] = c.arr("scale.hand") as number[], [, , out, t] = c.arr("scale.deep") as number[], w = h! / 4, neck = (a! + b!) / 2; return c.kit.part("hand_red", flat(c, [[a!, 0], [neck, -h!], [neck, -w], [b!, -w], [b!, w], [neck, w], [neck, h!]], t!, out!)); },
  C_close(c) {
    const k = c.kit, [half, deep] = c.arr("close.plate") as Vec2, [y0, y1, z0, z1] = c.arr("close.lead") as number[], [x] = c.arr("close.at") as Vec2, wide = half * c.p("close.scale");
    return [k.part("foot_steel", ...behind(c, ...close(c, ...halfFoot(c)))), k.part("strainer_steel", ...behind(c, ...close(c, ...halfStrainer(c, c.arr("strainer.drawn")[1]!)))), k.part("plate_steel", ...behind(c, ...close(c, ...plate(c, half, deep, [0])))), k.part("latch_bronze", ...behind(c, ...close(c, ...claws(c)))),
      k.part("lead_cold", slab(k, [x - wide, y0!, z0!], [x + wide, y1!, z1!]), ...behind(c, ...close(c, back(k, profile(c, "lead.inside")))))];
  },
  ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`C_slag_${i + 1}`, (c: Ctx) => slag(c, i)])),
  ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`C_slag_close_${i + 1}`, (c: Ctx) => slagClose(c, i)])),
};
