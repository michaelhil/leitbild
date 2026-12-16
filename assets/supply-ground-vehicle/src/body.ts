// The hull with hatch, winch, bumper, packs and motors, the deck with its boards, the stop buttons.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { lens } from "../../../generator/lens.ts";
import { aim, bends, mix, pictured, pierced, turned } from "../../../generator/skin.ts";
import { about, aside, block, lay, pair, wide } from "./lib/plain.ts";
import { splashed } from "./lib/used.ts";

const SHELL = "shell_paint", BLACK = "hull_black", GLOSS = "gloss_black", HAND = "hand_orange", BARE = "bare_alu";
type Four = [number, number, number, number]; type Five = [number, number, number, number, number];

/** The hull seen from the left, beginning at the hatch's hinge: belly, bow, deck, then down over the hatch; and the same line a plate further in. */
function line(c: Ctx, bow: Vec2[]): [Vec2[], Vec2[]] {
  const low = c.p("whole.clearance"), [from, to] = c.arr("hull.belly") as Vec2, [top, bend] = c.arr("hull.stern") as [Vec2, Vec2], [hinge, edge] = c.arr("hatch.edge") as Vec2;
  const all: Vec2[] = [[mix(from, bend[0], (hinge - low) / (bend[1] - low)), hinge], [from, low], [to, low], ...bow, top, [bend[0], edge], bend];
  return [all, c.kit.offsetOutline(all, c.p("hull.plate"))];
}
const tube = (c: Ctx, from: number, to: number, z: number): Mesh => { const k = c.kit, [out, into] = c.arr("tow.tube") as Vec2; return k.translate(lay(k, pierced(k, k.rectOutline(out, out), [k.rectOutline(into, into)], to - from, c.p("fine.edge"))), [from, 0, z]); };

/** Two side plates, and between them one folded plate that leaves the stern open for the hatch and has a niche in the bow for the winch. */
function hull(c: Ctx): Part[] {
  const k = c.kit, edge = c.p("fine.edge"), t = c.p("hull.plate"), half = c.p("hull.width") / 2, inside = half - t, niche = c.p("recess.width") / 2, bow = c.arr("hull.bow") as [Vec2, Vec2], into = c.arr("recess.line") as Vec2[];
  const band = (front: Vec2[]) => { const [a, b] = line(c, front); return [...a.slice(0, -1), ...b.slice(0, -1).reverse()]; }, [whole] = line(c, bow);
  const [from, to, under] = c.arr("hull.shelf") as Vec3, [ay, at, a0, a1] = c.arr("bumper.arm") as Four, [f0, f1, fz] = c.arr("tow.front") as Vec3, [r1, rz] = c.arr("tow.rear") as Vec2;
  const [steps, rod] = c.arr("fine.corners") as Vec2, [long, high, thick, hole] = c.arr("lug.size") as Four, [s, hang, sr, bend] = c.arr("lug.shackle") as Four, [pr, pl] = c.arr("lug.pin") as Vec2;
  const eye = k.translate(aside(k, pierced(k, k.obroundOutline(long, high, steps), [k.circleOutline(hole, rod).map(([x, y]): Vec2 => [x + (long - high) / 2, y])], thick, edge), thick / 2), [(high - long) / 2, 0, 0]);
  const shackle = k.tubePath(bends([[0, s, 0], [0, s, -hang], [0, -s, -hang], [0, -s, 0]], bend, steps), sr, { segments: rod }), pin = aside(k, k.cylinder(pr, pl, { segments: rod, bevel: edge }), pl / 2);
  // the lugs behind point backwards
  const corners = (m: Mesh) => (c.arr("lug.at") as Vec3[]).flatMap((p, i) => pair(k, k.translate(k.rotate(m, [0, 0, 1], i * Math.PI), p)));
  // where each point of the hull lies in its picture: along the machine, and as high as it stands above the ground
  const [span, reach] = c.arr("hull.picture") as Vec2, soiled = (m: Mesh) => pictured(m, ([x, , z]) => [x / span + 1 / 2, 1 - z / reach]);
  return [k.part("hull_used", ...[...pair(k, wide(k, whole, inside, half, edge), wide(k, band(bow), niche, inside), wide(k, [...into, bow[0]], niche, niche + t), block(k, [a0, a1], [ay - at / 2, ay + at / 2], [c.p("bumper.middle") - at / 2, c.p("bumper.middle") + at / 2], edge)),
    wide(k, band([...into, bow[1]]), -niche, niche), block(k, [from, to], [-inside, inside], [under, (c.arr("pack.at") as Vec2)[1]]), tube(c, f0, f1, fz), tube(c, -c.p("whole.length") / 2, r1, rz), ...corners(eye), ...corners(shackle)].map(soiled)), k.part(HAND, ...corners(pin))];
}
/** The plate that closes the stern, bent as the stern is; drawn from its hinge. */
function hatch(c: Ctx): Part[] {
  const k = c.kit, half = c.p("hatch.width") / 2, gap = c.p("hatch.joint"), [a, b] = line(c, c.arr("hull.bow") as Vec2[]), [hx, hz] = a[0]!, from = ([x, z]: Vec2, less = 0): Vec2 => [x - hx, z - hz - less];
  const plate = [from(a[0]!), from(a.at(-1)!), from(a.at(-2)!, gap), from(b.at(-2)!, gap), from(b.at(-1)!), from(b[0]!)], [y, w, t, h, z] = c.arr("hatch.latch") as Five;
  const [rt, rl, rh] = c.arr("hatch.rib") as Vec3, [br, bh] = c.arr("hatch.bolt") as Vec2, [, rod] = c.arr("fine.corners") as Vec2, x = a.at(-2)![0] - hx, heights = c.arr("hatch.ribs") as number[];
  const ribs = heights.map((q) => about(k, [x - rt / 2, 0, q - hz], [rt, rl, rh])), heads = heights.flatMap((q) => (c.arr("hatch.bolts") as number[]).flatMap((side) => pair(k, aim(k, k.cylinder(br, bh, { segments: rod, bevel: bh / 3 }), [x, side, q - hz], [-1, 0, 0]))));
  return [k.part(BLACK, ...ribs, ...heads, wide(k, plate, -half, half)), k.part(HAND, ...pair(k, about(k, [a.at(-2)![0] - hx - t / 2, y, z - hz], [t, w, h], c.p("fine.edge"))))];
}

/** From the middle of their rear faces' lower edge, which is where they are pulled. */
function packs(c: Ctx): Part[] {
  const k = c.kit, [deep, w, high] = c.arr("pack.size") as Vec3, [l, out, r, bend] = c.arr("pack.grip") as Four, [steps, rod] = c.arr("fine.corners") as Vec2, apart = c.p("pack.apart"), all = (m: Mesh) => [-apart, 0, apart].map((y) => k.translate(m, [0, y, 0]));
  const grips = (c.arr("pack.grips") as number[]).map((z) => k.tubePath(bends([[0, -l / 2, z], [-out, -l / 2, z], [-out, l / 2, z], [0, l / 2, z]], bend, steps), r, { segments: rod }));
  const [py, pz, pr, po] = c.arr("pack.plug") as Four, [, , round] = c.arr("fine.corners") as Vec3;
  return [k.part(BLACK, ...all(aim(k, k.cylinder(pr, po, { segments: round, bevel: c.p("fine.edge") }), [0, py, pz], [-1, 0, 0]))), k.part(BARE, ...all(k.translate(k.roundedBox(deep, w, high, c.p("pack.corner"), { segments: steps, bevel: 2 * c.p("fine.edge") }), [deep / 2, 0, 0]))), k.part(HAND, ...all(k.merge(grips)))];
}
const motors = (c: Ctx): Part => { const k = c.kit, [l, w, h] = c.arr("motor.size") as Vec3; return k.part(BLACK, ...pair(k, k.translate(k.box(l, w, h, { bevel: 2 * c.p("fine.edge") }), c.arr("motor.at") as Vec3))); };

/** From the middle of its face. */
function bumper(c: Ctx): Part {
  const k = c.kit, [deep, w, high] = c.arr("bumper.size") as Vec3, [out, into, from] = c.arr("bumper.sleeve") as Vec3, [y] = c.arr("bumper.arm") as Four, [steps] = c.arr("fine.corners") as Vec2, start = from - c.p("whole.length") / 2;
  const sleeve = k.translate(lay(k, pierced(k, k.rectOutline(out, out), [k.rectOutline(into, into)], -deep - start, c.p("fine.edge"))), [start, y, 0]);
  return k.part("tyre_rubber", k.translate(k.roundedBox(deep, w, high, deep / 3, { segments: steps, bevel: 3 * c.p("fine.edge") }), [-deep / 2, 0, -high / 2]), ...pair(k, sleeve));
}
function winch(c: Ctx): Part {
  const k = c.kit, [x, z] = c.arr("winch.at") as Vec2, [r, end, long, t] = c.arr("winch.drum") as Four, [, rod, corners, segments] = c.arr("fine.corners") as Four, [rope, hook] = c.arr("winch.thick") as Vec2, niche = c.p("recess.width") / 2;
  const round = (R: number, from: number, to: number) => k.translate(aside(k, k.cylinder(R, to - from, { segments, bevel: c.p("fine.edge") }), to), [x, 0, z]);
  // the rope on it, turn beside turn
  const n = c.p("winch.wraps"), low = r - c.p("winch.groove"), one = long / n, drum = turned(k, [[0, 0], [low, 0], ...Array.from({ length: n }, (_, i): Vec2[] => [[r, (i + 1 / 4) * one], [r, (i + 3 / 4) * one], [low, (i + 1) * one]]).flat(), [0, long]], corners);
  return k.part("steel_dull", k.translate(aside(k, drum, long / 2), [x, 0, z]), ...pair(k, round(end, long / 2 - t, niche)), k.tubePath(c.arr("winch.rope") as Vec3[], rope, { segments: rod }), k.tubePath(c.arr("winch.hook") as Vec3[], hook, { segments: rod }));
}

/** A rim of sheet all round, beams across, the plate to load on in panels between them; what hangs under the rim: low cameras and red lamps. */
function deck(c: Ctx): Part[] {
  const k = c.kit, edge = c.p("fine.edge"), [front, rear] = c.arr("deck.ends") as Vec2, half = c.p("whole.width") / 2, [w, high, cut] = c.arr("deck.rim") as Vec3, top = c.p("whole.deck"), under = top - high, t = c.p("deck.plate"), from = c.p("deck.front"), beam = c.p("deck.beam"), inner = half - w;
  const outline: Vec2[] = [[rear + cut, -half], [front - cut, -half], [front, cut - half], [front, half - cut], [front - cut, half], [rear + cut, half], [rear, half - cut], [rear, cut - half]], hole: Vec2[] = [[rear + w, -inner], [front - w, -inner], [front - w, inner], [rear + w, inner]];
  const n = c.p("deck.panels"), gap = c.p("deck.gap"), one = (2 * inner - (n - 1) * gap) / n, panels = Array.from({ length: n }, (_, i) => -inner + i * (one + gap)).map((y) => block(k, [rear + w, from], [y, y + one], [top - t, top], edge));
  // the stubs that hold the boards: before the side boards, and in both corners behind
  const [post, up] = c.arr("boards.post") as Vec2, [long, mid] = c.arr("boards.side") as Vec2, [, sheet, fold] = c.arr("boards.size") as Vec3, deep = sheet + fold, ends = mid + long / 2, stubs = pair(k, block(k, [ends + edge, ends + edge + post], [half - deep, half], [top, top + up], edge), block(k, [rear, rear + post], [c.p("boards.rear") / 2 + edge, half], [top, top + up], edge));
  return [k.part("shell_soiled", ...[k.translate(pierced(k, outline, [hole], high, edge), [0, 0, under]), block(k, [from, front - w], [-inner, inner], [top - t, top], edge), ...(c.arr("deck.beams") as number[]).map((x) => block(k, [x - beam / 2, x + beam / 2], [-inner, inner], [under, top - t])), ...stubs].map(splashed(c))),
    k.part("steel_dull", ...fittings(c, panels.length, one, gap, inner)), k.part(BARE, ...panels), k.part(GLOSS, ...cameras(c, under)), k.part("lamp_red", ...pair(k, about(k, c.arr("lamp_rear.at") as Vec3, c.arr("lamp_rear.size") as Vec3, edge)))];
}
/** Bolt heads in the edge round the head, screws of the panels over the beams, rings to tie a load to. */
function fittings(c: Ctx, n: number, one: number, gap: number, inner: number): Mesh[] {
  const k = c.kit, [steps, rod] = c.arr("fine.corners") as Vec2, top = c.p("whole.deck"), mid = top - (c.arr("deck.rim") as Vec3)[1] / 2, [front] = c.arr("deck.ends") as Vec2, from = c.p("deck.front");
  const [br, bh] = c.arr("deck.bolt") as Vec2, bolt = k.cylinder(br, bh, { segments: rod, bevel: bh / 3 }), [sr, sh, side] = c.arr("deck.screw") as Vec3, screw = k.cylinder(sr, sh, { segments: rod });
  const bolts = [...(c.arr("deck.bolts_front") as number[]).map((y) => aim(k, bolt, [front, y, mid], [1, 0, 0])), ...(c.arr("deck.bolts_side") as number[]).map((x) => aim(k, bolt, [x, c.p("whole.width") / 2, mid], [0, 1, 0]))];
  const screws = (c.arr("deck.beams") as number[]).filter((x) => x < from).flatMap((x) => Array.from({ length: n }, (_, i) => -inner + i * (one + gap)).flatMap((y) => [y + side, y + one - side].map((q) => k.translate(screw, [x, q, top]))));
  const [y, long, deep, t] = c.arr("deck.ring") as Four, [half, reach, r, bend] = c.arr("deck.ring_steel") as Four, z = top + t + r, foot = y + reach / 2;
  const ring = [block(k, [-long, long], [y - deep, y + deep], [top, top + t]), k.tubePath(bends([[-half, foot, z], [-half, foot - reach, z], [half, foot - reach, z], [half, foot, z]], bend, steps), r, { segments: rod }), k.translate(k.rotate(k.cylinder(r, 2 * (half + 2 * r), { segments: rod }), [0, 1, 0], Math.PI / 2), [-half - 2 * r, foot, z])];
  return [...pair(k, ...bolts, ...(c.arr("deck.rings") as number[]).flatMap((x) => ring.map((m) => k.translate(m, [x, 0, 0])))), ...screws];
}
/** Each block is drawn looking ahead, its face at nought, and then turned its own way. */
function cameras(c: Ctx, under: number): Mesh[] {
  const k = c.kit, edge = c.p("fine.edge"), [deep, w, high] = c.arr("low_cameras.size") as Vec3, stalk = c.p("low_cameras.stalk") / 2, [radius, out, ridge, down, glass, dome] = c.arr("low_cameras.lens") as [...Four, number, number], [steps, , corners] = c.arr("fine.corners") as Vec3;
  const eye = lens(k, { radius, high: out, rim: ridge, deep: down, steps, glass, dome, corners }), turn = c.arr("low_cameras.turn") as number[];
  return (c.arr("low_cameras.at") as Vec3[]).map((p, i) => k.translate(k.rotate(k.merge(about(k, [-deep / 2, 0, 0], [deep, w, high], edge), block(k, [-deep / 2 - stalk, -deep / 2 + stalk], [-stalk, stalk], [high / 2 - edge, under - p[2]]), lay(k, eye.rings), lay(k, eye.glass)), [0, 0, 1], turn[i]!), p));
}
/** Drawn from its hinge: along x, standing, its smooth side out to the left. */
function board(c: Ctx): Part[] {
  const k = c.kit, [high, t, deep] = c.arr("boards.size") as Vec3, l = (c.id.endsWith("rear") ? c.p("boards.rear") : (c.arr("boards.side") as Vec2)[0]) / 2, outline: Vec2[] = [[-l, 0], [l, 0], [l, high], [-l, high]];
  const [hl, hh, hz] = c.arr("boards.holes") as Vec3, [steps, rod] = c.arr("fine.corners") as Vec2, holes = (c.arr("boards.hole_places") as number[]).filter((x) => Math.abs(x) + hl < l).map((x) => k.roundedRectOutline(hl, hh, hh / 3, steps).map(([a, b]): Vec2 => [a + x, b + hz]));
  const [br, bl, by, bz] = c.arr("boards.bolt") as Four, bolt = (x: number) => k.translate(lay(k, k.cylinder(br, bl, { segments: rod, bevel: br / 4 })), [x, -t - by, bz]);
  return [k.part(SHELL, aside(k, pierced(k, outline, holes, t), 0), aside(k, pierced(k, outline, [k.offsetOutline(outline, t)], deep), -t)), k.part(HAND, bolt(t - l), bolt(l - t - bl))];
}

function stops(c: Ctx): Part[] {
  const k = c.kit, [side, back] = c.arr("stop.at") as [Vec3, Vec3], [r, out] = c.arr("stop.ring") as Vec2, [, , round] = c.arr("fine.corners") as Vec3, four = (m: Mesh) => pair(k, aim(k, m, side, [0, 1, 0]), aim(k, m, back, [-1, 0, 0]));
  return [k.part("estop_yellow", ...four(k.cylinder(r, out, { segments: round, bevel: c.p("fine.edge") }))), k.part("estop_red", ...four(turned(k, c.arr("stop.cap") as Vec2[], round)))];
}

export const components: GroupModule["components"] = { C_hull: hull, C_hatch: hatch, C_battery_pack: packs, C_drive_motor: motors, C_bumper: bumper, C_winch: winch, C_deck: deck, C_board_left: board, C_board_right: board, C_board_rear: board, C_stop_button: stops };
